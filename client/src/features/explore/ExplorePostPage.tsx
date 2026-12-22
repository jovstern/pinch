import { DuplicateLinkSchema, ImportSchema, urlOfKey } from "@pinch/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { EmptyState } from "../../components/EmptyState.tsx";
import { RecipeFace } from "../../components/RecipeFace.tsx";
import { Thumbnail } from "../../components/Thumbnail.tsx";
import { Breadcrumb } from "../../components/ui/Breadcrumb.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { ApiError, sendJson } from "../../lib/api.ts";
import { contentLang } from "../../lib/contentLang.ts";
import { isolate } from "../../lib/isolate.ts";
import { toastPinchingOrHeld } from "../../lib/toasts.tsx";
import { useHeadingFocus } from "../../lib/useHeadingFocus.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { cancelImport, importListQuery, limitNote } from "../imports/importQueries.ts";
import { useShowExisting } from "../imports/useShowExisting.ts";
import { IngredientList } from "../recipes/IngredientList.tsx";
import { recipeDetails } from "../recipes/recipeDetails.ts";
import { RecipeLoadError } from "../recipes/RecipeLoadError.tsx";
import { RecipeSkeleton } from "../recipes/RecipeSkeleton.tsx";
import { RecipeSource } from "../recipes/RecipeSource.tsx";
import { StepList } from "../recipes/StepList.tsx";
import { explorePostQuery, postPath } from "./exploreQueries.ts";

// A post's preview, at /explore/:key (design §14.1, D61): what Pinch read from it, read only, as a
// recipe's page shows it, with a link to the post. Pinch it sends the post's link as the Add
// recipe box does, so the user reviews and saves a draft of their own: a shared answer makes it
// ready at once (L2), and one they have already is pointed to (L1).
export function ExplorePostPage() {
  const { t } = useTranslation();
  // The route is "explore/:key", so the key is always there (decoded by the router).
  const { key = "" } = useParams();
  const query = useQuery(explorePostQuery(key));
  const { status, isLoadingError, data: post, error, isFetching } = query;
  const tryAgain = useTryAgain(query);
  const headingRef = useHeadingFocus();
  const queryClient = useQueryClient();
  const showExisting = useShowExisting();
  const url = urlOfKey(key);
  const pinch = useMutation({
    mutationFn: () => sendJson("POST", "/api/imports", { type: "link", url }, ImportSchema),
    onSuccess: (job) => {
      void queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
      toastPinchingOrHeld(job, () => cancelImport(queryClient, job.id));
    },
    onError: (failure) => {
      const duplicate = duplicateOf(failure);
      if (duplicate) showExisting(duplicate.existing);
    },
  });

  // Not "Page not found": the post was on the shelf, and the way back is to the shelf.
  if (error instanceof ApiError && error.status === 404) return <PostGone />;
  if (isLoadingError || tryAgain.asking) {
    return <RecipeLoadError error={error} retry={tryAgain.retry} retrying={isFetching} />;
  }
  if (status === "pending") return <RecipeSkeleton />;

  const details = [recipeDetails(post), t("explore.savedBy", { count: post.saves })].join(" · ");
  // Under the button, as under Add recipe's box (design §14): past the day's cap a quiet note,
  // not an error; any other failure an alert. Not a link already had: a toast points to it.
  const limit = limitNote(pinch.error);
  const failed = pinch.error && !limit && !duplicateOf(pinch.error);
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
            <Button
              type="button"
              className="w-full sm:w-48"
              onClick={() => {
                // Not disabled while sending: a disabled button loses focus.
                if (!pinch.isPending) pinch.mutate();
              }}
              aria-disabled={pinch.isPending}
              aria-busy={pinch.isPending}
            >
              {/* In English in Hebrew too, as on Add recipe (design §16.8). */}
              {pinch.isPending ? t("imports.sending") : <span lang="en">Pinch it</span>}
            </Button>
            {failed && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {t("imports.couldntSend")}
              </p>
            )}
            {/* Always on the page, empty until then: a live region must be there before its
                text, or screen readers may miss it (as ImportForm's). */}
            <p role="status" className="text-sm text-text-muted not-empty:mt-2">
              {limit}
            </p>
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

// A post nobody has saved any more, or never did (a link typed or kept from before): said as
// such, with the way back to All recipes, in place of the app's Page not found.
function PostGone() {
  const { t } = useTranslation();
  return (
    <>
      <title>{`${t("explore.gone")} · Pinch`}</title>
      <EmptyState
        icon={SearchX}
        as="h1"
        title={t("explore.gone")}
        subtitle={t("explore.goneLine")}
        action={
          <Button asChild>
            <Link to="/explore">{t("explore.backToAll")}</Link>
          </Button>
        }
      />
    </>
  );
}
