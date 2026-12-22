import { DuplicateLinkSchema, RecipeSchema, urlOfKey } from "@pinch/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { NotFoundPage } from "../../components/NotFoundPage.tsx";
import { RecipeFace } from "../../components/RecipeFace.tsx";
import { Thumbnail } from "../../components/Thumbnail.tsx";
import { Breadcrumb } from "../../components/ui/Breadcrumb.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { ApiError, sendJson } from "../../lib/api.ts";
import { contentLang } from "../../lib/contentLang.ts";
import { isolate } from "../../lib/isolate.ts";
import { toastSaved } from "../../lib/toasts.tsx";
import { focusHeading, useHeadingFocus } from "../../lib/useHeadingFocus.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { useShowExisting } from "../imports/useShowExisting.ts";
import { IngredientList } from "../recipes/IngredientList.tsx";
import { recipeDetails } from "../recipes/recipeDetails.ts";
import { RecipeLoadError } from "../recipes/RecipeLoadError.tsx";
import { recipeQuery, refetchRecipeLists } from "../recipes/recipeQueries.ts";
import { RecipeSkeleton } from "../recipes/RecipeSkeleton.tsx";
import { RecipeSource } from "../recipes/RecipeSource.tsx";
import { StepList } from "../recipes/StepList.tsx";
import { explorePostQuery, postPath } from "./exploreQueries.ts";

// A post's preview, at /explore/:key (design §14.1, D61): what Pinch read from it, read only, as a
// recipe's page shows it, with a link to the post. Save to My recipes makes it the user's recipe
// at once, with no review: they can edit their copy later (the user's call, 2026-12-22; until
// then Pinch it sent the link to be reviewed). One they have already is opened instead, and one
// still in their queue pointed to (L1).
export function ExplorePostPage() {
  const { t } = useTranslation();
  // The route is "explore/:key", so the key is always there (decoded by the router).
  const { key = "" } = useParams();
  const query = useQuery(explorePostQuery(key));
  const { status, isLoadingError, data: post, error, isFetching } = query;
  const tryAgain = useTryAgain(query);
  const headingRef = useHeadingFocus(post !== undefined);
  const queryClient = useQueryClient();
  const showExisting = useShowExisting();
  const url = urlOfKey(key);
  // The button goes once the copy is made: focus to the link that takes its place, once drawn.
  const openRef = useRef<HTMLAnchorElement>(null);
  const focusOpen = useRef(false);
  const save = useMutation({
    mutationFn: () => sendJson("POST", `${postPath(key)}/save`, undefined, RecipeSchema),
    onSuccess: (recipe) => {
      queryClient.setQueryData(recipeQuery(recipe.id).queryKey, recipe);
      focusOpen.current = true;
      // The page and the shelf say it's the user's now, and count them among its savers.
      queryClient.setQueryData(
        explorePostQuery(key).queryKey,
        (old) => old && { ...old, myRecipeId: recipe.id, saves: old.saves + 1 },
      );
      void queryClient.invalidateQueries({ queryKey: ["explore"] });
      void refetchRecipeLists(queryClient);
      toastSaved(recipe.title);
    },
    onError: (failure) => {
      const duplicate = duplicateOf(failure);
      if (!duplicate) return;
      showExisting(duplicate.existing);
      // A copy made in another tab: the page opens it from now on, in Save's place.
      if (duplicate.existing.kind === "recipe") {
        void queryClient.invalidateQueries({ queryKey: explorePostQuery(key).queryKey });
      }
    },
  });
  const myRecipeId = post?.myRecipeId;
  useEffect(() => {
    if (!focusOpen.current || !myRecipeId) return;
    openRef.current?.focus();
    focusOpen.current = false;
  }, [myRecipeId]);

  if (isLoadingError || tryAgain.asking) {
    // A post nobody has saved any more, or never did (a key typed or kept from before): said
    // as such, and the way back is to the shelf it was on. Only on loading: a preview open when
    // its last saver deletes it still reads fine.
    if (error instanceof ApiError && error.status === 404) {
      return (
        <NotFoundPage
          title={t("explore.gone")}
          line={t("explore.goneLine")}
          back={{ to: "/explore", label: t("explore.backToAll") }}
        />
      );
    }
    return <RecipeLoadError error={error} retry={tryAgain.retry} retrying={isFetching} />;
  }
  if (status === "pending") return <RecipeSkeleton />;

  const details = [recipeDetails(post), t("explore.savedBy", { count: post.saves })].join(" · ");
  // Under the button, an alert; not for a post already had: a toast points to it.
  const failed = save.error && !duplicateOf(save.error);
  return (
    <article>
      <title>{`${isolate(post.title)} · Pinch`}</title>
      <Breadcrumb links={[{ label: t("header.allRecipes"), to: "/explore" }]} page={post.title} />
      {/* As a recipe's page: the picture above the title on a phone, beside it from 1024 px. */}
      <div className="mt-2 lg:flex lg:items-start lg:gap-12">
        {post.thumbnail ? (
          <Thumbnail src={`${postPath(key)}/thumbnail`} size={post.thumbnail} shape="banner" />
        ) : (
          <RecipeFace
            emoji={post.emoji}
            fromVideo
            emojiClassName="text-[100px] sm:text-[80px]"
            className="-mx-4 aspect-5/2 text-7xl sm:mx-0 sm:rounded-card lg:aspect-4/3 lg:w-80 lg:shrink-0"
          />
        )}
        <div className="mt-4 min-w-0 lg:mt-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            dir="auto"
            lang={contentLang(post.title)}
            className="w-fit max-w-full text-3xl font-bold tracking-tight text-balance"
          >
            {post.title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {/* The post, credited and a click away (design §14.1). */}
            <RecipeSource source={{ type: post.platform, url }} /> · {details}
          </p>
          {post.description && (
            <p
              dir="auto"
              lang={contentLang(post.description)}
              className="mt-3 w-fit max-w-prose text-pretty"
            >
              {post.description}
            </p>
          )}
          <div className="mt-5">
            {myRecipeId ? (
              <Button asChild variant="secondary" className="w-full sm:w-auto">
                <Link ref={openRef} to={`/recipes/${myRecipeId}`} state={focusHeading}>
                  <Check aria-hidden="true" className="size-4" />
                  {t("explore.openMine")}
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => {
                  // Not disabled while saving: a disabled button loses focus.
                  if (!save.isPending) save.mutate();
                }}
                aria-disabled={save.isPending}
                aria-busy={save.isPending}
              >
                {save.isPending ? t("editor.saving") : t("editor.saveToMyRecipes")}
              </Button>
            )}
            {failed && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {t("editor.couldntSave")}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* As a recipe's page: from 1024 px the ingredients in a panel beside the steps. */}
      <div className="mt-8 lg:mt-10 lg:grid lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
        <section className="lg:rounded-card lg:border lg:border-border lg:p-5">
          <h2 id="ingredients" className="text-xl font-semibold">
            {t("recipe.ingredients")}
          </h2>
          <IngredientList ingredients={post.ingredients} labelledBy="ingredients" />
        </section>
        <section className="mt-8 lg:mt-0">
          <h2 id="steps" className="text-xl font-semibold">
            {t("recipe.steps")}
          </h2>
          <StepList steps={post.steps} labelledBy="steps" />
        </section>
      </div>
    </article>
  );
}

// The 409 of a link the user already has (design §4.6): what they have, to point to.
function duplicateOf(error: Error) {
  if (!(error instanceof ApiError && error.status === 409)) return undefined;
  return DuplicateLinkSchema.safeParse(error.body).data;
}
