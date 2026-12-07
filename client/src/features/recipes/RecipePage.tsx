import { PlatformSchema, RecipeSchema, type Nutrition, type Recipe } from "@pinch/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { Badge } from "../../components/ui/Badge.tsx";
import { Breadcrumb } from "../../components/ui/Breadcrumb.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { RecipeFace } from "../../components/RecipeFace.tsx";
import { Thumbnail } from "../../components/Thumbnail.tsx";
import { contentLang } from "../../lib/contentLang.ts";
import { formatNumber } from "../../lib/formatNumber.ts";
import { isolate } from "../../lib/isolate.ts";
import { useHeadingFocus } from "../../lib/useHeadingFocus.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { sendJson } from "../../lib/api.ts";
import { editedSincePinched } from "./editedSincePinched.ts";
import { ingredientLine } from "./ingredientLine.ts";
import { keepRangesTogether } from "./ranges.ts";
import { LazyRecipeMenu } from "./LazyRecipeMenu.tsx";
import { RecipeLoadError } from "./RecipeLoadError.tsx";
import { RecipeSkeleton } from "./RecipeSkeleton.tsx";
import { RecipeSource } from "./RecipeSource.tsx";
import { scaleIngredients } from "./scaleQuantity.ts";
import { ServingsPicker } from "./ServingsPicker.tsx";
import { SimilarRecipes } from "./SimilarRecipes.tsx";
import { useScale } from "./useScale.ts";
import {
  filterParams,
  listedRecipe,
  noFilters,
  recipeQuery,
  refetchRecipeLists,
} from "./recipeQueries.ts";
import { TranslateOffer } from "./TranslateOffer.tsx";
import { tagLabel } from "./tagLabels.ts";

export function RecipePage() {
  const { t } = useTranslation();
  // The route is "recipes/:id", so the id is always there.
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...recipeQuery(id),
    // From My recipes' list while the recipe itself loads: placeholder, not cached as its own.
    placeholderData: () => listedRecipe(queryClient, id),
  });
  const { status, isLoadingError, data: recipe, error, isFetching } = query;
  const tryAgain = useTryAgain(query);
  const headingRef = useHeadingFocus();
  // Before the early returns (a hook); the recipe's servings once it's here.
  const scale = useScale(recipe?.servings);
  // The recipe in another language, or back (design D56): the answer is the recipe, shown at
  // once; the lists show its title in the language it's now in.
  // Keyed by the recipe: the page stays mounted from one recipe to another (a similar one), and a
  // translation still on its way must not land on the next.
  const translation = useMutation({
    mutationKey: ["recipes", "translate", id],
    mutationFn: (to: string) =>
      sendJson("POST", `/api/recipes/${id}/translate`, { to }, RecipeSchema),
    // A refetch begun before the answer (the window's focus) would put the old text back.
    onMutate: () => queryClient.cancelQueries({ queryKey: recipeQuery(id).queryKey }),
    onSuccess: (translated) => {
      queryClient.setQueryData(recipeQuery(translated.id).queryKey, translated);
      void refetchRecipeLists(queryClient);
    },
  });

  // Only a first load that failed: a failed refetch (on window focus, say) keeps the recipe on
  // screen, and what the user typed in the form.
  if (isLoadingError || tryAgain.asking) {
    return <RecipeLoadError error={error} retry={tryAgain.retry} retrying={isFetching} />;
  }
  if (status === "pending") return <RecipeSkeleton />;

  const recipeDetails = details(recipe);
  const ingredients = scaleIngredients(recipe.ingredients, scale.factor);
  return (
    <article>
      {/* The title in isolates, as a <title> can't hold <bdi> (design §16.3, §16.5). */}
      <title>{`${isolate(recipe.title)} · Pinch`}</title>
      {/* Printed (⋯, Print or save as PDF), the page is only the recipe: no way around the app,
          no buttons, no picker, no comments (design D49). */}
      <div className="print:hidden">
        <Breadcrumb
          links={[{ label: t("header.myRecipes"), to: "/recipes" }]}
          page={recipe.title}
        />
      </div>
      {/* The picture above the title on a phone, beside it from 1024 px (design §14); on paper
          always above it, as paper that wide (A4 across) would squeeze the title (D49). */}
      <div className="mt-2 lg:flex lg:items-start lg:gap-12 print:block">
        {recipe.thumbnail ? (
          <Thumbnail
            src={`/api/recipes/${recipe.id}/thumbnail`}
            size={recipe.thumbnail}
            shape="banner"
            // On paper: in the column, and a band, not most of the page.
            className="print:mx-0 print:max-h-64 print:w-full print:rounded-card"
          />
        ) : (
          // Its face instead (D25): a lower band than a picture's, as there's less to see; edge
          // to edge on a phone, as the banner (the same margins), beside the title from 1024 px.
          <RecipeFace
            emoji={recipe.emoji}
            fromVideo={PlatformSchema.safeParse(recipe.source.type).success}
            emojiClassName="text-[100px] sm:text-[80px]"
            className="-mx-4 aspect-5/2 text-7xl sm:mx-0 sm:rounded-card lg:aspect-4/3 lg:w-80 lg:shrink-0 print:hidden"
          />
        )}
        <div className="mt-4 min-w-0 lg:mt-0 print:mt-4">
          {/* w-fit: a title in the other language sits at the page's start edge, under the
              crumbs, and reads in its own direction inside (design §16.5). The same on the
              description, the ingredients and the steps. */}
          <h1
            ref={headingRef}
            tabIndex={-1}
            dir="auto"
            lang={contentLang(recipe.title)}
            className="w-fit max-w-full text-3xl font-bold tracking-tight text-balance"
          >
            {recipe.title}
          </h1>
          {/* One block, so the nutrition sits close under the source and details. */}
          <div className="mt-2 grid gap-1 text-sm text-muted-foreground">
            <p>
              <RecipeSource source={recipe.source} />
              {/* No longer as Pinch read it (design D50). */}
              {editedSincePinched(recipe) && ` · ${t("recipe.edited")}`}
              {recipeDetails && ` · ${recipeDetails}`}
            </p>
            <TranslateOffer
              language={recipe.language}
              translatedFrom={recipe.translatedFrom}
              translate={(to) => {
                translation.mutate(to);
              }}
              translating={translation.isPending}
              error={translation.error}
            />
            {recipe.nutritionPerServing && (
              // Kept together, so a phone wraps between the amounts, not inside "per serving".
              <p className="tabular-nums">
                {nutritionLine(recipe.nutritionPerServing)}{" "}
                <span className="whitespace-nowrap">{t("recipe.perServing")}</span>
              </p>
            )}
          </div>
          {recipe.description && (
            <p
              dir="auto"
              lang={contentLang(recipe.description)}
              className="mt-3 w-fit max-w-prose text-pretty"
            >
              {recipe.description}
            </p>
          )}
          {recipe.tags.length > 0 && (
            // No heading above it, so it's named here (screen readers, tests). Each tag opens My
            // recipes filtered by it; 32 px tall, with a 44 px touch area (the after:, and
            // min-w-11 for a short tag), which the rows' gap leaves room for.
            <ul aria-label={t("recipe.tags")} className="mt-3 flex flex-wrap gap-x-2 gap-y-3">
              {recipe.tags.map((tag) => (
                <li key={tag}>
                  <Badge
                    asChild
                    variant="secondary"
                    className="relative h-8 min-w-11 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:bg-border active:bg-border/70"
                  >
                    <Link to={`/recipes?${filterParams({ ...noFilters, tags: [tag] }).toString()}`}>
                      {/* Its own direction: the user's own tag may be in the other language. */}
                      <bdi lang={contentLang(tagLabel(tag))}>{tagLabel(tag)}</bdi>
                    </Link>
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          {/* Cook is the page's one main action (docs/ux/plan.md U2); the rest is under ⋯. */}
          <div className="mt-5 flex gap-2 print:hidden">
            <Button asChild className="flex-1 sm:w-48 sm:flex-none">
              <Link to={`/recipes/${recipe.id}/cook${scale.search}`}>{t("recipe.cook")}</Link>
            </Button>
            <LazyRecipeMenu recipe={recipe} />
          </div>
        </div>
      </div>

      {/* From 1024 px the ingredients sit in a panel beside the steps, so the whole recipe fits
          without scrolling back (design §14). */}
      <div className="mt-8 lg:mt-10 lg:grid lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
        <section className="lg:rounded-card lg:border lg:border-border lg:p-5">
          {/* Each list is named by its heading, for screen readers (and the tests). */}
          <h2 id="ingredients" className="text-xl font-semibold">
            {t("recipe.ingredients")}
          </h2>
          <ServingsPicker servings={recipe.servings} value={scale.chosen} onChange={scale.choose} />
          <ul
            aria-labelledby="ingredients"
            dir="auto"
            lang={contentLang(ingredients.map(ingredientLine).join(" "))}
            className="mt-3 grid w-fit gap-2"
          >
            {ingredients.map((ingredient, index) => (
              // Ingredients have no id; their order is their identity within the recipe.
              <li key={index}>
                {ingredientLine(ingredient)}
                {ingredient.note && (
                  <span className="text-muted-foreground">, {ingredient.note}</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8 lg:mt-0">
          <h2 id="steps" className="text-xl font-semibold">
            {t("recipe.steps")}
          </h2>
          {/* dir="auto" on the list (a recipe's steps are in one language): a Hebrew recipe's
              numbers sit on the right, with room for them (ps: padding on the side the text
              starts), and w-fit keeps the list under its heading, at the page's start edge. */}
          <ol
            aria-labelledby="steps"
            dir="auto"
            lang={contentLang(recipe.steps.join(" "))}
            className="mt-3 grid w-fit max-w-prose list-decimal gap-3 ps-6"
          >
            {recipe.steps.map((step, index) => (
              <li key={index} className="ps-1 text-pretty">
                {keepRangesTogether(step)}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <SimilarRecipes id={recipe.id} />

      {/* A placeholder (design §1). When built: its own collection, never an array in the
          recipe, as comments grow without limit. */}
      <div className="print:hidden">
        <h2 className="mt-8 text-xl font-semibold">{t("recipe.comments")}</h2>
        <p className="mt-3 text-muted-foreground">{t("recipe.commentsSoon")}</p>
      </div>
    </article>
  );
}

// "Serves 4 · Prep 10 min · Cook 25 min", leaving out what the recipe doesn't say.
function details(recipe: Recipe) {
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

// "≈ 520 kcal · 18 g protein · 92 g carbs · 8 g fat", per serving: Gemini's guess from
// the ingredients (design D14), so said to be one, and rounded: a decimal would look exact.
function nutritionLine({ calories, proteinG, carbsG, fatG }: Nutrition) {
  const round = (amount: number) => formatNumber(Math.round(amount));
  const amounts = [
    i18next.t("recipe.calories", { amount: round(calories) }),
    i18next.t("recipe.protein", { amount: round(proteinG) }),
    i18next.t("recipe.carbs", { amount: round(carbsG) }),
    i18next.t("recipe.fat", { amount: round(fatG) }),
  ];
  return amounts.join(" · ");
}
