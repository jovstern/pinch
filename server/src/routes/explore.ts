import {
  ExploreLanguageSchema,
  ExploreSortSchema,
  RecipeInputSchema,
  urlOfKey,
  type ExploreList,
  type ExplorePost,
} from "@pinch/shared";
import { Router } from "express";
import { ObjectId, type Db, type Document } from "mongodb";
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
import { importsCollection } from "../db/imports.ts";
import {
  findRecipeOfLink,
  recipesCollection,
  toRecipe,
  type RecipeDocument,
} from "../db/recipes.ts";
import { HttpError, parseInput } from "../errors.ts";
import { linkPinchedBefore, pinchedBefore } from "./pinchedBefore.ts";
import { sendThumbnail } from "./thumbnail.ts";

// All recipes (design §14.1, D61): what people saved from public posts, for anyone signed in.
export function exploreRouter(db: Db) {
  const router = Router();
  const links = linksCollection(db);
  const recipes = recipesCollection(db);
  const imports = importsCollection(db);

  // A post on the shelf, or 404: one nobody saved (or no longer does), a url: key (§4.6, its
  // link can name who shared it) and a key that can't be one all read as not there.
  async function postOnShelf(key: string, projection?: Document) {
    if (!POST_KEY.test(key)) throw postNotFound();
    const [link, saves] = await Promise.all([
      findNewestAnswer(links, key, projection).next(),
      savesOf(recipes, key),
    ]);
    if (!link || saves === 0) throw postNotFound();
    return { link, saves };
  }

  router.get("/", async (req, res) => {
    const { lang, sort, cursor } = parseInput(ExploreQuerySchema, req.query);
    const found = await findExplore(links, {
      language: lang,
      sort,
      offset: cursor,
      ownerId: req.userId,
    }).toArray();
    const items = found.slice(0, EXPLORE_PAGE_SIZE);
    // The next page starts where this one ends; null when nothing follows.
    const nextCursor = found.length > EXPLORE_PAGE_SIZE ? String(cursor + EXPLORE_PAGE_SIZE) : null;
    res.json({ items: items.map(toExploreItem), nextCursor } satisfies ExploreList);
  });

  // A post's preview (X2, §14.1): its newest answer, read only.
  router.get("/:key", async (req, res) => {
    const { key } = req.params;
    const [{ link, saves }, [mine]] = await Promise.all([
      postOnShelf(key),
      findRecipeOfLink(recipes, req.userId, key).toArray(),
    ]);
    res.json(toExplorePost(link, saves, mine?._id.toHexString()) satisfies ExplorePost);
  });

  // Save: the post's newest answer, as it is, a recipe of the user's at once (§14.1, D61), with
  // no review and no import: it was read and saved before, and the user can edit their copy
  // later. One they have already, or still have in the queue, is pointed to (409), as Pinch it
  // on Add recipe does. Free: no model is called, so it counts against no cap. Not idempotent as
  // approve is (§4.4): two saves at the same moment could make two copies, and the client sends
  // one at a time (a POC's trade; a unique field per post would close it).
  router.post("/:key/save", async (req, res) => {
    const { key } = req.params;
    // The whole answer, picture and all: the recipe keeps its own copy of the picture.
    const { link } = await postOnShelf(key, {});
    const existing = await pinchedBefore(recipes, imports, req.userId, key);
    if (existing) throw linkPinchedBefore(existing);
    const { draft } = link;
    const savedAt = new Date();
    const recipe: RecipeDocument = {
      // The form's fields of the draft (its marks and language dropped: nothing to review).
      ...RecipeInputSchema.parse(draft),
      _id: new ObjectId(),
      ownerId: req.userId,
      nutritionPerServing: draft.nutritionPerServing,
      emoji: draft.emoji,
      thumbnail: link.thumbnail,
      // The post's link rebuilt from its key, as the preview credits it: the cache never keeps
      // the link a user pasted (§4.6).
      source: { type: link.platform, url: urlOfKey(key), linkKey: key },
      ...(draft.language && { writtenIn: draft.language }),
      createdAt: savedAt,
      updatedAt: savedAt,
    };
    await recipes.insertOne(recipe);
    res.status(201).location(`/api/recipes/${recipe._id.toHexString()}`).json(toRecipe(recipe));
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
