import { z } from "zod";
import type { VideoInfo } from "./videoInfo.ts";
import { BlockedError } from "./workLoop.ts";

// From a datacenter YouTube refuses yt-dlp ("confirm you're not a bot", design §15.6, D60), so
// a YouTube video's length, caption and picture come from the YouTube Data API instead: one
// videos.list call, 1 unit of the key's 10,000 a day. Gemini still watches the video from its
// link.
const API = "https://www.googleapis.com/youtube/v3/videos";

// Its own timeout inside the attempt's deadline (§4.3), as yt-dlp's.
const TIMEOUT_MS = 15_000;

// The fields we read; it has many more. A picture link that isn't https is dropped (catch).
const ThumbnailSchema = z
  .object({ url: z.url({ protocol: /^https$/ }) })
  .optional()
  .catch(undefined);
const VideosSchema = z.object({
  items: z.array(
    z.object({
      snippet: z.object({
        description: z.string().optional(),
        thumbnails: z.object({
          maxres: ThumbnailSchema,
          standard: ThumbnailSchema,
          high: ThumbnailSchema,
        }),
      }),
      contentDetails: z.object({ duration: z.string() }),
    }),
  ),
});

export async function readYouTubeInfo(
  videoId: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<VideoInfo> {
  const query = new URLSearchParams({ part: "snippet,contentDetails", id: videoId, key: apiKey });
  const response = await fetch(`${API}?${query.toString()}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  // The key never reaches the log: only the status. 403 and 429 are the API refusing too (its
  // daily quota, or the key): retried later and told as refused, as yt-dlp's (D60).
  if (response.status === 403 || response.status === 429) {
    throw new BlockedError(`The YouTube Data API answered ${String(response.status)}.`);
  }
  if (!response.ok) throw new Error(`The YouTube Data API answered ${String(response.status)}.`);
  const [video] = VideosSchema.parse(await response.json()).items;
  // None: the video is private, deleted or never was.
  if (!video) throw new Error("The YouTube Data API doesn't know this video.");
  const { maxres, standard, high } = video.snippet.thumbnails;
  return {
    seconds: isoSeconds(video.contentDetails.duration),
    caption: video.snippet.description ?? "",
    thumbnailUrl: (maxres ?? standard ?? high)?.url,
  };
}

// The API's length is ISO 8601: "PT5M32S", "PT1H2M", "P1DT2H"; a live stream's is "P0D".
// Anything else is unknown (undefined), and an unknown length is sent, as yt-dlp's.
export function isoSeconds(duration: string): number | undefined {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  if (!match) return undefined;
  // Days, hours, minutes and seconds, in seconds; a part left out is 0.
  const units = [86_400, 3_600, 60, 1];
  return units.reduce((total, unit, i) => total + Number(match[i + 1] ?? 0) * unit, 0);
}
