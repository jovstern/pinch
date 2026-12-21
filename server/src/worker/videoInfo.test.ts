import { expect, test } from "vitest";
import { isBlocked, isPhotoPost, parseVideoInfo, readable } from "./videoInfo.ts";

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
    "ERROR: [TikTok] 7460496337373596970: Your IP address is blocked from accessing this post",
    // YouTube's bot check, from Fly (2026-12-21), with its curly apostrophe.
    "ERROR: [youtube] VwXJ52BCx84: Sign in to confirm you’re not a bot. This helps protect our community.",
  ];
  for (const message of refused) expect(isBlocked(new Error(message))).toBe(true);
  expect(isBlocked(new Error("ERROR: [Instagram] x: This content isn't available"))).toBe(false);
  expect(isBlocked("HTTP Error 429")).toBe(false);
});

test("a TikTok link is given to yt-dlp at www., where it reads it; the others as they are", () => {
  expect(readable("https://m.tiktok.com/@chef/video/1")).toBe(
    "https://www.tiktok.com/@chef/video/1",
  );
  expect(readable("http://tiktok.com/@chef/video/1?_r=1")).toBe(
    "https://www.tiktok.com/@chef/video/1?_r=1",
  );
  for (const url of [
    "https://www.tiktok.com/@chef/video/1",
    "https://vt.tiktok.com/ZSs33YkHB/",
    "https://m.facebook.com/reel/1",
  ]) {
    expect(readable(url)).toBe(url);
  }
});

test("a TikTok short link that led to a photo post is told from other failures", () => {
  const photo =
    "ERROR: Unsupported URL: https://www.tiktok.com/@hagar_and_tal/photo/7632589089363021077?_r=1";
  expect(isPhotoPost(new Error(photo))).toBe(true);
  expect(isPhotoPost(new Error("ERROR: Unsupported URL: https://example.com/a"))).toBe(false);
  expect(isPhotoPost(photo)).toBe(false);
});
