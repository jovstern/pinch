import { ImportSchema, RecipeDraftSchema, type Language, type RecipeDraft } from "@pinch/shared";
import { ObjectId } from "mongodb";
import { pino } from "pino";
import request from "supertest";
import { beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { IMPORT_LIFETIME_MS, importsCollection, type ImportDocument } from "../db/imports.ts";
import { createIndexes } from "../db/indexes.ts";
import { usageCollection } from "../db/usage.ts";
import { createTestDb } from "../testDb.ts";
import { createTestUser } from "../testUser.ts";
import type { Translate } from "../translate.ts";

const db = createTestDb();
await createIndexes(db);
const imports = importsCollection(db);

// What the translator was asked: each draft and language, in turn.
let asked: { draft: RecipeDraft; to: Language }[] = [];
let answer: (draft: RecipeDraft, to: Language) => unknown = (draft, to) => ({
  ...draft,
  title: to === "he" ? "פסטה ברוטב עגבניות" : "Tomato pasta",
  language: to,
});
const translate: Translate = (draft, to) => {
  asked.push({ draft, to });
  return Promise.resolve(answer(draft, to));
};

const app = createApp({ logger: pino({ level: "silent" }), db, translate });
const { userId, cookie } = await createTestUser(db);
const api = request.agent(app).set("Cookie", cookie);

const english: RecipeDraft = {
  title: "Tomato pasta",
  ingredients: [{ name: "spaghetti", quantity: "1/2", unit: "cup" }],
  steps: ["Bake at 350°F."],
  tags: [],
  language: "en",
};

beforeEach(async () => {
  asked = [];
  await imports.deleteMany({});
});

async function insertDraft(fields: Partial<ImportDocument> = {}) {
  const now = new Date();
  const job: ImportDocument = {
    _id: new ObjectId(),
    ownerId: userId,
    status: "ready",
    input: { type: "link", url: "https://www.youtube.com/shorts/abc", platform: "youtube" },
    attempts: 1,
    draft: english,
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + IMPORT_LIFETIME_MS),
    ...fields,
  };
  await imports.insertOne(job);
  return job._id.toHexString();
}

function translateTo(id: string, to: string) {
  return api.post(`/api/imports/${id}/translate`).send({ to });
}

test("a draft is translated, its original kept, and the day's imports don't count it", async () => {
  const id = await insertDraft();

  const res = await translateTo(id, "he");

  expect(res.status).toBe(200);
  const job = ImportSchema.parse(res.body);
  expect(job.draft).toMatchObject({ title: "פסטה ברוטב עגבניות", language: "he" });
  expect(job.translatedFrom).toBe("en");
  expect(asked).toEqual([{ draft: english, to: "he" }]);
  expect(await imports.findOne({ _id: new ObjectId(id) })).toMatchObject({
    original: english,
    translations: 1,
  });
  expect(await usageCollection(db).countDocuments()).toBe(0);
});

test("back to the original's language, the original is back, with no call", async () => {
  const id = await insertDraft();
  await translateTo(id, "he");

  const res = await translateTo(id, "en");

  const job = ImportSchema.parse(res.body);
  expect(job.draft).toEqual(english);
  expect(job).not.toHaveProperty("translatedFrom");
  expect(asked).toHaveLength(1);
  expect(await imports.findOne({ _id: new ObjectId(id) })).not.toHaveProperty("original");
});

test("a draft already in the language asked for is left as it is", async () => {
  const id = await insertDraft({ draft: { ...english, language: "he" } });

  const res = await translateTo(id, "he");

  expect(res.status).toBe(200);
  expect(asked).toEqual([]);
});

test("each translation is made from the original, and a draft has three at most", async () => {
  const id = await insertDraft();
  for (let round = 0; round < 3; round++) {
    expect((await translateTo(id, "he")).status).toBe(200);
    expect((await translateTo(id, "en")).status).toBe(200);
  }

  const res = await translateTo(id, "he");

  expect(res.status).toBe(429);
  expect(res.body).toMatchObject({ error: { code: "translate_limit" } });
  expect(asked.map(({ draft }) => draft)).toEqual([english, english, english]);
});

test("a translator's answer is checked, and a bad one leaves the draft as it was", async () => {
  const id = await insertDraft();
  answer = () => ({ title: "" });
  try {
    expect((await translateTo(id, "he")).status).toBe(500);
  } finally {
    answer = (draft, to) => ({ ...draft, language: to });
  }

  const stored = await imports.findOne({ _id: new ObjectId(id) });
  expect(RecipeDraftSchema.parse(stored?.draft)).toEqual(english);
  expect(stored).not.toHaveProperty("original");
});

test("translate refuses a draft not ready, a missing one, and a language the app hasn't", async () => {
  const pending = await insertDraft({ status: "pending", draft: undefined });
  expect((await translateTo(pending, "he")).status).toBe(409);
  expect((await translateTo(new ObjectId().toHexString(), "he")).status).toBe(404);
  expect((await translateTo(await insertDraft(), "fr")).status).toBe(400);
  expect(asked).toEqual([]);
});

test("without a translator (Gemini has no key), translate says it's off", async () => {
  const off = request.agent(createApp({ logger: pino({ level: "silent" }), db }));
  const id = await insertDraft();

  const res = await off
    .set("Cookie", cookie)
    .post(`/api/imports/${id}/translate`)
    .send({ to: "he" });

  expect(res.status).toBe(503);
});
