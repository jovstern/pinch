import type { RecipeFormValues } from "./recipeFormValues.ts";

// A recipe form's values kept across a Google sign-in (LogInToSave): that sign-in is a trip to
// Google and back, page loads, so the form would be lost on the way. Kept in this tab only
// (sessionStorage), with the page and the account it's for, and taken back once by that page's
// form, as changes the user still saves. Not after a while (a trip abandoned at Google, or that
// failed), nor for another account (Google can sign in as one). Unreadable or unwritable storage
// (a private window that blocks it) isn't an error: there's just nothing to take back, as before
// (lib/theme.ts).
const key = "pinch_unsaved_recipe";
const keptFor = 15 * 60 * 1000;

type Kept = { path: string; owner: string; at: number; values: RecipeFormValues };

export function keepUnsaved(path: string, owner: string, values: RecipeFormValues) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ path, owner, at: Date.now(), values }));
  } catch {
    // Not kept (above).
  }
}

// The values kept for this page and account, if any, and fresh. Read without being removed:
// React may call a state initializer twice; forgetUnsaved removes them once they're back.
export function unsavedFor(path: string, owner: string | undefined): RecipeFormValues | undefined {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (typeof kept !== "object" || kept === null || !("values" in kept)) return undefined;
    // This tab's own copy, written above.
    const { path: keptPath, owner: keptOwner, at, values } = kept as Kept;
    const fresh = Date.now() - at < keptFor;
    return keptPath === path && keptOwner === owner && fresh ? values : undefined;
  } catch {
    return undefined;
  }
}

export function forgetUnsaved() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Nothing kept to forget (above).
  }
}
