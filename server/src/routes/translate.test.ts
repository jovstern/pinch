import {
  ImportSchema,
  RecipeDraftSchema,
  RecipeSchema,
  type Language,
  type RecipeDraft,
} from "@pinch/shared";
import { ObjectId } from "mongodb";
import { pino } from "pino";
import request from "supertest";
import { beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { IMPORT_LIFETIME_MS, importsCollection, type ImportDocument } from "../db/imports.ts";
import { createIndexes } from "../db/indexes.ts";
import { recipesCollection, type RecipeDocument } from "../db/recipes.ts";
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
  await recipesCollection(db).deleteMany({});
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

test("switching between the original and its translation calls the translator once", async () => {
  const id = await insertDraft();
  for (let round = 0; round < 3; round++) {
    expect((await translateTo(id, "he")).status).toBe(200);
    expect((await translateTo(id, "en")).status).toBe(200);
  }

  const res = await translateTo(id, "he");

  expect(ImportSchema.parse(res.body).draft?.title).toBe("פסטה ברוטב עגבניות");
  expect(asked).toEqual([{ draft: english, to: "he" }]);
});

test("a draft that has had three translations is refused another", async () => {
  const id = await insertDraft({ translations: 3 });

  const res = await translateTo(id, "he");

  expect(res.status).toBe(429);
  expect(res.body).toMatchObject({ error: { code: "translate_limit" } });
  expect(asked).toEqual([]);
});

test("only the words are the translator's: the nutrition, emoji, tags, servings and times stay", async () => {
  const kept: Partial<RecipeDraft> = {
    nutritionPerServing: { calories: 500, proteinG: 10, carbsG: 80, fatG: 12 },
    emoji: "🍝",
    tags: ["meal:dinner"],
    servings: 2,
    cookMinutes: 20,
  };
  const id = await insertDraft({ draft: { ...english, ...kept } });
  const previous = answer;
  answer = (draft, to) => ({
    ...draft,
    nutritionPerServing: { calories: 1, proteinG: 1, carbsG: 1, fatG: 1 },
    emoji: "🍕",
    tags: [],
    servings: 9,
    cookMinutes: 99,
    language: to,
  });
  try {
    await translateTo(id, "he");
  } finally {
    answer = previous;
  }

  expect((await imports.findOne({ _id: new ObjectId(id) }))?.draft).toMatchObject(kept);
});

test("a draft whose language isn't known isn't translated", async () => {
  const id = await insertDraft({ draft: { ...english, language: undefined } });

  const res = await translateTo(id, "he");

  expect(res.status).toBe(409);
  expect(res.body).toMatchObject({ error: { code: "language_unknown" } });
  expect(asked).toEqual([]);
});

test("the original and the translation stay on the server", async () => {
  const id = await insertDraft();

  const res = await translateTo(id, "he");

  expect(res.body).not.toHaveProperty("original");
  expect(res.body).not.toHaveProperty("translation");
  expect(res.body).not.toHaveProperty("translations");
});

test("a translator's answer is checked, and a bad one leaves the draft as it was", async () => {
  const id = await insertDraft();
  const previous = answer;
  answer = () => ({ title: "" });
  try {
    expect((await translateTo(id, "he")).status).toBe(500);
  } finally {
    answer = previous;
  }

  const stored = await imports.findOne({ _id: new ObjectId(id) });
  expect(RecipeDraftSchema.parse(stored?.draft)).toEqual(english);
  expect(stored).not.toHaveProperty("original");
});

test("an original in a language the app hasn't is shown again, but nothing is translated into one", async () => {
  const spanish = { ...english, title: "Pasta con tomate", language: "es" };
  const id = await insertDraft({ draft: spanish });
  await translateTo(id, "he");

  const res = await translateTo(id, "es");

  expect(ImportSchema.parse(res.body).draft).toEqual(spanish);
  expect((await translateTo(id, "fr")).status).toBe(400);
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

// A saved recipe (D56): the same versions as a draft's, kept on the recipe.
const recipes = recipesCollection(db);

async function insertRecipe(fields: Partial<RecipeDocument> = {}) {
  const at = new Date("2026-11-01T10:00:00.000Z");
  const recipe: RecipeDocument = {
    _id: new ObjectId(),
    ownerId: userId,
    title: "Tomato pasta",
    description: "Quick.",
    ingredients: [{ name: "spaghetti", quantity: "1/2", unit: "cup" }],
    steps: ["Bake at 350°F."],
    tags: [],
    source: { type: "manual" },
    createdAt: at,
    updatedAt: at,
    ...fields,
  };
  await recipes.insertOne(recipe);
  return recipe._id.toHexString();
}

function translateRecipe(id: string, to: string) {
  return api.post(`/api/recipes/${id}/translate`).send({ to });
}

test("a saved recipe is translated, keeps its original, and switches back and forth with one call", async () => {
  // From before D56: no language stored, so its letters say English.
  const id = await insertRecipe();

  const translated = RecipeSchema.parse((await translateRecipe(id, "he")).body);
  expect(translated).toMatchObject({
    title: "פסטה ברוטב עגבניות",
    language: "he",
    translatedFrom: "en",
  });
  // Not an edit: its date stays, so it isn't marked Edited (D50).
  expect(translated.updatedAt).toBe("2026-11-01T10:00:00.000Z");

  const back = RecipeSchema.parse((await translateRecipe(id, "en")).body);
  expect(back).toMatchObject({ title: "Tomato pasta", description: "Quick.", language: "en" });
  expect(back).not.toHaveProperty("translatedFrom");
  expect((await translateRecipe(id, "he")).body).toMatchObject({ title: "פסטה ברוטב עגבניות" });
  expect(asked).toHaveLength(1);
  expect(await recipes.findOne({ _id: new ObjectId(id) })).toMatchObject({ translations: 1 });
});

test("an edit to a recipe's translation is what comes back after its original", async () => {
  const id = await insertRecipe();
  await translateRecipe(id, "he");
  const edited = {
    title: "פסטה של סבתא",
    ingredients: [{ name: "ספגטי" }],
    steps: ["מבשלים."],
    tags: [],
  };
  expect((await api.put(`/api/recipes/${id}`).send(edited)).status).toBe(200);

  await translateRecipe(id, "en");
  const again = RecipeSchema.parse((await translateRecipe(id, "he")).body);

  expect(again.title).toBe("פסטה של סבתא");
  expect(again.translatedFrom).toBe("en");
  expect(asked).toHaveLength(1);
});

test("a recipe approved from a translated draft switches to its original with no call", async () => {
  const importId = await insertDraft();
  await translateTo(importId, "he");
  const draft = ImportSchema.parse((await api.get(`/api/imports/${importId}`)).body).draft;
  const saved = RecipeSchema.parse(
    (await api.post(`/api/imports/${importId}/approve`).send({ ...draft, language: undefined }))
      .body,
  );

  const back = RecipeSchema.parse((await translateRecipe(saved.id, "en")).body);

  expect(back).toMatchObject({ title: "Tomato pasta", language: "en" });
  expect(asked).toHaveLength(1);
});

test("a Hebrew recipe from before is taken as Hebrew, and another user's isn't found", async () => {
  const id = await insertRecipe({ title: "שקשוקה" });
  expect((await translateRecipe(id, "he")).status).toBe(200);
  expect(asked).toEqual([]);

  const theirs = await insertRecipe({ ownerId: new ObjectId() });
  expect((await translateRecipe(theirs, "he")).status).toBe(404);
});

test("a recipe with the user's own tag is translated, and switching keeps its tags as they are", async () => {
  const id = await insertRecipe({ tags: ["meal:dinner", "custom:grandma's"] });

  const translated = await translateRecipe(id, "he");

  expect(translated.status).toBe(200);
  expect(RecipeSchema.parse(translated.body).tags).toEqual(["meal:dinner", "custom:grandma's"]);
  // A tag taken off while the translation shows stays off on the original.
  const { title, ingredients, steps } = RecipeSchema.parse(translated.body);
  await api.put(`/api/recipes/${id}`).send({ title, ingredients, steps, tags: ["meal:dinner"] });
  const back = RecipeSchema.parse((await translateRecipe(id, "en")).body);
  expect(back.tags).toEqual(["meal:dinner"]);
});

test("an edit to the original drops the translation made before it, so the next one is new", async () => {
  const id = await insertRecipe();
  await translateRecipe(id, "he");
  await translateRecipe(id, "en");
  const fixed = {
    title: "Tomato pasta",
    ingredients: [{ name: "penne" }],
    steps: ["Boil it."],
    tags: [],
  };
  expect((await api.put(`/api/recipes/${id}`).send(fixed)).status).toBe(200);

  await translateRecipe(id, "he");

  expect(asked).toHaveLength(2);
  expect(asked[1]?.draft.ingredients).toEqual([{ name: "penne" }]);
});
