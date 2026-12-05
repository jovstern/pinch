import {
  ListSourceSchema,
  RecipeInputSchema,
  TranslateInputSchema,
  RecipeSortSchema,
  RecipeTagSchema,
  TimeLimitSchema,
  type RecipeCount,
  type RecipeList,
  type SimilarRecipes,
  type RecipeSort,
} from "@pinch/shared";
import express from "express";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import {
  findRecipes,
  findSimilarRecipes,
  PAGE_SIZE,
  recipeLanguage,
  recipesCollection,
  toRecipe,
  type ListedRecipe,
  type RecipeCursor,
  type RecipeDocument,
} from "../db/recipes.ts";
import { NOT_DELETED } from "../db/softDelete.ts";
import { WITHOUT_MEDIA } from "../db/thumbnail.ts";
import { HttpError, parseInput } from "../errors.ts";
import { titleEmoji } from "../titleEmoji.ts";
import { MAX_TRANSLATIONS, switchLanguage, type Translate } from "../translate.ts";
import { sendThumbnail } from "./thumbnail.ts";

// Every query filters by ownerId: a user only ever sees their own recipes (design §1, §8.3).
// And every read leaves out the deleted ones, kept a while for Undo (D27).
// translate: a recipe into another language (D56), none when Gemini has no key.
export function recipesRouter(db: Db, { translate }: { translate?: Translate } = {}) {
  const recipes = recipesCollection(db);
  const router = express.Router();

  router.get("/", async (req, res) => {
    const { q, tags, source, time, sort, cursor } = parseInput(ListQuerySchema, req.query);
    const found = await findRecipes(recipes, req.userId, {
      q,
      tags,
      sources: source,
      maxMinutes: time,
      sort,
      // A search answers its best matches as one page, so it has no cursor; one sent with it is
      // ignored (design §7).
      after: q ? undefined : cursor,
    }).toArray();
    const items = found.slice(0, PAGE_SIZE);
    const last = items.at(-1);
    // Only when there is one more recipe after this page: the last page says null. (`last` is
    // always there when there is more; the check is for TypeScript.)
    // A search has no next page, so a cursor's order is always the list's: newest if none.
    const nextCursor =
      found.length > PAGE_SIZE && last ? toCursorText(last, sort ?? "newest") : null;
    res.json({ items: items.map(toRecipe), nextCursor } satisfies RecipeList);
  });

  // The tab's count (design §14): the list is paged, so it can't count them. Its own route, not a
  // total on the list: the header asks on every page, and a count needs no recipes sent.
  router.get("/count", async (req, res) => {
    const count = await recipes.countDocuments({ ownerId: req.userId, ...NOT_DELETED });
    res.json({ count } satisfies RecipeCount);
  });

  router.post("/", async (req, res) => {
    const input = parseInput(RecipeInputSchema, req.body);
    const now = new Date();
    const recipe: RecipeDocument = {
      ...input,
      _id: new ObjectId(),
      ownerId: req.userId,
      // No model to pick one: the title's, if it names a dish we know (D25).
      emoji: titleEmoji(input.title),
      source: { type: "manual" },
      createdAt: now,
      updatedAt: now,
    };
    await recipes.insertOne(recipe);
    res.status(201).location(`/api/recipes/${recipe._id.toHexString()}`).json(toRecipe(recipe));
  });

  router.get("/:id", async (req, res) => {
    const recipe = await recipes.findOne(
      { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED },
      { projection: WITHOUT_MEDIA },
    );
    if (!recipe) throw recipeNotFound();
    res.json(toRecipe(recipe));
  });

  // Up to four of the user's other recipes like this one, for under it (design D51). Its own
  // route, so the recipe itself is never kept waiting for them.
  router.get("/:id/similar", async (req, res) => {
    const recipe = await recipes.findOne(
      { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED },
      { projection: WITHOUT_MEDIA },
    );
    if (!recipe) throw recipeNotFound();
    const similar = await findSimilarRecipes(recipes, recipe).toArray();
    res.json({ items: similar.map(toRecipe) } satisfies SimilarRecipes);
  });

  // The recipe's picture (§5), apart from the recipe, so lists stay small.
  router.get("/:id/thumbnail", async (req, res) => {
    const recipe = await recipes.findOne(
      { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED },
      { projection: { thumbnail: 1 } },
    );
    // No picture: as good as no recipe, for an <img>.
    if (!recipe?.thumbnail) throw recipeNotFound();
    sendThumbnail(req, res, recipe.thumbnail);
  });

  // PUT, not PATCH: the form always sends the whole recipe, so an optional field it leaves out
  // is cleared rather than kept (design §8).
  router.put("/:id", async (req, res) => {
    const input = parseInput(RecipeInputSchema, req.body);
    const filter = { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED };
    const existing = await recipes.findOne(filter);
    if (!existing) throw recipeNotFound();
    // A save that changes nothing isn't an edit: its date stays, as the Edited mark reads the
    // dates (design D50). As JSON, which leaves out a blank field both ways. A stored recipe the
    // schema no longer takes counts as changed, rather than failing the save.
    const stored = RecipeInputSchema.safeParse(existing);
    const unchanged = stored.success && JSON.stringify(input) === JSON.stringify(stored.data);
    // Every stored field the form doesn't send is kept here, or replaceOne erases it (D20).
    const recipe: RecipeDocument = {
      ...input,
      _id: existing._id,
      ownerId: existing.ownerId,
      nutritionPerServing: existing.nutritionPerServing,
      emoji: existing.emoji,
      thumbnail: existing.thumbnail,
      source: existing.source,
      // Its language and its versions (D56): an edit changes what's shown, the translation if
      // it's one, and the original stays as it was made.
      ...(existing.writtenIn && { writtenIn: existing.writtenIn }),
      ...(existing.translatedFrom && { translatedFrom: existing.translatedFrom }),
      ...(existing.original && { original: existing.original }),
      // A translation made before an edit to the original would bring the old text back: gone,
      // so the next Translate makes a new one. An edit to the translation is kept as it.
      ...(existing.translation &&
        (unchanged || existing.original) && { translation: existing.translation }),
      ...(existing.translations && { translations: existing.translations }),
      sourceImportId: existing.sourceImportId,
      createdAt: existing.createdAt,
      updatedAt: unchanged ? existing.updatedAt : new Date(),
    };
    // Deleted between the read and the write: not found, like any missing recipe.
    const { matchedCount } = await recipes.replaceOne(filter, recipe);
    if (matchedCount === 0) throw recipeNotFound();
    res.json(toRecipe(recipe));
  });

  // The recipe in another of the app's languages, its units converted, or back (D56): as a
  // draft's translation (POST /api/imports/:id/translate), with the same versions, kept on the
  // recipe. Not an edit: its date stays, so it isn't marked Edited (D50).
  router.post("/:id/translate", async (req, res) => {
    const { to } = parseInput(TranslateInputSchema, req.body);
    const filter = { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED };
    const found = await recipes.findOne(filter, { projection: WITHOUT_MEDIA });
    if (!found) throw recipeNotFound();
    const { title, description, ingredients, steps, servings, prepMinutes, cookMinutes, tags } =
      found;
    const current = {
      ...{ title, description, ingredients, steps, servings, prepMinutes, cookMinutes, tags },
      nutritionPerServing: found.nutritionPerServing,
      emoji: found.emoji,
      language: recipeLanguage(found),
    };
    const next = await switchLanguage(
      { current, original: found.original, translation: found.translation },
      to,
      {
        translate,
        count: async () => {
          const { matchedCount } = await recipes.updateOne(
            { ...filter, translations: { $not: { $gte: MAX_TRANSLATIONS } } },
            { $inc: { translations: 1 } },
          );
          return matchedCount === 1;
        },
      },
    );
    if (!next) {
      res.json(toRecipe(found));
      return;
    }
    // What's shown becomes the version asked for; a field it hasn't is cleared, as PUT does.
    // The tags are the recipe's as they are now, whatever the version: they're no language's.
    const shown = RecipeInputSchema.parse({ ...next.current, tags: found.tags });
    const cleared = (["description", "servings", "prepMinutes", "cookMinutes"] as const).filter(
      (field) => shown[field] === undefined,
    );
    // Only over the recipe as it was read: an edit saved during the call isn't overwritten.
    const recipe = await recipes.findOneAndUpdate(
      { ...filter, title: found.title, updatedAt: found.updatedAt },
      {
        $set: {
          ...shown,
          writtenIn: next.current.language,
          ...(next.original && {
            original: next.original,
            translatedFrom: next.original.language,
          }),
          ...(next.translation && { translation: next.translation }),
        },
        // Only when there's something: an empty $unset is refused by older MongoDB.
        ...((cleared.length > 0 || !next.original) && {
          $unset: {
            ...Object.fromEntries(cleared.map((field) => [field, ""])),
            ...(!next.original && { original: "", translatedFrom: "" }),
          },
        }),
      },
      { returnDocument: "after", projection: WITHOUT_MEDIA },
    );
    // Deleted or edited meanwhile.
    if (!recipe) {
      throw new HttpError(409, "recipe_changed", "The recipe changed meanwhile. Try again.");
    }
    res.json(toRecipe(recipe));
  });

  // Kept a while, to undo (D27): it's only marked deleted, and every read above leaves it out.
  // Deleting it again is a 404, as for any recipe that isn't there.
  router.delete("/:id", async (req, res) => {
    const { matchedCount } = await recipes.updateOne(
      { _id: parseId(req.params.id), ownerId: req.userId, ...NOT_DELETED },
      { $set: { deletedAt: new Date() } },
    );
    if (matchedCount === 0) throw recipeNotFound();
    res.status(204).end();
  });

  // Undo of a delete: the recipe is back as it was. Safe to repeat: one that isn't deleted is
  // answered as it is. Once the TTL has deleted it for good (D27), it's a 404.
  router.post("/:id/restore", async (req, res) => {
    const recipe = await recipes.findOneAndUpdate(
      { _id: parseId(req.params.id), ownerId: req.userId },
      { $unset: { deletedAt: "" } },
      { returnDocument: "after", projection: WITHOUT_MEDIA },
    );
    if (!recipe) throw recipeNotFound();
    res.json(toRecipe(recipe));
  });

  return router;
}

// The list's query string (design §8). q is a search; blank means none. Tags and sources are
// comma-separated: "cuisine:italian,meal:dinner", "instagram,manual". time is the most minutes a
// recipe takes; sort the order: when left out, newest first, or with q, the best match first.
// The cursor is the order, the last recipe's value in it and its id, "<order>:<value>_<id>": the
// client sends back the nextCursor it was given and never reads it (§7).
const ListQuerySchema = z
  .object({
    q: z
      .string("Search for one thing at a time.")
      .trim()
      .max(200, "Keep the search under 200 characters.")
      .optional(),
    tags: z
      .string("Send the tags once, comma-separated.")
      .transform((text) => text.split(","))
      .pipe(z.array(RecipeTagSchema).max(20, "Filter by up to 20 tags."))
      .optional(),
    source: z
      .string("Send the sources once, comma-separated.")
      .transform((text) => text.split(","))
      .pipe(z.array(ListSourceSchema))
      .optional(),
    time: TimeLimitSchema.transform(Number).optional(),
    sort: RecipeSortSchema.optional(),
    cursor: z.string("This cursor isn't valid.").optional(),
  })
  // The cursor must belong to the order asked (it's read by it), so it's checked once sort is
  // known.
  .transform(({ cursor, ...query }, context) => {
    if (cursor === undefined) return { ...query, cursor: undefined };
    const after = parseCursor(cursor, query.sort ?? "newest");
    if (!after) {
      context.issues.push({
        code: "custom",
        path: ["cursor"],
        message: "This cursor isn't valid.",
        input: cursor,
      });
      return z.NEVER;
    }
    return { ...query, cursor: after };
  });

// "<order>:<value>_<id>": the id is the last 24 characters, the value what comes between the
// order's ":" and the "_" before it. Newest's value is the time in milliseconds and Quickest's the
// minutes, both whole numbers; A–Z's is the title, which may hold a "_" or ":" of its own.
function parseCursor(text: string, sort: RecipeSort): RecipeCursor | undefined {
  if (!text.startsWith(`${sort}:`)) return undefined;
  const rest = text.slice(sort.length + 1);
  if (!/^.{1,200}_[0-9a-f]{24}$/s.test(rest)) return undefined;
  const value = rest.slice(0, -25);
  const _id = new ObjectId(rest.slice(-24));
  if (sort === "az") return { value, _id };
  if (!/^\d{1,15}$/.test(value)) return undefined;
  return { value: sort === "newest" ? new Date(Number(value)) : Number(value), _id };
}

function toCursorText(recipe: ListedRecipe, sort: RecipeSort) {
  return `${sort}:${cursorValue(recipe, sort)}_${recipe._id.toHexString()}`;
}

function cursorValue(recipe: ListedRecipe, sort: RecipeSort) {
  if (sort === "newest") return String(recipe.createdAt.getTime());
  if (sort === "quickest") return String(recipe.totalMinutes);
  return recipe.title;
}

// An id that can't exist is simply not found (mongodb.md: validate ids before querying).
function parseId(id: string) {
  if (!ObjectId.isValid(id)) throw recipeNotFound();
  return new ObjectId(id);
}

function recipeNotFound() {
  return new HttpError(404, "recipe_not_found", "This recipe doesn't exist.");
}
