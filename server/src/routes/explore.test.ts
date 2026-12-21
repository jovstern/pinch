import { ExploreListSchema, ExplorePostSchema } from "@pinch/shared";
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

// A post's preview and picture (X2).
test("a post's preview is its newest answer, read only, with how many saved it", async () => {
  await post("instagram:A", "Old shakshuka");
  await post("instagram:A", "Shakshuka", { version: "v2", extractedAt: new Date("2026-12-05") });
  await save("instagram:A");
  await save("instagram:A");

  const response = await api.get("/api/explore/instagram%3AA");

  expect(response.status).toBe(200);
  expect(ExplorePostSchema.parse(response.body)).toEqual({
    key: "instagram:A",
    platform: "instagram",
    title: "Shakshuka",
    ingredients: [{ name: "eggs" }, { name: "salt" }],
    steps: ["Cook."],
    tags: [],
    language: "en",
    saves: 2,
  });
});

test("a post nobody saved has no preview", async () => {
  await post("instagram:A", "Nobody kept this");

  expect((await api.get("/api/explore/instagram%3AA")).status).toBe(404);
});

test("a url: key, or one that can't be a post, has no preview", async () => {
  await post("url:fb.watch/abc", "Shared by someone");
  await save("url:fb.watch/abc");

  expect((await api.get(`/api/explore/${encodeURIComponent("url:fb.watch/abc")}`)).status).toBe(
    404,
  );
  expect((await api.get("/api/explore/instagram%3A%24where")).status).toBe(404);
});

test("a post's picture is its newest answer's, kept a day", async () => {
  const webp = new Binary(Buffer.from("webp"));
  const small = new Binary(Buffer.from("small"));
  await post("instagram:A", "Shakshuka", { thumbnail: { webp, small, width: 400, height: 500 } });
  await save("instagram:A");

  const picture = await api.get("/api/explore/instagram%3AA/thumbnail").buffer(true);
  const tile = await api.get("/api/explore/instagram%3AA/thumbnail?size=small").buffer(true);

  expect(picture.status).toBe(200);
  expect(picture.headers["content-type"]).toBe("image/webp");
  expect(picture.headers["cache-control"]).toBe("private, max-age=86400");
  expect(Buffer.from(picture.body as Buffer).toString()).toBe("webp");
  expect(Buffer.from(tile.body as Buffer).toString()).toBe("small");
});

test("a post with no picture answers 404 for it", async () => {
  await post("instagram:A", "Shakshuka");
  await save("instagram:A");

  expect((await api.get("/api/explore/instagram%3AA/thumbnail")).status).toBe(404);
});

test("a post's preview reads its newest answer and its savers by their indexes", async () => {
  const answer = await links
    .find({ key: "instagram:A" })
    .sort({ extractedAt: -1, _id: -1 })
    .limit(1)
    .explain("executionStats");
  const savers = await db.command({
    explain: {
      distinct: "recipes",
      key: "ownerId",
      query: { "source.linkKey": "instagram:A", deletedAt: { $exists: false } },
    },
    verbosity: "executionStats",
  });

  expect(JSON.stringify(answer)).toContain("key_1_extractedAt_-1__id_-1");
  expect(JSON.stringify(savers)).toContain("source.linkKey_1_ownerId_1");
});
