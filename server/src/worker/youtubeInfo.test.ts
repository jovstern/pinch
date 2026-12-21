import { afterEach, expect, test, vi } from "vitest";
import { BlockedError } from "./workLoop.ts";
import { isoSeconds, readYouTubeInfo } from "./youtubeInfo.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const noDeadline = new AbortController().signal;

// What videos.list answers, cut to the fields read.
function videos(items: unknown[]) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ items }));
}

const video = {
  snippet: {
    description: "3 eggs, 1 can tomatoes",
    thumbnails: {
      high: { url: "https://i.ytimg.com/vi/abc123/hqdefault.jpg" },
      maxres: { url: "https://i.ytimg.com/vi/abc123/maxresdefault.jpg" },
    },
  },
  contentDetails: { duration: "PT5M32S" },
};

test("a video's length, caption and largest picture are read from one videos.list call", async () => {
  const fetch = videos([video]);

  expect(await readYouTubeInfo("abc123", "key", noDeadline)).toEqual({
    seconds: 332,
    caption: "3 eggs, 1 can tomatoes",
    thumbnailUrl: "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
  });
  const url = new URL(fetch.mock.calls[0]?.[0] as string);
  expect(url.searchParams.get("id")).toBe("abc123");
  expect(url.searchParams.get("part")).toBe("snippet,contentDetails");
});

test("a video the API doesn't know fails the read", async () => {
  videos([]);

  await expect(readYouTubeInfo("gone", "key", noDeadline)).rejects.toThrow("doesn't know");
});

test("the API's quota or key refused is a refusal, retried later", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 403 }));

  await expect(readYouTubeInfo("abc123", "key", noDeadline)).rejects.toBeInstanceOf(BlockedError);
});

test("another error from the API fails the read as any error", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));

  await expect(readYouTubeInfo("abc123", "key", noDeadline)).rejects.toThrow("answered 500");
});

test("ISO 8601 lengths are read in seconds, anything else as unknown", () => {
  expect(isoSeconds("PT5M32S")).toBe(332);
  expect(isoSeconds("PT45S")).toBe(45);
  expect(isoSeconds("PT1H2M")).toBe(3720);
  expect(isoSeconds("P1DT2H")).toBe(93_600);
  expect(isoSeconds("P0D")).toBe(0);
  expect(isoSeconds("5:32")).toBeUndefined();
});
