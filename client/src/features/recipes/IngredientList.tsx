import type { Ingredient } from "@pinch/shared";
import { contentLang } from "../../lib/contentLang.ts";
import { ingredientLine } from "./ingredientLine.ts";

// A recipe's ingredients, named by their heading (labelledBy): a recipe's page (scaled) and a
// post's preview in All recipes. dir="auto" on the list (a recipe's ingredients are in one
// language), and w-fit keeps it under its heading, at the page's start edge (design §16.5).
export function IngredientList({
  ingredients,
  labelledBy,
}: {
  ingredients: Ingredient[];
  labelledBy: string;
}) {
  return (
    <ul
      aria-labelledby={labelledBy}
      dir="auto"
      lang={contentLang(ingredients.map(ingredientLine).join(" "))}
      className="mt-3 grid w-fit gap-2"
    >
      {ingredients.map((ingredient, index) => (
        // Ingredients have no id; their order is their identity within the recipe.
        <li key={index}>
          {ingredientLine(ingredient)}
          {ingredient.note && <span className="text-muted-foreground">, {ingredient.note}</span>}
        </li>
      ))}
    </ul>
  );
}
