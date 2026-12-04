import { expect, test } from "vitest";
import { isBlocked, parseVideoInfo } from "./videoInfo.ts";

test("the length and the caption are read from yt-dlp's JSON", () => {
  const json = JSON.stringify({ id: "abc", duration: 144, description: "2 eggs", title: "x" });

  expect(parseVideoInfo(json)).toEqual({ seconds: 144, caption: "2 eggs" });
});

test("a post with no length or caption reads as unknown length and an empty caption", () => {
  expect(parseVideoInfo(JSON.stringify({ duration: null }))).toEqual({
    seconds: undefined,
    caption: "",
  });
});

test("a site refusing Pinch is told from a post that can't be read", () => {
  // This morning's Instagram (2026-12-04), then its own words for the same limit.
  const refused = [
    "Command failed: yt-dlp …\nERROR: [Instagram] DgfFFbqtt0f: Unable to download webpage: HTTP Error 429: Too Many Requests",
    "ERROR: [Instagram] Df5AuDgKFBN: Requested content is not available, rate-limit reached or login required",
  ];
  for (const message of refused) expect(isBlocked(new Error(message))).toBe(true);
  expect(isBlocked(new Error("ERROR: [Instagram] x: This content isn't available"))).toBe(false);
  expect(isBlocked("HTTP Error 429")).toBe(false);
});
