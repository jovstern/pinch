import { RecipeDraftSchema, type DuplicateLink } from "@pinch/shared";
import type { Collection, ObjectId } from "mongodb";
import { findImportOfLink, type ImportDocument } from "../db/imports.ts";
import { findRecipeOfLink, type RecipeDocument } from "../db/recipes.ts";
import { HttpError } from "../errors.ts";

// What the user already has from this post (§4.6): a recipe first, as that's where it ends up;
// else an import of it still in the queue, or ready to review. Not one they deleted, nor a failed
// import: pinching again is asking for it again. Asked by Pinch it on Add recipe and by Save on
// a post's preview (§14.1).
export async function pinchedBefore(
  recipes: Collection<RecipeDocument>,
  imports: Collection<ImportDocument>,
  ownerId: ObjectId,
  key: string,
): Promise<DuplicateLink["existing"] | undefined> {
  const [recipe] = await findRecipeOfLink(recipes, ownerId, key).toArray();
  if (recipe) {
    return { kind: "recipe", id: recipe._id.toHexString(), title: recipe.title };
  }
  const [job] = await findImportOfLink(imports, ownerId, key).toArray();
  // Never a failed one (the query); said again so the type knows.
  if (!job || job.status === "failed") return undefined;
  // Read as the API reads any draft (its marks checked), so the count is the queue's.
  const draft = RecipeDraftSchema.optional().parse(job.draft);
  return {
    kind: "import",
    id: job._id.toHexString(),
    status: job.status,
    title: draft?.title,
    lookAt: draft?.uncertain?.length,
  };
}

// 409: the user has this link already (§4.6). Not an error to them: the client shows a toast
// pointing to what they have.
export function linkPinchedBefore(existing: DuplicateLink["existing"]) {
  return new HttpError(409, "link_pinched_before", "You've pinched this link before.", {
    existing,
  });
}
