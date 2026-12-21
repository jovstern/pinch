import type { Recipe } from "@pinch/shared";
import i18next from "i18next";
import { formatNumber } from "../../lib/formatNumber.ts";

// "Serves 4 · Prep 10 min · Cook 25 min", leaving out what the recipe doesn't say: a recipe's
// page, and a post's preview in All recipes.
export function recipeDetails(recipe: Pick<Recipe, "servings" | "prepMinutes" | "cookMinutes">) {
  const parts: string[] = [];
  if (recipe.servings) parts.push(i18next.t("recipe.serves", { count: recipe.servings }));
  if (recipe.prepMinutes) {
    parts.push(i18next.t("recipe.prep", { minutes: formatNumber(recipe.prepMinutes) }));
  }
  if (recipe.cookMinutes) {
    parts.push(i18next.t("recipe.cookTime", { minutes: formatNumber(recipe.cookMinutes) }));
  }
  return parts.join(" · ");
}
