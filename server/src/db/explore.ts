import {
  ExploreItemSchema,
  ExplorePostSchema,
  type ExploreItem,
  type ExplorePost,
  type ExploreLanguage,
  type ExploreSort,
} from "@pinch/shared";
import type { Collection, Document, ObjectId } from "mongodb";
import type { LinkDocument } from "./links.ts";
import { languageOf, type RecipeDocument } from "./recipes.ts";
import { NOT_DELETED } from "./softDelete.ts";

// All recipes (design §14.1, D61), a page of cards at a time: 60, which fills the last row in
// every grid (2, 3, 4 or 5 columns).
export const EXPLORE_PAGE_SIZE = 60;

// A post's card as the query answers it, before the API's shape.
type ExploreRow = Omit<ExploreItem, "thumbnail" | "myRecipeId"> & {
  width?: number;
  height?: number;
  myRecipeId?: ObjectId;
};

// A key of the four sites and their post's id (shared/src/linkKey.ts), not a url: one.
const SITE_KEY = /^(instagram|facebook|youtube|tiktok):/;
// The same, whole, for a key a request names: a site and an id of letters, digits, _ and -.
export const POST_KEY = /^(instagram|facebook|youtube|tiktok):[\w-]{1,100}$/;

// Hebrew letters, as recipeLanguage's \p{Script=Hebrew}. A string, in MongoDB's own syntax
// (PCRE2): a JavaScript regex's \u escapes are refused there.
const HEBREW = "\\p{Hebrew}";

export type ExploreOptions = {
  language: ExploreLanguage;
  sort: ExploreSort;
  offset: number;
  // Whose shelf: their own copy of a post marks its card.
  ownerId: ObjectId;
};

// The shared answers (links, §4.6) that someone saved: the newest answer of each post, with how
// many people have a recipe from it that isn't deleted (D61). Worked out on every request, from
// recipes, so a delete or a restore counts at once and there's no counter to keep in step. The
// cost: every page reads every answer (pictures and all, from disk) and counts every post's
// savers before it cuts the page: fine for hundreds or a few thousand posts, a stored count
// later if not (§11). The page is an offset into that order, as the order is worked out too
// (mongodb.md's ranges need a stored field): a save between two pages can move a post across
// the cut, so the client drops a card it already has. It reads one more than a page, so the
// route knows another page follows.
export function findExplore(
  links: Collection<LinkDocument>,
  { language, sort, offset, ownerId }: ExploreOptions,
) {
  const pipeline: Document[] = [
    // Only a key that is the site and the post's id. A url: key is the link itself, less its
    // tracking (fb.watch, share/r/, vm.tiktok.com): a share link that can name who shared it,
    // which the cache promises never to show (§4.6).
    { $match: { key: SITE_KEY } },
    // Each post's newest answer: a prompt or a model changed since is a version more (§4.6);
    // _id breaks a tie, so the same one is picked every time.
    { $sort: { key: 1, extractedAt: -1, _id: -1 } },
    // What a card shows, so the group holds a few fields of each answer, not the whole draft.
    {
      $project: {
        _id: 0,
        key: 1,
        platform: 1,
        width: "$thumbnail.width",
        height: "$thumbnail.height",
        title: "$draft.title",
        emoji: "$draft.emoji",
        prepMinutes: "$draft.prepMinutes",
        cookMinutes: "$draft.cookMinutes",
        ingredientCount: { $size: "$draft.ingredients" },
        // As a recipe's (recipeLanguage): the model's, or for an answer from before D56,
        // Hebrew by its title's letters, else English.
        language: {
          $ifNull: [
            "$draft.language",
            {
              $cond: [{ $regexMatch: { input: "$draft.title", regex: HEBREW } }, "he", "en"],
            },
          ],
        },
      },
    },
    // One card per post: the first answer of each, its newest by the sort.
    { $group: { _id: "$key", card: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$card" } },
  ];
  if (language !== "all") pipeline.push({ $match: { language } });
  pipeline.push(
    // The people who saved it, one each however many copies, when the last one did, and a
    // recipe of each (the user's own marks the card).
    {
      $lookup: {
        from: "recipes",
        localField: "key",
        foreignField: "source.linkKey",
        pipeline: [
          { $match: { deletedAt: { $exists: false } } },
          {
            $group: {
              _id: "$ownerId",
              savedAt: { $max: "$createdAt" },
              recipeId: { $first: "$_id" },
            },
          },
        ],
        as: "savers",
      },
    },
    {
      $set: {
        saves: { $size: "$savers" },
        savedAt: { $max: "$savers.savedAt" },
        // Missing when the user isn't among the savers: $first of nothing is no field.
        myRecipeId: {
          $first: {
            $map: {
              input: { $filter: { input: "$savers", cond: { $eq: ["$$this._id", ownerId] } } },
              in: "$$this.recipeId",
            },
          },
        },
      },
    },
    // Only posts someone kept: a draft nobody saved isn't on the shelf.
    { $match: { saves: { $gt: 0 } } },
    // key breaks ties, so while nothing changes a page never repeats or skips a post.
    {
      $sort: sort === "popular" ? { saves: -1, savedAt: -1, key: 1 } : { savedAt: -1, key: 1 },
    },
    { $skip: offset },
    { $limit: EXPLORE_PAGE_SIZE + 1 },
    { $project: { savers: 0, savedAt: 0 } },
  );
  return links.aggregate<ExploreRow>(pipeline);
}

// The API's shape: the picture's size when there is one (served apart, as a recipe's).
export function toExploreItem({ width, height, myRecipeId, ...row }: ExploreRow): ExploreItem {
  return ExploreItemSchema.parse({
    ...row,
    myRecipeId: myRecipeId?.toHexString(),
    ...(width !== undefined && height !== undefined && { thumbnail: { width, height } }),
  });
}

// A post's newest answer, without its picture (served apart), or none: one that's on the shelf
// or not, as the caller decides with savesOf.
// A cursor, so its plan can be explained; .next() reads it.
export function findNewestAnswer(
  links: Collection<LinkDocument>,
  key: string,
  projection: Document = { "thumbnail.webp": 0, "thumbnail.small": 0 },
) {
  return links.find({ key }, { projection }).sort({ extractedAt: -1, _id: -1 }).limit(1);
}

// The recipes saved from a post, not deleted: savesOf counts their owners (D61).
export function savedFrom(key: string) {
  return { "source.linkKey": key, ...NOT_DELETED };
}

// How many people have a recipe from the post (D61): findExplore's count, for one.
export async function savesOf(recipes: Collection<RecipeDocument>, key: string) {
  return (await recipes.distinct("ownerId", savedFrom(key))).length;
}

// Whether anyone has a recipe from the post: the first one found, not every owner (savesOf), for
// its picture, asked for by the dozen as a grid loads (docs/metrics/m11.md: p95 556 ms counting).
export async function isSaved(recipes: Collection<RecipeDocument>, key: string) {
  return (await recipes.findOne(savedFrom(key), { projection: { _id: 1 } })) !== null;
}

// The preview's shape (X2): the answer's draft, read only, with what the card says too.
export function toExplorePost(
  link: LinkDocument,
  saves: number,
  myRecipeId: string | undefined,
): ExplorePost {
  const { draft, thumbnail } = link;
  return ExplorePostSchema.parse({
    ...draft,
    key: link.key,
    platform: link.platform,
    // As a recipe's and the shelf's: the model's, or by the title's letters.
    language: languageOf(draft.title, draft.language),
    ...(thumbnail && { thumbnail: { width: thumbnail.width, height: thumbnail.height } }),
    saves,
    myRecipeId,
  });
}
