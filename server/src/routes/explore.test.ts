import { ExploreListSchema } from "@pinch/shared";
import { Binary, ObjectId } from "mongodb";
import { pino } from "pino";
import request from "supertest";
import { beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import { createIndexes } from "../db/indexes.ts";
import { findExplore } from "../db/explore.ts";
import { linksCollection, type LinkDocument } from "../db/links.ts";
import { recipesCollection, type RecipeDocument } from "../db/recipes.ts";
import { createTestDb } from "../testDb.ts";
import { createTestUser } from "../testUser.ts";

const db = createTestDb();
await createIndexes(db);
const app = createApp({ logger: pino({ level: "silent" }), db });
const { cookie } = await createTestUser(db);
const api = request.agent(app).set("Cookie", cookie);
const links = linksCollection(db);
const recipes = recipesCollection(db);

beforeEach(async () => {
  await links.deleteMany({});
  await recipes.deleteMany({});
});

// A post's shared answer (§4.6), as the worker keeps it.
async function post(key: string, title: string, more: Partial<LinkDocument> = {}) {
  await links.insertOne({
    _id: new ObjectId(),
    key,
    version: "v1",
    platform: "instagram",
    draft: { title, ingredients: [{ name: "eggs" }, { name: "salt" }], steps: ["Cook."], tags: [] },
    model: "gemini",
    extractedAt: new Date("2026-12-01"),
    ...more,
  });
}

// Someone's recipe saved from that post.
async function save(key: string, ownerId = new ObjectId(), more: Partial<RecipeDocument> = {}) {
  await recipes.insertOne({
    _id: new ObjectId(),
    ownerId,
    title: "x",
    ingredients: [{ name: "eggs" }],
    steps: ["Cook."],
    tags: [],
    source: { type: "instagram", linkKey: key },
    createdAt: new Date("2026-12-02"),
    updatedAt: new Date("2026-12-02"),
    ...more,
  });
  return ownerId;
}

async function shelf(query = "") {
  const response = await api.get(`/api/explore${query}`);
  expect(response.status).toBe(200);
  return ExploreListSchema.parse(response.body);
}

test("a saved post is on the shelf as a card", async () => {
  await post("instagram:A", "Shakshuka");
  await save("instagram:A");

  const { items, nextCursor } = await shelf();

  expect(items).toEqual([
    {
      key: "instagram:A",
      platform: "instagram",
      title: "Shakshuka",
      ingredientCount: 2,
      language: "en",
      saves: 1,
    },
  ]);
  expect(nextCursor).toBeNull();
});

test("a post nobody saved isn't on the shelf", async () => {
  await post("instagram:B", "Nobody kept this");

  expect((await shelf()).items).toEqual([]);
});

test("a post read twice is one card, from its newest answer", async () => {
  await post("instagram:A", "Old shakshuka");
  await post("instagram:A", "Shakshuka", { version: "v2", extractedAt: new Date("2026-12-05") });
  await save("instagram:A");

  expect((await shelf()).items.map((item) => item.title)).toEqual(["Shakshuka"]);
});

test("a post keyed by its link (url:…) isn't on the shelf: the link can name who shared it", async () => {
  await post("url:facebook.com/share/r/1AbCdEf", "Shared by someone");
  await save("url:facebook.com/share/r/1AbCdEf");

  expect((await shelf()).items).toEqual([]);
});

test("Popular counts each person once, and a deleted recipe not at all", async () => {
  await post("instagram:A", "Twice by one");
  await post("instagram:B", "Once each by two");
  const owner = await save("instagram:A");
  await save("instagram:A", owner);
  await save("instagram:A", new ObjectId(), { deletedAt: new Date() });
  await save("instagram:B");
  await save("instagram:B");

  const { items } = await shelf("?sort=popular");

  expect(items.map(({ key, saves }) => [key, saves])).toEqual([
    ["instagram:B", 2],
    ["instagram:A", 1],
  ]);
});

test("Newest puts the post saved last first", async () => {
  await post("instagram:A", "Saved first");
  await post("instagram:B", "Saved last");
  await save("instagram:A", new ObjectId(), { createdAt: new Date("2026-12-03") });
  await save("instagram:B", new ObjectId(), { createdAt: new Date("2026-12-04") });

  const { items } = await shelf("?sort=newest");

  expect(items.map((item) => item.key)).toEqual(["instagram:B", "instagram:A"]);
});

test("a language keeps its own recipes; one with none stored is told by its title's letters", async () => {
  await post("instagram:A", "Shakshuka");
  await post("instagram:B", "שקשוקה");
  await post("instagram:C", "Gazpacho", {
    draft: { title: "Gazpacho", ingredients: [], steps: ["Blend."], tags: [], language: "es" },
  });
  for (const key of ["instagram:A", "instagram:B", "instagram:C"]) await save(key);

  expect((await shelf("?lang=he")).items.map((item) => item.title)).toEqual(["שקשוקה"]);
  expect((await shelf("?lang=en")).items.map((item) => item.title)).toEqual(["Shakshuka"]);
  expect((await shelf("?lang=all")).items).toHaveLength(3);
});

test("a card has its picture's size, never the picture", async () => {
  const webp = new Binary(Buffer.from("webp"));
  await post("instagram:A", "Shakshuka", { thumbnail: { webp, width: 400, height: 500 } });
  await save("instagram:A");

  const { items } = await shelf();

  expect(items[0]?.thumbnail).toEqual({ width: 400, height: 500 });
  expect(JSON.stringify(items)).not.toContain("webp");
});

test("the shelf comes 50 at a time, the next page where the last one ended", async () => {
  const keys = Array.from({ length: 51 }, (_, i) => `instagram:${String(i).padStart(2, "0")}`);
  for (const key of keys) {
    await post(key, key);
    await save(key);
  }

  const first = await shelf();
  const second = await shelf(`?cursor=${first.nextCursor ?? ""}`);

  expect(first.items).toHaveLength(50);
  expect(first.nextCursor).toBe("50");
  expect(second.items.map((item) => item.key)).toEqual([keys[50]]);
  expect(second.nextCursor).toBeNull();
});

test("a cursor that isn't a place in the list, or an unknown order, answers 400", async () => {
  expect((await api.get("/api/explore?cursor=abc")).status).toBe(400);
  expect((await api.get("/api/explore?cursor=99999")).status).toBe(400);
  expect((await api.get("/api/explore?sort=quickest")).status).toBe(400);
});

test("signed out, the shelf answers 401", async () => {
  expect((await request(app).get("/api/explore")).status).toBe(401);
});

// The two lookups of findExplore, explained (mongodb.md).
async function explainShelf() {
  await post("instagram:A", "Shakshuka");
  await save("instagram:A");
  const plan = await findExplore(links, { language: "all", sort: "popular", offset: 0 }).explain(
    "executionStats",
  );
  return JSON.stringify(plan);
}

test("each post's newest answer is read in the links index's order", async () => {
  expect(await explainShelf()).toContain("key_1_extractedAt_-1__id_-1");
});

test("counting who saved a post reads recipes by its index, not all of them", async () => {
  expect(await explainShelf()).toContain("source.linkKey_1_ownerId_1");
});
