import { messages } from "@pinch/shared";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { VIDEO_FORMATS } from "./frames.ts";
import { BlockedError, NoRetryError } from "./workLoop.ts";

const execFileAsync = promisify(execFile);

// What yt-dlp says when the site refuses Pinch's address rather than the post: Instagram's
// anonymous rate limit, as an HTTP 429 or in its own words, TikTok's block, and YouTube's bot
// check (§15.6, D60).
const BLOCKED = /HTTP Error 429|rate-limit reached|IP address is blocked|confirm you.re not a bot/i;
export function isBlocked(error: unknown) {
  return error instanceof Error && BLOCKED.test(error.message);
}

// What yt-dlp says when a TikTok short link led to a photo post: its TikTok reader takes only
// videos, and no other reads the page (D59).
const PHOTO_POST = /Unsupported URL: \S*tiktok\.com\/@[^/\s]+\/photo\//i;
export function isPhotoPost(error: unknown) {
  return error instanceof Error && PHOTO_POST.test(error.message);
}

// Runs a command; a yt-dlp refused by the site throws BlockedError, which is retried later
// (workLoop). Its message, with yt-dlp's, goes to the worker's log.
async function run(
  command: string,
  args: string[],
  options: { signal: AbortSignal; timeout: number; maxBuffer?: number },
) {
  try {
    return await execFileAsync(command, args, options);
  } catch (error) {
    if (isBlocked(error)) {
      throw new BlockedError("the site refused Pinch", { cause: error });
    }
    throw error;
  }
}

// Its own timeout inside the attempt's deadline (§4.3): a YouTube short takes about 4 s.
const YTDLP_TIMEOUT_MS = 30_000;

// yt-dlp's JSON lists every format of the video: often 0.5–2 MB.
const YTDLP_MAX_OUTPUT = 20_000_000;

// What yt-dlp says about a post. Instagram gives no length (design §4.1), so it can be missing.
// thumbnailUrl: the post's picture, to make the recipe's thumbnail from (design §5).
export type VideoInfo = { seconds?: number; caption: string; thumbnailUrl?: string };

// The fields we read from yt-dlp's JSON; it has many more. A picture link that isn't https (or
// none) is dropped (catch), not a failed attempt: the recipe doesn't need it.
const YtDlpInfoSchema = z.object({
  duration: z.number().nullish(),
  description: z.string().nullish(),
  thumbnail: z
    .url({ protocol: /^https$/ })
    .optional()
    .catch(undefined),
});

// Reads a post's length and caption without downloading it (§4.1): the caption often holds
// the recipe with its quantities (D15), and a long video is turned down before Gemini sees it.
export async function readVideoInfo(url: string, signal: AbortSignal): Promise<VideoInfo> {
  const { stdout } = await run(
    "yt-dlp",
    // --ignore-config: no config file on the machine changes what it does. --no-playlist: the
    // video in the link, not the playlist it may also name. --playlist-items 1: a link to a
    // playlist or channel reads its first video, not all of them. "--": the link is never read
    // as an option.
    [
      "--no-warnings",
      "--ignore-config",
      "--no-playlist",
      "--playlist-items",
      "1",
      "--dump-json",
      "--",
      url,
    ],
    { signal, timeout: YTDLP_TIMEOUT_MS, maxBuffer: YTDLP_MAX_OUTPUT },
  );
  return parseVideoInfo(stdout);
}

export function parseVideoInfo(json: string): VideoInfo {
  const info = YtDlpInfoSchema.parse(JSON.parse(json));
  return {
    seconds: info.duration ?? undefined,
    caption: info.description ?? "",
    thumbnailUrl: info.thumbnail,
  };
}

// A YouTube video's stream, for its frames (design D58): video only, at most 720p, which ffmpeg
// seeks in without downloading the video. yt-dlp prints its URL; it works for a few hours.
export async function videoStreamUrl(url: string, signal: AbortSignal): Promise<string> {
  const { stdout } = await run(
    "yt-dlp",
    [
      ...["--no-warnings", "--ignore-config", "--no-playlist", "--playlist-items", "1"],
      ...["-f", "bv*[height<=720]/bv*/b", "--get-url", "--", url],
    ],
    { signal, timeout: YTDLP_TIMEOUT_MS },
  );
  const stream = stdout.trim().split("\n")[0] ?? "";
  // Only a web address: ffmpeg would read anything else as a local file or a protocol of its own.
  if (!/^https:\/\//.test(stream)) throw new Error("yt-dlp gave no stream");
  return stream;
}

// A download's own timeout inside the attempt's deadline (§4.3): the spike's reels (3–11 MB)
// took a few seconds each.
const DOWNLOAD_TIMEOUT_MS = 60_000;

// Reels are small (the spike's were 3–11 MB): a bigger file isn't a short recipe video. Only
// checked when the platform says the size; otherwise the download's timeout bounds it.
const MAX_DOWNLOAD = "100M";

// ffprobe reads a local file: quick.
const FFPROBE_TIMEOUT_MS = 10_000;

// Downloads an Instagram, Facebook or TikTok post's video into `dir` and reads its info in the same
// call (§4.1): one request to the platform, not two. The caller deletes the folder. The path
// is missing when there's no video to have: a photo post (--ignore-no-formats-error prints its
// info anyway), or one over the size limit (skipped, and still a success).
export async function downloadVideo(
  url: string,
  dir: string,
  signal: AbortSignal,
): Promise<VideoInfo & { path?: string }> {
  const { stdout } = await run(
    "yt-dlp",
    // As readVideoInfo, plus: --no-simulate downloads although the info is printed;
    // --ignore-config, so no config file changes where it goes or what; -P is the folder and
    // -o the name, kept apart so the folder's path is never read as a template;
    // --remux-video mp4 makes it an .mp4 without re-encoding.
    [
      "--no-warnings",
      "--ignore-config",
      "--no-playlist",
      "--playlist-items",
      "1",
      "--dump-json",
      "--no-simulate",
      "--ignore-no-formats-error",
      "--max-filesize",
      MAX_DOWNLOAD,
      "--remux-video",
      "mp4",
      "-P",
      dir,
      "-o",
      "video.%(ext)s",
      "--",
      readable(url),
    ],
    { signal, timeout: DOWNLOAD_TIMEOUT_MS, maxBuffer: YTDLP_MAX_OUTPUT },
  ).catch((error: unknown) => {
    // A short link that led to a photo post: said as the link itself would be (D59).
    if (isPhotoPost(error)) throw new NoRetryError(messages.tiktokPhoto);
    throw error;
  });
  const path = join(dir, "video.mp4");
  return { ...parseVideoInfo(stdout), path: existsSync(path) ? path : undefined };
}

// yt-dlp reads a TikTok video only at www.tiktok.com: at m. or with no www, its page isn't found
// (K0, D59). The short links (vm., vt.) it follows itself.
export function readable(url: string) {
  return url.replace(/^https?:\/\/(m\.)?tiktok\.com\//i, "https://www.tiktok.com/");
}

// The length of a downloaded video, with ffprobe: Instagram doesn't say it before (§4.1).
export async function measureSeconds(path: string, signal: AbortSignal): Promise<number> {
  const { stdout } = await run(
    "ffprobe",
    ["-v", "error", ...VIDEO_FORMATS, "-show_entries", "format=duration", "-of", "csv=p=0", path],
    { signal, timeout: FFPROBE_TIMEOUT_MS },
  );
  const seconds = Number(stdout.trim());
  // Not "": Number("") is 0, which would pass any length check.
  if (!(seconds > 0)) throw new Error(`ffprobe gave no length: "${stdout.trim()}"`);
  return seconds;
}
