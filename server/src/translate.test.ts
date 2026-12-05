import { GenerateContentResponse, GoogleGenAI } from "@google/genai";
import { RecipeDraftSchema, type RecipeDraft } from "@pinch/shared";
import { afterEach, expect, test, vi } from "vitest";
import { geminiTranslate } from "./translate.ts";

const ai = new GoogleGenAI({ apiKey: "test" });
const translate = geminiTranslate(ai);

afterEach(() => {
  vi.restoreAllMocks();
});

const draft: RecipeDraft = {
  title: "Cookies",
  ingredients: [{ name: "flour", quantity: "1 1/4", unit: "cups" }],
  steps: ["Bake at 350°F."],
  tags: [],
  language: "en",
};

function answer(text: string) {
  const response = new GenerateContentResponse();
  response.candidates = [{ content: { parts: [{ text }] } }];
  return response;
}

test("the draft is sent fenced, as data, with the language's units, and comes back in that language", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify({ ...draft, title: "עוגיות", language: "xx" })));

  const translated = await translate(draft, "he", AbortSignal.timeout(1000));

  // The language is the one asked for, whatever the model wrote.
  expect(translated).toMatchObject({ title: "עוגיות", language: "he" });
  const request = generate.mock.calls[0]?.[0];
  expect(JSON.stringify(request?.contents)).toContain("<recipe>");
  expect(JSON.stringify(request?.contents)).toContain("1 1/4");
  const instruction = JSON.stringify(request?.config?.systemInstruction);
  expect(instruction).toContain("into Hebrew");
  expect(instruction).toContain("grams");
  expect(instruction).toContain("never add one");
});

test("into English, American units", async () => {
  const generate = vi
    .spyOn(ai.models, "generateContent")
    .mockResolvedValue(answer(JSON.stringify(draft)));

  await translate({ ...draft, language: "he" }, "en", AbortSignal.timeout(1000));

  const instruction = JSON.stringify(generate.mock.calls[0]?.[0].config?.systemInstruction);
  expect(instruction).toContain("into English");
  expect(instruction).toContain("°F");
});

test("a draft's language is kept as its two-letter code, and dropped when it isn't one", () => {
  const parse = (language: string | undefined) => RecipeDraftSchema.parse({ ...draft, language });
  expect(parse("EN-us").language).toBe("en");
  expect(parse("he").language).toBe("he");
  expect(parse("Spanish")).not.toHaveProperty("language");
  expect(parse("1x")).not.toHaveProperty("language");
  expect(parse(undefined)).not.toHaveProperty("language");
});
