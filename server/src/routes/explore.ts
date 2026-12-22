import {
  ExploreLanguageSchema,
  ExploreSortSchema,
  type ExploreList,
  type ExplorePost,
} from "@pinch/shared";
import { Router } from "express";
import type { Db } from "mongodb";
import { z } from "zod";
import {
  EXPLORE_PAGE_SIZE,
  findExplore,
  findNewestAnswer,
  isSaved,
  POST_KEY,
  savesOf,
  toExploreItem,
  toExplorePost,
} from "../db/explore.ts";
import { linksCollection } from "../db/links.ts";
import { recipesCollection } from "../db/recipes.ts";
import { HttpError, parseInput } from "../errors.ts";
import { sendThumbnail } from "./thumbnail.ts";

// All recipes (design §14.1, D61): what people saved from public posts, for anyone signed in.
export function exploreRouter(db: Db) {
  const router = Router();
  const links = linksCollection(db);
  const recipes = recipesCollection(db);

  // A post on the shelf, or 404: one nobody saved (or no longer does), a url: key (§4.6, its
  // link can name who shared it) and a key that can't be one all read as not there.
  async function postOnShelf(key: string) {
    if (!POST_KEY.test(key)) throw postNotFound();
    const [link, saves] = await Promise.all([
      findNewestAnswer(links, key).next(),
      savesOf(recipes, key),
    ]);
    if (!link || saves === 0) throw postNotFound();
    return { link, saves };
  }

  router.get("/", async (req, res) => {
    const { lang, sort, cursor } = parseInput(ExploreQuerySchema, req.query);
    const found = await findExplore(links, { language: lang, sort, offset: cursor }).toArray();
    const items = found.slice(0, EXPLORE_PAGE_SIZE);
    // The next page starts where this one ends; null when nothing follows.
    const nextCursor = found.length > EXPLORE_PAGE_SIZE ? String(cursor + EXPLORE_PAGE_SIZE) : null;
    res.json({ items: items.map(toExploreItem), nextCursor } satisfies ExploreList);
  });

  // A post's preview (X2, §14.1): its newest answer, read only.
  router.get("/:key", async (req, res) => {
    const { link, saves } = await postOnShelf(req.params.key);
    res.json(toExplorePost(link, saves) satisfies ExplorePost);
  });

  // Its picture, on the shelf as the post is, but only asking whether anyone saved it (isSaved).
  // Kept a day, not for ever: a newer answer can bring another (D61).
  router.get("/:key/thumbnail", async (req, res) => {
    const { key } = req.params;
    if (!POST_KEY.test(key)) throw postNotFound();
    const [link, saved] = await Promise.all([
      findNewestAnswer(links, key, { thumbnail: 1 }).next(),
      isSaved(recipes, key),
    ]);
    if (!link?.thumbnail || !saved) throw postNotFound();
    sendThumbnail(req, res, link.thumbnail, "private, max-age=86400");
  });

  return router;
}

function postNotFound() {
  return new HttpError(404, "post_not_found", "This recipe isn't in All recipes.");
}

// The cursor is where the page starts in the order (findExplore): a whole number, at most
// 10,000 in (200 pages), so no one asks the database to skip without end.
const ExploreQuerySchema = z.object({
  lang: ExploreLanguageSchema.default("all"),
  sort: ExploreSortSchema.default("popular"),
  cursor: z
    .string("This cursor isn't valid.")
    .regex(/^\d{1,5}$/, "This cursor isn't valid.")
    .transform(Number)
    .pipe(z.number().max(10_000, "This cursor isn't valid."))
    .default(0),
});
