import {
  ImportSchema,
  RecipeSchema,
  type Import,
  type Recipe,
  type RecipeInput,
} from "@pinch/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { Breadcrumb } from "../../components/ui/Breadcrumb.tsx";
import { InSentence } from "../../components/InSentence.tsx";
import { Thumbnail } from "../../components/Thumbnail.tsx";
import { ApiError, deleteResource, sendJson } from "../../lib/api.ts";
import { isolate } from "../../lib/isolate.ts";
import { dismissToast, toastCouldntSave, toastDiscarded, toastSaved } from "../../lib/toasts.tsx";
import { focusHeading } from "../../lib/useHeadingFocus.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { LazyRecipeForm, usePreloadRecipeForm } from "../recipes/LazyRecipeForm.tsx";
import { toFormValues } from "../recipes/recipeFormValues.ts";
import { RecipeLoadError } from "../recipes/RecipeLoadError.tsx";
import { RecipeFormSkeleton } from "../recipes/RecipeFormSkeleton.tsx";
import { recipeQuery, refetchRecipeLists } from "../recipes/recipeQueries.ts";
import { TranslateOffer } from "../recipes/TranslateOffer.tsx";
import { PicturePicker } from "./PicturePicker.tsx";
import { DraftBanner } from "./DraftBanner.tsx";
import { importListQuery, importQuery, restoreImport } from "./importQueries.ts";

// The draft the worker made, in the recipe form: nothing is saved until the user has checked it
// and pressed Save (design D1). Save approves it (§4.4), Discard deletes it. Keyed by the draft:
// another one opened from here (its ready toast) is a new page, not this one's form, picture
// chosen and translation carried over to it.
export function ReviewImportPage() {
  // The route is "imports/:id", so the id is always there.
  const { id = "" } = useParams();
  return <ReviewImport key={id} id={id} />;
}

function ReviewImport({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useQuery(importQuery(id));
  const { status, isLoadingError, data: job, error, isFetching } = query;
  const tryAgain = useTryAgain(query);
  usePreloadRecipeForm();
  // An effect: the toasts live outside React. The draft's "ready to review" toast (its id is the
  // import's) has done its job once the draft is open, and from 768 px it would sit over Save.
  useEffect(() => {
    dismissToast(id);
  }, [id]);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // The other picture chosen instead of the cover (D58), by its place; Save sends it.
  const [picture, setPicture] = useState<number>();
  const approval = useMutation({
    mutationFn: (input: RecipeInput) =>
      sendJson("POST", `/api/imports/${id}/approve`, { ...input, picture }, RecipeSchema),
    onSuccess: (recipe) => {
      // As for a new recipe (NewRecipePage); and the import is gone from the list. Only the
      // list: this import would now answer 404 (as DeleteRecipeDialog).
      queryClient.setQueryData(recipeQuery(recipe.id).queryKey, recipe);
      void refetchRecipeLists(queryClient);
      void queryClient.invalidateQueries({
        queryKey: importListQuery.queryKey,
        refetchType: "all",
      });
      // replace: Back from the recipe goes to the list, not to a draft that no longer exists.
      void navigate(`/recipes/${recipe.id}`, { replace: true, state: focusHeading });
      toastSaved(recipe.title);
    },
  });
  // The draft in another language, or back (D56): the answer is the import, which the page then
  // shows, the form filled again from its draft.
  const translation = useMutation({
    mutationFn: (to: string) =>
      sendJson("POST", `/api/imports/${id}/translate`, { to }, ImportSchema),
    // A refetch begun before the answer (the window's focus) would put the old draft back.
    onMutate: () => queryClient.cancelQueries({ queryKey: importQuery(id).queryKey }),
    onSuccess: (translated) => {
      queryClient.setQueryData(importQuery(id).queryKey, translated);
    },
  });
  // The form asks first, and never while saving (LeaveDialog); a failure toasts with Try again
  // (design §14).
  const discard = useMutation({
    mutationFn: () => deleteResource(`/api/imports/${id}`),
    onSuccess: async () => {
      // As deleting a recipe: the list is fresh before it shows, so the draft never flashes there.
      await queryClient.invalidateQueries({
        queryKey: importListQuery.queryKey,
        refetchType: "all",
      });
      void navigate("/", { replace: true, state: focusHeading });
      // Undo puts it back in the queue, on /, where the user now is (D27).
      toastDiscarded(job?.draft?.title, () => restoreImport(queryClient, id));
    },
    onError: () => {
      toastCouldntSave(() => {
        discard.mutate();
      });
    },
  });

  // An address typed or kept from before, of an import gone (404, now or on Save), not done yet, or failed: no
  // draft yet, and the way back is Add recipe, where the queue is (design §14).
  const noDraft = (
    <>
      <title>{`${t("editor.noDraft")} · Pinch`}</title>
      {/* tabIndex -1: it takes the focus after a toast's Undo (toasts.tsx). */}
      <h1 tabIndex={-1} className="mt-8 text-3xl font-bold tracking-tight text-balance">
        {t("editor.noDraft")}
      </h1>
      <p className="mt-3 text-pretty text-text-muted">{t("editor.noDraftWhy")}</p>
      <Link to="/" className="mt-3 inline-block font-semibold text-accent-strong underline">
        {t("editor.backToAdd")}
      </Link>
    </>
  );

  // Gone while it was open (undone, or discarded in another tab): Save can never work, so the
  // page says so, rather than the form's Try again (launch audit flows-1).
  if (approval.error instanceof ApiError && approval.error.status === 404) return noDraft;
  if (isLoadingError || tryAgain.asking) {
    if (error instanceof ApiError && error.status === 404) return noDraft;
    return <RecipeLoadError error={error} retry={tryAgain.retry} retrying={isFetching} />;
  }
  if (status === "pending") {
    return <RecipeFormSkeleton label={t("recipe.loading")} breadcrumbs intro />;
  }
  // A draft is there exactly when the import is ready, and checking it tells TypeScript it's there.
  if (job.draft === undefined) return noDraft;
  // Kept here: the intro below is a function, where TypeScript no longer knows it's there.
  const { draft } = job;

  return (
    <>
      {/* The title in isolates, as a <title> can't hold <bdi> (design §16.3, §16.5). */}
      <title>{`${t("editor.reviewTitle", { title: isolate(job.draft.title) })} · Pinch`}</title>
      <Breadcrumb
        links={[{ label: t("header.addRecipe"), to: "/" }]}
        page={
          <InSentence
            sentence={(title) => t("editor.reviewCrumb", { title })}
            text={job.draft.title}
          />
        }
      />
      {/* The breadcrumbs name the page, so its heading is for screen readers. tabIndex -1: it
          takes the focus after Try again (TryAgainButton). */}
      <h1 tabIndex={-1} className="sr-only">
        <InSentence
          sentence={(title) => t("editor.reviewTitle", { title })}
          text={job.draft.title}
        />
      </h1>
      <LazyRecipeForm
        // A form takes its values once: a translation, or the original back, is a new one.
        key={job.draft.language}
        intro={(changed) => (
          <DraftBanner input={job.input}>
            <TranslateOffer
              language={draft.language}
              translatedFrom={job.translatedFrom}
              translate={(to) => {
                translation.mutate(to);
              }}
              translating={translation.isPending}
              error={translation.error}
              changed={changed}
              // The form, and this offer in it, are new after a translation: the focus goes
              // back to the offer, now its way back, which says what happened.
              focusOnMount={translation.isSuccess}
            />
          </DraftBanner>
        )}
        defaultValues={toFormValues(job.draft)}
        uncertain={job.draft.uncertain}
        source={sourceOf(job.input)}
        // None at all (pasted text): no picture's place.
        picture={
          job.thumbnail !== undefined || (job.pictures?.length ?? 0) > 0 ? (
            <ReviewPicture job={job} chosen={picture} choose={setPicture} />
          ) : undefined
        }
        submitLabel={t("editor.saveToMyRecipes")}
        leave={{
          kind: "discard",
          discard: () => {
            discard.mutate();
          },
          discarding: discard.isPending,
        }}
        save={approval.mutateAsync}
      />
    </>
  );
}

// The draft's picture: the cover, or the other one chosen, and under it the others (D58).
function ReviewPicture({
  job,
  chosen,
  choose,
}: {
  job: Import;
  chosen?: number;
  choose: (picture: number | undefined) => void;
}) {
  const pictures = job.pictures ?? [];
  const shown = chosen === undefined ? undefined : pictures[chosen];
  return (
    <div className="grid gap-3">
      {shown ? (
        <Thumbnail
          src={`/api/imports/${job.id}/pictures/${String(chosen)}`}
          size={shown}
          shape="full"
        />
      ) : (
        job.thumbnail && (
          <Thumbnail src={`/api/imports/${job.id}/thumbnail`} size={job.thumbnail} shape="full" />
        )
      )}
      <PicturePicker
        id={job.id}
        cover={job.thumbnail}
        pictures={pictures}
        chosen={chosen}
        choose={choose}
      />
    </div>
  );
}

// The recipe's source once it's saved: approve sets it from the import the same way (the API).
function sourceOf(input: Import["input"]): Recipe["source"] {
  if (input.type === "link") return { type: input.platform, url: input.url };
  if (input.type === "text") return { type: "text" };
  return { type: "image" };
}
