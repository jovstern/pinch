import { FileState, GenerateContentResponse, GoogleGenAI } from "@google/genai";
import { messages, RecipeDraftSchema } from "@pinch/shared";
import { Binary } from "mongodb";
import { pino } from "pino";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ImportDocument } from "../db/imports.ts";
import { grabFrames } from "./frames.ts";
import { GEMINI_MODEL, geminiExtract } from "./geminiExtract.ts";
import { makeThumbnail } from "./thumbnail.ts";
import { downloadVideo, measureSeconds, readVideoInfo, videoStreamUrl } from "./videoInfo.ts";
import { BlockedError, NoRetryError } from "./workLoop.ts";
import { readYouTubeInfo } from "./youtubeInfo.ts";

// yt-dlp is replaced too, and the picture's fetch: no test reads a real post. The rest of
// thumbnail.ts (shrink) is the real one.
vi.mock("./videoInfo.ts");
// ffmpeg's frames too (D58); which moments are kept is the real pictureMoments.
vi.mock("./frames.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frames.ts")>()),
  grabFrames: vi.fn(),
}));
// The YouTube Data API's call too (D60); its parsing has its own tests.
vi.mock("./youtubeInfo.ts");
vi.mock("./thumbnail.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./thumbnail.ts")>()),
  makeThumbnail: vi.fn(),
}));

// A real client with a made-up key; its one call is replaced, so nothing reaches Gemini.
const ai = new GoogleGenAI({ apiKey: "test" });
const extract = geminiExtract(ai);
const noDeadline = new AbortController().signal;
const noStep = () => Promise.resolve();
const noThumbnail = () => Promise.resolve();
// An attempt that keeps nothing and logs nothing; a test replaces what it checks.
const quiet = {
  setStep: noStep,
  setThumbnail: noThumbnail,
  setPictures: noThumbnail,
  log: pino({ level: "silent" }),
};
const thumbnail = { webp: new Binary(Buffer.from("webp")), width: 400, height: 500 };
// A YouTube video's own shape (oar2) when it's landscape: its cover is the picture then.
const landscape = { webp: new Binary(Buffer.from("own")), width: 400, height: 225 };
const ownShape = "https://i.ytimg.com/vi/abc123/oar2.jpg";

beforeEach(() => {
  // restoreAllMocks doesn't reset an automocked module's own: each test starts with none.
  vi.mocked(makeThumbnail).mockReset();
  vi.mocked(downloadVideo).mockReset();
  vi.mocked(grabFrames).mockReset();
  vi.mocked(videoStreamUrl).mockReset();
  vi.mocked(readYouTubeInfo).mockReset();
  vi.mocked(readVideoInfo).mockResolvedValue({ seconds: 60, caption: "2 eggs, 1 can tomatoes" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const youtube: ImportDocument["input"] = {
  type: "link",
  url: "https://www.youtube.com/shorts/abc123",
  platform: "youtube",
};

const recipe = {
  isRecipe: true,
  title: "Shakshuka",
  ingredients: [{ name: "eggs" }],
  steps: ["Crack them."],
};

// What Gemini answers: the JSON text of its one candidate.
function answer(text: string) {
  const response = new GenerateContentResponse();
  response.candidates = [{ content: { parts: [{ text }] } }];
  return response;
}

test("a YouTube link is sent to Gemini with its caption and the recipe's schema, and its JSON comes back", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  expect(await extract(youtube, noDeadline, quiet)).toEqual(recipe);

  const request = generate.mock.calls[0]?.[0];
  expect(request?.model).toBe(GEMINI_MODEL);
  expect(request?.contents).toContainEqual({ fileData: { fileUri: youtube.url } });
  expect(JSON.stringify(request?.contents)).toContain("2 eggs, 1 can tomatoes");
  // The tags are listed, so the model can only pick from them.
  expect(JSON.stringify(request?.config?.responseJsonSchema)).toContain('"meal:dinner"');
  // And the nutrition estimate, which only the model gives (D14).
  expect(JSON.stringify(request?.config?.responseJsonSchema)).toContain('"nutritionPerServing"');
});

test("the model is asked for the fields it's unsure of, with their paths, in the schema and the prompt", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  await extract(youtube, noDeadline, quiet);

  const config = generate.mock.calls[0]?.[0].config;
  const schema = JSON.stringify(config?.responseJsonSchema);
  expect(schema).toContain('"uncertain"');
  expect(schema).toContain('"reason"');
  // The marks' catch adds nothing to their schema (no default): only the list of marks.
  expect(schema).toContain(
    '"uncertain":{"type":"array","items":{"type":"object","properties":{"path":{"type":"string"},"reason":{"type":"string"}},"required":["path","reason"]}}',
  );
  expect(config?.systemInstruction).toContain('"ingredients.N.quantity"');
  expect(config?.systemInstruction).toContain("at most 10");
});

test("the model is asked for the dish's emoji, as a plain string Gemini accepts", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  await extract(youtube, noDeadline, quiet);

  const config = generate.mock.calls[0]?.[0].config;
  // Its check (one emoji) is Zod's, after the answer: nothing in the schema for Gemini to refuse.
  expect(JSON.stringify(config?.responseJsonSchema)).toContain('"emoji":{"type":"string"}');
  expect(config?.systemInstruction).toContain("one food emoji");
});

test("a link is fetched, then analyzed; a text is only analyzed", async () => {
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const steps: string[] = [];
  const setStep = (step: string) => {
    steps.push(step);
    return Promise.resolve();
  };

  await extract(youtube, noDeadline, { ...quiet, setStep });
  await extract({ type: "text", text: "Shakshuka: 4 eggs, 1 can tomatoes." }, noDeadline, {
    ...quiet,
    setStep,
  });

  expect(steps).toEqual(["fetching", "analyzing", "analyzing"]);
});

test("pasted text is sent alone, fenced as data: no video, so no yt-dlp", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  await extract({ type: "text", text: "Shakshuka: 4 eggs, 1 can tomatoes." }, noDeadline, quiet);

  expect(readVideoInfo).not.toHaveBeenCalled();
  expect(generate.mock.calls[0]?.[0].contents).toEqual([
    expect.stringContaining("<post-text>\nShakshuka: 4 eggs, 1 can tomatoes.\n</post-text>"),
  ]);
});

test("the calls are given the attempt's deadline, and Gemini's a timeout of its own", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));
  const deadline = new AbortController().signal;

  await extract(youtube, deadline, quiet);

  expect(readVideoInfo).toHaveBeenCalledWith(youtube.url, deadline);
  const config = generate.mock.calls[0]?.[0].config;
  expect(config?.abortSignal).toBe(deadline);
  expect(config?.httpOptions?.timeout).toBe(120_000);
});

test("a video over 5 minutes isn't sent, and isn't tried again", async () => {
  vi.mocked(readVideoInfo).mockResolvedValue({ seconds: 301, caption: "" });
  const generate = vi.spyOn(ai.models, "generateContent");

  await expect(extract(youtube, noDeadline, quiet)).rejects.toThrow(
    new NoRetryError(messages.tooLong),
  );
  expect(generate).not.toHaveBeenCalled();
});

test("a video whose length isn't known is sent", async () => {
  vi.mocked(readVideoInfo).mockResolvedValue({ caption: "" });
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  await extract(youtube, noDeadline, quiet);

  expect(generate).toHaveBeenCalled();
});

// YouTube refuses yt-dlp from a datacenter (D60).
const refused = new BlockedError("the site refused Pinch");

test("a YouTube video yt-dlp is refused is read from the Data API, then sent to Gemini without frames", async () => {
  vi.mocked(readVideoInfo).mockRejectedValue(refused);
  vi.mocked(readYouTubeInfo).mockResolvedValue({
    seconds: 60,
    caption: "3 eggs",
    thumbnailUrl: "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
  });
  vi.mocked(makeThumbnail).mockImplementation((url) =>
    Promise.resolve(url === ownShape ? landscape : thumbnail),
  );
  const setThumbnail = vi.fn(() => Promise.resolve());
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify({ ...recipe, pictureMoments: ["0:10", "0:30"] })));

  await geminiExtract(ai, "youtube-key")(youtube, noDeadline, { ...quiet, setThumbnail });

  expect(readYouTubeInfo).toHaveBeenCalledWith("abc123", "youtube-key", noDeadline);
  expect(makeThumbnail).toHaveBeenCalledWith(
    "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
    noDeadline,
  );
  expect(setThumbnail).toHaveBeenCalledWith(thumbnail);
  expect(JSON.stringify(generate.mock.calls[0]?.[0].contents)).toContain("3 eggs");
  expect(videoStreamUrl).not.toHaveBeenCalled();
});

test("a refused YouTube video over 5 minutes by the Data API isn't sent", async () => {
  vi.mocked(readVideoInfo).mockRejectedValue(refused);
  vi.mocked(readYouTubeInfo).mockResolvedValue({ seconds: 301, caption: "" });
  const generate = vi.spyOn(ai.models, "generateContent");

  await expect(geminiExtract(ai, "youtube-key")(youtube, noDeadline, quiet)).rejects.toThrow(
    new NoRetryError(messages.tooLong),
  );
  expect(generate).not.toHaveBeenCalled();
});

test("without the Data API's key, a refused YouTube video fails as refused", async () => {
  vi.mocked(readVideoInfo).mockRejectedValue(refused);

  await expect(extract(youtube, noDeadline, quiet)).rejects.toBe(refused);
  expect(readYouTubeInfo).not.toHaveBeenCalled();
});

test("a refused YouTube link that names no video, as a channel's, fails as refused", async () => {
  vi.mocked(readVideoInfo).mockRejectedValue(refused);
  const channel = { ...youtube, url: "https://www.youtube.com/@chef" };

  await expect(geminiExtract(ai, "youtube-key")(channel, noDeadline, quiet)).rejects.toBe(refused);
  expect(readYouTubeInfo).not.toHaveBeenCalled();
});

test("a YouTube read that fails for another reason isn't sent to the Data API", async () => {
  const gone = new Error("ERROR: [youtube] abc123: Video unavailable");
  vi.mocked(readVideoInfo).mockRejectedValue(gone);

  await expect(geminiExtract(ai, "youtube-key")(youtube, noDeadline, quiet)).rejects.toBe(gone);
  expect(readYouTubeInfo).not.toHaveBeenCalled();
});

test("a video that isn't a recipe isn't tried again", async () => {
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(
    answer(JSON.stringify({ ...recipe, isRecipe: false })),
  );

  await expect(extract(youtube, noDeadline, quiet)).rejects.toThrow(
    new NoRetryError(messages.notARecipe),
  );
});

test("an empty answer is a failed attempt", async () => {
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(""));

  await expect(extract(youtube, noDeadline, quiet)).rejects.toThrow("Gemini gave no answer");
});

test("an answer cut off mid-JSON is a failed attempt", async () => {
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer('{"title": "Shaksh'));

  await expect(extract(youtube, noDeadline, quiet)).rejects.toThrow(SyntaxError);
});

const reel: ImportDocument["input"] = {
  type: "link",
  url: "https://www.instagram.com/reel/abc/",
  platform: "instagram",
};

// yt-dlp downloads a reel into the folder it's given, with the length the platform says (none
// for Instagram). Returns the folder, to check it's deleted.
function downloadsReel(seconds?: number) {
  const folder = { path: "" };
  vi.mocked(downloadVideo).mockImplementation((_url, dir) => {
    folder.path = dir;
    writeFileSync(join(dir, "video.mp4"), "a video");
    return Promise.resolve({ seconds, caption: "2 eggs", path: join(dir, "video.mp4") });
  });
  return folder;
}

// The Files API takes the video, in this state at first (ready at once, unless said).
function filesApi(state = FileState.ACTIVE) {
  const file = {
    name: "files/reel",
    uri: "https://gemini/files/reel",
    mimeType: "video/mp4",
  };
  const upload = vi.spyOn(ai.files, "upload").mockResolvedValue({ ...file, state });
  const get = vi.spyOn(ai.files, "get").mockResolvedValue({ ...file, state: FileState.ACTIVE });
  const remove = vi.spyOn(ai.files, "delete").mockResolvedValue({});
  return { upload, get, remove };
}

test("an Instagram reel is downloaded, measured, uploaded and asked about; then both copies are deleted", async () => {
  const folder = downloadsReel();
  vi.mocked(measureSeconds).mockResolvedValue(30);
  const { upload, remove } = filesApi();
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  expect(await extract(reel, noDeadline, quiet)).toEqual(recipe);

  expect(upload.mock.calls[0]?.[0].file).toBe(join(folder.path, "video.mp4"));
  const contents = generate.mock.calls[0]?.[0].contents;
  expect(contents).toContainEqual({
    fileData: { fileUri: "https://gemini/files/reel", mimeType: "video/mp4" },
  });
  expect(JSON.stringify(contents)).toContain("2 eggs");
  expect(remove).toHaveBeenCalledWith({ name: "files/reel" });
  expect(existsSync(folder.path)).toBe(false);
});

test("a Facebook reel's length is the one Facebook gives: nothing to measure", async () => {
  downloadsReel(40);
  filesApi();
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));

  await extract({ ...reel, platform: "facebook" }, noDeadline, quiet);

  expect(measureSeconds).not.toHaveBeenCalled();
});

test("a video Gemini is still processing is asked about once it's ready", async () => {
  downloadsReel(30);
  const { get } = filesApi(FileState.PROCESSING);
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));

  // Checked again after 2 s: the test waits that long.
  expect(await extract(reel, noDeadline, quiet)).toEqual(recipe);

  expect(get).toHaveBeenCalledWith(expect.objectContaining({ name: "files/reel" }));
});

test("a video Gemini can't read is a failed attempt, and the upload is still deleted", async () => {
  downloadsReel(30);
  const { remove } = filesApi(FileState.FAILED);

  await expect(extract(reel, noDeadline, quiet)).rejects.toThrow("Gemini couldn't read");

  expect(remove).toHaveBeenCalledWith({ name: "files/reel" });
});

test("a reel over 5 minutes, measured once it's here, isn't uploaded, and isn't tried again", async () => {
  const folder = downloadsReel();
  vi.mocked(measureSeconds).mockResolvedValue(320);
  const { upload } = filesApi();

  await expect(extract(reel, noDeadline, quiet)).rejects.toThrow(
    new NoRetryError(messages.tooLong),
  );

  expect(upload).not.toHaveBeenCalled();
  expect(existsSync(folder.path)).toBe(false);
});

test("a post with no video (a photo post) is read from its caption alone", async () => {
  vi.mocked(downloadVideo).mockResolvedValue({ caption: "Shakshuka: 4 eggs" });
  const { upload } = filesApi();
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));

  expect(await extract(reel, noDeadline, quiet)).toEqual(recipe);

  expect(upload).not.toHaveBeenCalled();
  expect(generate.mock.calls[0]?.[0].contents).toEqual([
    expect.stringContaining("<post-text>\nShakshuka: 4 eggs\n</post-text>"),
  ]);
});

test("the uploaded video is deleted even when Gemini fails", async () => {
  downloadsReel(30);
  const { remove } = filesApi();
  vi.spyOn(ai.models, "generateContent").mockRejectedValue(new Error("Gemini is down."));

  await expect(extract(reel, noDeadline, quiet)).rejects.toThrow("Gemini is down.");

  expect(remove).toHaveBeenCalledWith({ name: "files/reel" });
});

test("a YouTube video's picture is made small and saved on the import", async () => {
  vi.mocked(readVideoInfo).mockResolvedValue({
    caption: "",
    thumbnailUrl: "https://i.ytimg.com/vi/abc/hq.jpg",
  });
  vi.mocked(makeThumbnail).mockImplementation((url) =>
    Promise.resolve(url === ownShape ? landscape : thumbnail),
  );
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const setThumbnail = vi.fn(() => Promise.resolve());

  await extract(youtube, noDeadline, { ...quiet, setThumbnail });

  expect(makeThumbnail).toHaveBeenCalledWith("https://i.ytimg.com/vi/abc/hq.jpg", noDeadline);
  expect(setThumbnail).toHaveBeenCalledWith(thumbnail);
});

// Its cover is 16:9 with blurred bars; its own shape is portrait.
test("a YouTube Short's picture is the video in its own shape, not its cover", async () => {
  vi.mocked(readVideoInfo).mockResolvedValue({
    caption: "",
    thumbnailUrl: "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
  });
  vi.mocked(makeThumbnail).mockResolvedValue(thumbnail);
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const setThumbnail = vi.fn(() => Promise.resolve());

  await extract(youtube, noDeadline, { ...quiet, setThumbnail });

  expect(makeThumbnail).toHaveBeenCalledExactlyOnceWith(ownShape, noDeadline);
  expect(setThumbnail).toHaveBeenCalledWith(thumbnail);
});

test("when the picture can't be made, nothing is saved and the recipe still is", async () => {
  vi.mocked(makeThumbnail).mockResolvedValue(undefined);
  vi.mocked(downloadVideo).mockResolvedValue({
    caption: "Shakshuka: 4 eggs",
    thumbnailUrl: "https://instagram/cover.jpg",
  });
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const setThumbnail = vi.fn(() => Promise.resolve());

  expect(await extract(reel, noDeadline, { ...quiet, setThumbnail })).toEqual(recipe);

  expect(setThumbnail).not.toHaveBeenCalled();
});

test("a YouTube video that names no cover keeps its own shape", async () => {
  vi.mocked(makeThumbnail).mockResolvedValue(landscape);
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const setThumbnail = vi.fn(() => Promise.resolve());

  await extract(youtube, noDeadline, { ...quiet, setThumbnail });

  expect(makeThumbnail).toHaveBeenCalledExactlyOnceWith(ownShape, noDeadline);
  expect(setThumbnail).toHaveBeenCalledWith(landscape);
});

test("screenshots are sent as images, with no yt-dlp, and the first is the picture", async () => {
  const image = await sharp({
    create: { width: 800, height: 1600, channels: 3, background: "#fff" },
  })
    .jpeg()
    .toBuffer();
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(recipe)));
  const setThumbnail = vi.fn(() => Promise.resolve());

  await extract(
    { type: "images", count: 2, images: [new Binary(image), new Binary(image)] },
    noDeadline,
    { ...quiet, setThumbnail },
  );

  expect(readVideoInfo).not.toHaveBeenCalled();
  const contents = generate.mock.calls[0]?.[0].contents;
  expect(contents).toContainEqual({
    inlineData: { mimeType: "image/jpeg", data: image.toString("base64") },
  });
  expect(contents).toHaveLength(3);
  expect(setThumbnail).toHaveBeenCalledWith(expect.objectContaining({ width: 250, height: 500 }));
});

test("each answer's time and tokens are logged", async () => {
  const response = answer(JSON.stringify(recipe));
  response.usageMetadata = {
    promptTokenCount: 1200,
    candidatesTokenCount: 300,
    thoughtsTokenCount: 800,
  };
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(response);
  const lines: string[] = [];
  const log = pino({ level: "info" }, { write: (line: string) => lines.push(line) });

  await extract(youtube, noDeadline, { ...quiet, log });

  const line = lines.find((text) => text.includes("gemini answered")) ?? "{}";
  expect(JSON.parse(line)).toMatchObject({
    model: GEMINI_MODEL,
    ms: expect.any(Number) as unknown,
    inputTokens: 1200,
    outputTokens: 300,
    thinkingTokens: 800,
  });
});

// The model picks from the lists and never writes a tag of its own (design D53): the user's own
// tags are only for a recipe they save.
test("a draft's tags are only the lists'", () => {
  const draft = { title: "Toast", ingredients: [{ name: "bread" }], steps: ["Toast it."] };

  expect(RecipeDraftSchema.safeParse({ ...draft, tags: ["meal:breakfast"] }).success).toBe(true);
  expect(RecipeDraftSchema.safeParse({ ...draft, tags: ["custom:mine"] }).success).toBe(false);
});

// The other pictures (D58): frames at the moments the model names, best first.
const frame = { webp: new Binary(Buffer.from("frame")), width: 400, height: 500 };

test("a YouTube video's frames are grabbed from its stream at the moments kept, and saved", async () => {
  // 60 s long: 200 s is past its end, 10.5 s too close to 10 s.
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(
    answer(JSON.stringify({ ...recipe, pictureMoments: ["0:10", "0:10.5", "3:20", "0:30"] })),
  );
  vi.mocked(videoStreamUrl).mockResolvedValue("https://stream.example/video");
  vi.mocked(grabFrames).mockResolvedValue([frame, frame]);
  const setPictures = vi.fn(() => Promise.resolve());

  // The moments aren't the draft's: the worker's Zod check drops them.
  const answered = await extract(youtube, noDeadline, { ...quiet, setPictures });
  expect(RecipeDraftSchema.parse(answered)).not.toHaveProperty("pictureMoments");

  expect(grabFrames).toHaveBeenCalledWith("https://stream.example/video", [10, 30], noDeadline);
  expect(setPictures).toHaveBeenCalledWith([frame, frame]);
});

test("without a stream, or with no moments, there are no pictures, and the draft is made", async () => {
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(
    answer(JSON.stringify({ ...recipe, pictureMoments: ["0:10"] })),
  );
  vi.mocked(videoStreamUrl).mockRejectedValue(new Error("HTTP Error 429"));
  const setPictures = vi.fn(() => Promise.resolve());

  expect(await extract(youtube, noDeadline, { ...quiet, setPictures })).toMatchObject(recipe);
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  await extract(youtube, noDeadline, { ...quiet, setPictures });

  expect(grabFrames).not.toHaveBeenCalled();
  expect(setPictures).not.toHaveBeenCalled();
});

test("a downloaded reel's frames are grabbed from the file, before it's deleted", async () => {
  const folder = downloadsReel(40);
  filesApi();
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(
    answer(JSON.stringify({ ...recipe, pictureMoments: ["0:05", "0:39"] })),
  );
  vi.mocked(grabFrames).mockImplementation((source) => {
    expect(existsSync(source)).toBe(true);
    return Promise.resolve([frame]);
  });
  const setPictures = vi.fn(() => Promise.resolve());

  await extract(reel, noDeadline, { ...quiet, setPictures });

  expect(grabFrames).toHaveBeenCalledWith(join(folder.path, "video.mp4"), [5, 39], noDeadline);
  expect(setPictures).toHaveBeenCalledWith([frame]);
});

test("screenshots offer the photos after the first as pictures to choose from", async () => {
  const image = await sharp({
    create: { width: 800, height: 1600, channels: 3, background: "#fff" },
  })
    .jpeg()
    .toBuffer();
  vi.spyOn(ai.models, "generateContent").mockResolvedValue(answer(JSON.stringify(recipe)));
  const setPictures = vi.fn(() => Promise.resolve());

  await extract(
    { type: "images", count: 3, images: [new Binary(image), new Binary(image), new Binary(image)] },
    noDeadline,
    { ...quiet, setPictures },
  );

  expect(setPictures).toHaveBeenCalledWith([
    expect.objectContaining({ width: 250, height: 500 }),
    expect.objectContaining({ width: 250, height: 500 }),
  ]);
});
