import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { StoredThumbnail } from "../db/thumbnail.ts";
import { shrink } from "./thumbnail.ts";

const run = promisify(execFile);

// The most pictures a draft offers besides its cover, and how close two moments may be before
// they're the same picture (the check, 2026-12-05: Gemini once gave 4.30, 4.34 and 4.38 s).
export const MAX_PICTURES = 5;
const MIN_GAP_SECONDS = 2;

// One frame: a seek, then a frame decoded. A local file takes ~0.2 s, a YouTube stream ~1 s (the check).
const FRAME_TIMEOUT_MS = 15_000;
// A frame as a PNG on stdout: a few MB at most for a 1080p frame.
const FRAME_MAX_OUTPUT = 30_000_000;

// The moments worth a picture (design D58): none past the video's end (the check: Gemini named 107 s
// of a 91 s video), none within MIN_GAP_SECONDS of a better one before it, the first
// MAX_PICTURES. The model lists them best first.
export function pictureMoments(moments: number[], seconds?: number) {
  const kept: number[] = [];
  for (const moment of moments) {
    if (!Number.isFinite(moment) || moment < 0) continue;
    if (seconds !== undefined && moment >= seconds) continue;
    if (kept.some((other) => Math.abs(other - moment) < MIN_GAP_SECONDS)) continue;
    kept.push(moment);
    if (kept.length === MAX_PICTURES) break;
  }
  return kept;
}

// The frames at those moments, from a local file or a stream's URL, made small as a cover is.
// Never fails the import: a frame that can't be had is left out (D58).
export async function grabFrames(
  source: string,
  moments: number[],
  signal: AbortSignal,
): Promise<StoredThumbnail[]> {
  const pictures: StoredThumbnail[] = [];
  for (const moment of moments) {
    try {
      const { stdout } = await run(
        "ffmpeg",
        // -ss before -i: a fast seek; one frame, as a PNG, on stdout. "--" isn't taken by ffmpeg,
        // so the source comes after -i, where it's read as an input only.
        [
          ...["-v", "error", "-ss", String(moment), "-i", source],
          ...["-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "pipe:1"],
        ],
        { signal, timeout: FRAME_TIMEOUT_MS, maxBuffer: FRAME_MAX_OUTPUT, encoding: "buffer" },
      );
      if (stdout.length > 0) pictures.push(await shrink(stdout));
    } catch {
      if (signal.aborted) break;
    }
  }
  return pictures;
}
