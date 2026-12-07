import { z } from "zod";
import { messages } from "./messages.ts";
import { RecipeTagSchema, TagSchema } from "./tags.ts";

// An optional text field. Forms send "" for a blank input and models often answer "", so an
// empty string means "not set" (design §9): one meaning, stored one way.
function optionalText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((text) => (text === "" ? undefined : text))
    .optional();
}

function optionalWholeNumber(min: number, max: number, outOfRange: string) {
  return z.int(messages.wholeNumber).min(min, outOfRange).max(max, outOfRange).optional();
}

export const IngredientSchema = z.object({
  name: z.string().trim().min(1, messages.ingredientNameRequired).max(200, messages.under200),
  // Text, not a number: recipes say "1/2", "2-3" or "a pinch".
  quantity: optionalText(50, messages.under50),
  unit: optionalText(50, messages.under50),
  note: optionalText(200, messages.under200),
});

// A recipe's tags. Left out means none: toRecipe parses stored recipes with this, so ones saved
// before tags existed read as []. Each tag once (the default comes first, so it's deduped too).
function tagsOf(tag: z.ZodType<string>) {
  return z
    .array(tag)
    .max(20, messages.tooManyTags)
    .default([])
    .transform((tags) => [...new Set(tags)]);
}

// What the user writes: the body of POST /api/recipes (design §6). Every limit has a message
// the form can show (§8.1).
export const RecipeInputSchema = z.object({
  title: z.string().trim().min(1, messages.titleRequired).max(200, messages.titleTooLong),
  description: optionalText(2000, messages.descriptionTooLong),
  ingredients: z
    .array(IngredientSchema)
    .min(1, messages.ingredientsRequired)
    .max(100, messages.tooManyIngredients),
  steps: z
    .array(z.string().trim().min(1, messages.stepEmpty).max(2000, messages.stepTooLong))
    .min(1, messages.stepsRequired)
    .max(100, messages.tooManySteps),
  servings: optionalWholeNumber(1, 100, messages.servingsRange),
  prepMinutes: optionalWholeNumber(0, 1440, messages.prepRange),
  cookMinutes: optionalWholeNumber(0, 1440, messages.cookRange),
  // The lists' tags and the user's own (D53).
  tags: tagsOf(RecipeTagSchema),
});

// Per serving, estimated by Gemini from the ingredients (design D14): always an estimate, and
// shown as one. Calories in kcal, the rest in grams. Not in the form: the user doesn't write it (D20).
export const NutritionSchema = z.object({
  calories: z.number().min(0).max(10_000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1000),
  fatG: z.number().min(0).max(1000),
});

// A recipe's face when it has no picture (design D25): one emoji for the dish, which the model
// picks. Only a hint, as the marks below, so it never fails a draft or a recipe: anything but
// one emoji (two, a word, "", not a string) is dropped, as if it weren't there. One emoji is one
// grapheme, which a ZWJ sequence or a skin tone still is, and pictographic (so a flag or a keycap
// is dropped too); the length cap keeps out a "grapheme" padded with a thousand combining marks.
export const EmojiSchema = z
  .string()
  .trim()
  .transform((text) => (isOneEmoji(text) ? text : undefined))
  .optional()
  .catch(undefined);

// Older browsers (Firefox before 125) have no Segmenter. There every emoji is dropped rather than
// thrown: catch doesn't catch what a transform throws, and a throw would fail the whole list.
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : undefined;

function isOneEmoji(text: string) {
  if (!segmenter) return false;
  const graphemes = [...segmenter.segment(text)];
  return text.length <= 16 && graphemes.length === 1 && /\p{Extended_Pictographic}/u.test(text);
}

// A field the model was unsure of, or couldn't find in the post, and why: a "thing to look at"
// on the draft (design §6, §9). The path names the field as the API's errors do (§8.1): "title",
// "servings", "prepMinutes", "cookMinutes", "steps.2" or "ingredients.3.quantity" (or .unit,
// .name), counting from 0. A reason too long is cut, not refused: a mark never fails a draft.
export const UncertainFieldSchema = z.object({
  path: z.string(),
  reason: z
    .string()
    .trim()
    .transform((reason) => reason.slice(0, 200)),
});

// The most marks a draft keeps: a few things to look at, not the whole recipe.
export const MAX_UNCERTAIN = 10;

const markablePath =
  /^(?:title|servings|prepMinutes|cookMinutes|steps\.(0|[1-9]\d*)|ingredients\.(0|[1-9]\d*)\.(?:quantity|unit|name))$/;

// Whether a mark's path names a field of this draft: one of the paths above, and a step or an
// ingredient it has.
function markExists(path: string, draft: { steps: unknown[]; ingredients: unknown[] }) {
  const match = markablePath.exec(path);
  if (!match) return false;
  const [, step, ingredient] = match;
  if (step !== undefined) return Number(step) < draft.steps.length;
  if (ingredient !== undefined) return Number(ingredient) < draft.ingredients.length;
  return true;
}

// What the worker makes (§4.1): a recipe as the user would write it, the nutrition estimate,
// which only the model gives, and the fields to look at. Marks are only a hint, so they never
// fail a draft: a list that isn't one (null, a mark without a reason or a path) is dropped
// whole (catch); a mark that names no field of the draft (a path malformed, or past the last
// step), has an empty reason or repeats a field is dropped; and only the first MAX_UNCERTAIN
// are kept. Checked on every parse, so when the worker saves the draft and when the API reads
// it (overwrite: a transform that keeps the type, and the schema an object, so its shape can
// still be read).
export const RecipeDraftSchema = RecipeInputSchema.extend({
  // Only the lists' tags: the JSON schema made from this names each one, so the model picks
  // from them and never writes its own (design §9, D53).
  tags: tagsOf(TagSchema),
  nutritionPerServing: NutritionSchema.optional(),
  emoji: EmojiSchema,
  uncertain: z.array(UncertainFieldSchema).optional().catch(undefined),
  // The language its text is in, as the model says it (ISO 639-1: "en", "he"): the review offers
  // a translation when it isn't the page's (design D56). Only a hint: any other value is dropped.
  language: z
    .string()
    .optional()
    .catch(undefined)
    .describe("The language the recipe is written in, as its ISO 639-1 code: en, he, …"),
}).overwrite((draft) => {
  // catch leaves a key as undefined: gone, so the database doesn't store it as null.
  const rest = { ...draft };
  // A code, maybe with its region ("en-US"); a name ("Spanish") isn't one, so it's dropped.
  const language = /^([a-z]{2})(?:[-_][a-z0-9]+)?$/i.exec(rest.language?.trim() ?? "")?.[1];
  if (language) rest.language = language.toLowerCase();
  else delete rest.language;
  if (!rest.uncertain) {
    delete rest.uncertain;
    return rest;
  }
  const paths = new Set<string>();
  const uncertain = rest.uncertain.filter((mark) => {
    const keep = mark.reason !== "" && !paths.has(mark.path) && markExists(mark.path, rest);
    // Only a kept mark claims its field: a dropped one doesn't hide a good one after it.
    if (keep) paths.add(mark.path);
    return keep;
  });
  return { ...rest, uncertain: uncertain.slice(0, MAX_UNCERTAIN) };
});

// A recipe's (or a draft's) picture, from its post (design §5): its size, so the page keeps
// its place before it loads. The image itself is served apart: GET /api/recipes/:id/thumbnail.
export const ThumbnailSchema = z.object({ width: z.int(), height: z.int() });

export const SourceSchema = z.object({
  type: z.enum(["instagram", "facebook", "youtube", "tiktok", "text", "image", "manual"]),
  // http(s) only: the client renders it as a link, and a javascript: URL would run code.
  url: z.url({ protocol: /^https?$/ }).optional(),
});

// A recipe as the API sends it: the ids and dates are strings (mongodb.md).
export const RecipeSchema = RecipeInputSchema.extend({
  id: z.string(),
  nutritionPerServing: NutritionSchema.optional(),
  emoji: EmojiSchema,
  thumbnail: ThumbnailSchema.optional(),
  source: SourceSchema,
  // The language it's in (design D56; by its letters when none is stored), and, saved from or
  // turned into a translation, the original's: the page offers the other.
  language: z.string().optional(),
  translatedFrom: z.string().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

// My recipes' Sort and Filters (design §7), as GET /api/recipes and the page's address take them.
// The order: newest first (the default), the least total time first, or by title.
export const RecipeSortSchema = z.enum(["newest", "quickest", "az"], messages.sort);
// The most minutes a recipe takes, prep and cook together ("30 min or less").
export const TimeLimitSchema = z.enum(["15", "30", "60"], messages.time);
// Where a recipe came from, as Filters ask it (design D52): the four sites, pictures, or the
// user's own words ("manual", which here takes pasted text too: it has no choice of its own yet).
export const ListSourceSchema = SourceSchema.shape.type.extract(
  ["youtube", "facebook", "instagram", "tiktok", "image", "manual"],
  messages.source,
);

// GET /api/recipes, a page at a time. nextCursor asks for the next page, and is null on the last
// one (design §7).
export const RecipeListSchema = z.object({
  items: z.array(RecipeSchema),
  nextCursor: z.string().nullable(),
});

// GET /api/recipes/:id/similar: a few of the user's other recipes like this one (design D51).
export const SimilarRecipesSchema = z.object({ items: z.array(RecipeSchema) });

// GET /api/recipes/count: how many recipes the user has (the My recipes tab, design §14).
export const RecipeCountSchema = z.object({ count: z.number().int().nonnegative() });

export type Ingredient = z.infer<typeof IngredientSchema>;
export type RecipeInput = z.infer<typeof RecipeInputSchema>;
export type Nutrition = z.infer<typeof NutritionSchema>;
export type RecipeDraft = z.infer<typeof RecipeDraftSchema>;
export type UncertainField = z.infer<typeof UncertainFieldSchema>;
export type Thumbnail = z.infer<typeof ThumbnailSchema>;
export type Recipe = z.infer<typeof RecipeSchema>;
export type RecipeCount = z.infer<typeof RecipeCountSchema>;
export type RecipeList = z.infer<typeof RecipeListSchema>;
export type SimilarRecipes = z.infer<typeof SimilarRecipesSchema>;
export type RecipeSort = z.infer<typeof RecipeSortSchema>;
export type TimeLimit = z.infer<typeof TimeLimitSchema>;
export type ListSource = z.infer<typeof ListSourceSchema>;
