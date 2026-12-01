import type { RecipeFormValues } from "./recipeFormValues.ts";

// A recipe form's values kept across a Google sign-in (LogInToSave): that sign-in is a trip to
// Google and back, page loads, so the form would be lost on the way. Kept in this tab only
// (sessionStorage), with the page it's for, and taken back once, by that page's form. Unreadable
// or unwritable storage (a private window that blocks it) isn't an error: there's just nothing to
// take back, as before (lib/theme.ts).
const key = "pinch_unsaved_recipe";

export function keepUnsaved(path: string, values: RecipeFormValues) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ path, values }));
  } catch {
    // Not kept (above).
  }
}

// The values kept for this page, if any. Read without being removed: React may call a state
// initializer twice; forgetUnsaved removes them once they're used.
export function unsavedFor(path: string): RecipeFormValues | undefined {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (typeof kept !== "object" || kept === null || !("path" in kept) || !("values" in kept)) {
      return undefined;
    }
    // This tab's own copy of a form's values, written above.
    return kept.path === path ? (kept.values as RecipeFormValues) : undefined;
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
