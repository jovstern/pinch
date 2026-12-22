import type { ExploreSort } from "@pinch/shared";
import { PageTitle } from "../../components/PageTitle.tsx";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CloudOff, Globe, Languages } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { EmptyState } from "../../components/EmptyState.tsx";
import { TryAgainButton } from "../../components/TryAgainButton.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { Skeleton } from "../../components/ui/Skeleton.tsx";
import { pageLanguage } from "../../i18n.ts";
import { cn } from "../../lib/cn.ts";
import { useHeadingFocus } from "../../lib/useHeadingFocus.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { ChoiceGroup } from "../recipes/ChoiceGroup.tsx";
import { ExploreCard } from "./ExploreCard.tsx";
import {
  choiceParams,
  exploreListQuery,
  readChoices,
  uniquePosts,
  type ExploreChoices,
} from "./exploreQueries.ts";

// The All recipes tab, at /explore (design §14.1, D61): the recipes people saved from posts,
// Popular or Newest, in the page's language or all of them.
export function ExplorePage() {
  const { t } = useTranslation();
  // In the address, as My recipes' filters: a reload, Back or a shared link keeps them.
  const [searchParams, setSearchParams] = useSearchParams();
  const choices = readChoices(searchParams);
  const query = useInfiniteQuery(
    exploreListQuery(choices.sort, choices.allLanguages ? "all" : pageLanguage()),
  );
  const { status, data, isLoadingError, isFetching, isPlaceholderData } = query;
  const { hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  const tryAgain = useTryAgain(query);
  const failed = isLoadingError || tryAgain.asking;
  const headingRef = useHeadingFocus();
  const posts = data && uniquePosts(data.pages);
  const empty = !isPlaceholderData && posts?.length === 0;
  const listRef = useRef<HTMLUListElement>(null);
  // The first post of the page Show more asked for, to focus once it's drawn.
  const firstNewRef = useRef<number | null>(null);

  // As My recipes (design §14): focus goes to the first new card, so the keyboard carries on from
  // there. In an effect, as fetchNextPage resolves before React draws the page (one link a card).
  useEffect(() => {
    if (firstNewRef.current === null) return;
    listRef.current?.querySelectorAll("a")[firstNewRef.current]?.focus();
    firstNewRef.current = null;
  }, [data]);

  function showMore() {
    // Not disabled while loading: a disabled button loses focus, and the keyboard with it.
    if (isFetchingNextPage) return;
    firstNewRef.current = posts?.length ?? 0;
    void fetchNextPage().then((result) => {
      // Nothing new to focus; focus stays on the button, next to the alert.
      if (result.isError) firstNewRef.current = null;
    });
  }
  // The first load, or another choice loading after an empty answer (nothing to dim).
  const loading = (status === "pending" && !failed) || (isPlaceholderData && posts?.length === 0);

  function change(next: ExploreChoices) {
    // A Show more still on its way belongs to the list being left.
    firstNewRef.current = null;
    // replace: a choice changes the address in place; Back leaves the page.
    setSearchParams(choiceParams(next), { replace: true });
  }

  return (
    <>
      <title>{`${t("header.allRecipes")} · Pinch`}</title>
      <PageTitle
        headingRef={headingRef}
        title={t("header.allRecipes")}
        subtitle={t("explore.intro")}
      />

      {/* Where My recipes has its search: the order then the language, chips from 768 px; on a
          phone two small button groups, side by side when they fit. */}
      <div className="flex flex-wrap gap-x-6 gap-y-3 max-md:gap-x-2">
        <ChoiceGroup<ExploreSort>
          legend={t("explore.order")}
          hideLegend
          look="group"
          type="radio"
          choices={[
            { value: "popular", label: t("explore.popular") },
            { value: "newest", label: t("explore.newest") },
          ]}
          selected={[choices.sort]}
          onChange={(sort) => {
            change({ ...choices, sort });
          }}
        />
        <ChoiceGroup<"page" | "all">
          legend={t("explore.language")}
          hideLegend
          look="group"
          type="radio"
          choices={[
            { value: "page", label: t("explore.pageLanguage") },
            { value: "all", label: t("explore.allLanguages") },
          ]}
          selected={[choices.allLanguages ? "all" : "page"]}
          onChange={(value) => {
            change({ ...choices, allLanguages: value === "all" });
          }}
        />
      </div>

      {loading && (
        <>
          <p className="sr-only">{t("explore.loading")}</p>
          {/* Placeholders in the cards' shape, so nothing jumps when they arrive. */}
          <ul aria-hidden="true" className={gridClasses}>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>
                <Skeleton className="aspect-4/5 rounded-card" />
                <Skeleton className="mt-2 h-5 w-3/4" />
                <Skeleton className="mt-1 h-4 w-1/2" />
              </li>
            ))}
          </ul>
        </>
      )}

      {failed && (
        <EmptyState
          icon={CloudOff}
          as="h2"
          title={t("explore.couldntLoad")}
          subtitle={t("auth.checkAndTryAgain")}
          role="alert"
          action={<TryAgainButton retry={tryAgain.retry} retrying={isFetching} />}
        />
      )}

      {/* None in the page's language: the others may have some. */}
      {empty && !choices.allLanguages && (
        <EmptyState
          icon={Languages}
          as="h2"
          title={t("explore.noneInLanguage")}
          subtitle={t("explore.noneInLanguageLine")}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                change({ ...choices, allLanguages: true });
                // The button goes with its message: focus to the page's heading, so the
                // keyboard carries on from the top of the page rather than the document's.
                headingRef.current?.focus();
              }}
            >
              {t("explore.showAllLanguages")}
            </Button>
          }
        />
      )}

      {/* None at all: the way to be the first. */}
      {empty && choices.allLanguages && (
        <EmptyState
          icon={Globe}
          as="h2"
          title={t("explore.nothingYet")}
          subtitle={t("explore.nothingYetLine")}
          action={
            <Button asChild>
              <Link to="/">{t("recipes.pinchRecipe")}</Link>
            </Button>
          }
        />
      )}

      {posts !== undefined && posts.length > 0 && (
        <ul
          ref={listRef}
          aria-busy={isPlaceholderData}
          className={cn(gridClasses, isPlaceholderData && "opacity-60")}
        >
          {posts.map((item, index) => (
            <li key={item.key}>
              {/* The first row on a phone: its pictures don't wait to be found near the screen. */}
              <ExploreCard item={item} eager={index < 2} />
            </li>
          ))}
        </ul>
      )}

      {isFetchNextPageError && (
        <p role="alert" className="mt-6 text-danger">
          {t("recipes.couldntLoadMore")}
        </p>
      )}
      {hasNextPage && !isPlaceholderData && (
        <Button
          type="button"
          variant="secondary"
          onClick={showMore}
          aria-disabled={isFetchingNextPage}
          aria-busy={isFetchingNextPage}
          className="mt-6 self-start"
        >
          {isFetchingNextPage ? t("recipes.loadingMore") : t("recipes.showMore")}
        </Button>
      )}
    </>
  );
}

// As My recipes' grid, at its width (Layout) without its Filters panel: 2 columns on a phone, 3 at
// 768, 4 at 1024 and 5 from 1280 (design §14).
const gridClasses =
  "mt-6 grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
