import { z } from "zod";
import { PlatformSchema } from "./import.ts";
import { EmojiSchema, ThumbnailSchema } from "./recipe.ts";

// All recipes (design §14.1, D61): the public posts people saved, from the shared links cache,
// one card per post. Popular first: the most people who saved one; or Newest, the last saved.
export const ExploreSortSchema = z.enum(["popular", "newest"], "Sort by popular or newest.");

// The recipes' language: the page's (the default the client sends) or all of them.
export const ExploreLanguageSchema = z.enum(["en", "he", "all"], "Pick en, he or all.");

// A post's card. key is the post (linkKey, §4.6): which post it is, never the link pasted.
export const ExploreItemSchema = z.object({
  key: z.string(),
  platform: PlatformSchema,
  title: z.string(),
  emoji: EmojiSchema,
  thumbnail: ThumbnailSchema.optional(),
  prepMinutes: z.number().optional(),
  cookMinutes: z.number().optional(),
  ingredientCount: z.number().int(),
  language: z.string(),
  // How many people have it in My recipes (not deleted): Popular's order.
  saves: z.number().int().positive(),
});

// GET /api/explore, a page at a time; nextCursor is null on the last page.
export const ExploreListSchema = z.object({
  items: z.array(ExploreItemSchema),
  nextCursor: z.string().nullable(),
});

export type ExploreSort = z.infer<typeof ExploreSortSchema>;
export type ExploreLanguage = z.infer<typeof ExploreLanguageSchema>;
export type ExploreItem = z.infer<typeof ExploreItemSchema>;
export type ExploreList = z.infer<typeof ExploreListSchema>;
