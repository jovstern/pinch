import { ExploreLanguageSchema, ExploreSortSchema, type ExploreList } from "@pinch/shared";
import { Router } from "express";
import type { Db } from "mongodb";
import { z } from "zod";
import { EXPLORE_PAGE_SIZE, findExplore, toExploreItem } from "../db/explore.ts";
import { linksCollection } from "../db/links.ts";
import { parseInput } from "../errors.ts";

// All recipes (design §14.1, D61): what people saved from public posts, for anyone signed in.
export function exploreRouter(db: Db) {
  const router = Router();
  const links = linksCollection(db);

  router.get("/", async (req, res) => {
    const { lang, sort, cursor } = parseInput(ExploreQuerySchema, req.query);
    const found = await findExplore(links, { language: lang, sort, offset: cursor }).toArray();
    const items = found.slice(0, EXPLORE_PAGE_SIZE);
    // The next page starts where this one ends; null when nothing follows.
    const nextCursor = found.length > EXPLORE_PAGE_SIZE ? String(cursor + EXPLORE_PAGE_SIZE) : null;
    res.json({ items: items.map(toExploreItem), nextCursor } satisfies ExploreList);
  });

  return router;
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
