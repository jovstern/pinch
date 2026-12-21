import {
  ExploreItemSchema,
  type ExploreItem,
  type ExploreLanguage,
  type ExploreSort,
} from "@pinch/shared";
import type { Collection, Document } from "mongodb";
import type { LinkDocument } from "./links.ts";

// All recipes (design §14.1, D61), a page of cards at a time.
export const EXPLORE_PAGE_SIZE = 50;

// A post's card as the query answers it, before the API's shape.
type ExploreRow = Omit<ExploreItem, "thumbnail"> & { width?: number; height?: number };

export type ExploreOptions = { language: ExploreLanguage; sort: ExploreSort; offset: number };

// The shared answers (links, §4.6) that someone saved: the newest answer of each post, with how
// many people have a recipe from it that isn't deleted (D61). Worked out on every request, from
// recipes, so a delete or a restore counts at once and there's no counter to keep in step: every
// post is read, which is fine for hundreds or a few thousand (a stored count later, if not). The
// page is an offset into that order, as the order is worked out too (mongodb.md's ranges need a
// stored field). It reads one more than a page, so the route knows another page follows.
export function findExplore(
  links: Collection<LinkDocument>,
  { language, sort, offset }: ExploreOptions,
) {
  const pipeline: Document[] = [
    // Each post's newest answer: a prompt or a model changed since is a version more (§4.6).
    { $sort: { key: 1, extractedAt: -1 } },
    {
      $group: {
        _id: "$key",
        platform: { $first: "$platform" },
        draft: { $first: "$draft" },
        width: { $first: "$thumbnail.width" },
        height: { $first: "$thumbnail.height" },
      },
    },
    {
      $project: {
        _id: 0,
        key: "$_id",
        platform: 1,
        // $first gives null for a post with no picture: left out instead.
        width: { $ifNull: ["$width", "$$REMOVE"] },
        height: { $ifNull: ["$height", "$$REMOVE"] },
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
              $cond: [{ $regexMatch: { input: "$draft.title", regex: /[֐-׿]/ } }, "he", "en"],
            },
          ],
        },
      },
    },
  ];
  if (language !== "all") pipeline.push({ $match: { language } });
  pipeline.push(
    // The people who saved it, one each however many copies, and when the last one did.
    {
      $lookup: {
        from: "recipes",
        localField: "key",
        foreignField: "source.linkKey",
        pipeline: [
          { $match: { deletedAt: { $exists: false } } },
          { $group: { _id: "$ownerId", savedAt: { $max: "$createdAt" } } },
        ],
        as: "savers",
      },
    },
    { $set: { saves: { $size: "$savers" }, savedAt: { $max: "$savers.savedAt" } } },
    // Only posts someone kept: a draft nobody saved isn't on the shelf.
    { $match: { saves: { $gt: 0 } } },
    // key breaks ties, so a page never repeats or skips a post.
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
export function toExploreItem({ width, height, ...row }: ExploreRow): ExploreItem {
  return ExploreItemSchema.parse({
    ...row,
    ...(width !== undefined && height !== undefined && { thumbnail: { width, height } }),
  });
}
