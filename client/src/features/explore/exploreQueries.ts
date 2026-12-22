import {
  ExploreListSchema,
  ExplorePostSchema,
  type ExploreItem,
  type ExploreSort,
} from "@pinch/shared";
import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import { getJson } from "../../lib/api.ts";

// All recipes' choices (design §14.1, D61), as the address keeps them: the order, and the page's
// language or all of them. Blank is the default: Popular, the page's language.
export type ExploreChoices = { sort: ExploreSort; allLanguages: boolean };

export function readChoices(params: URLSearchParams): ExploreChoices {
  return {
    sort: params.get("sort") === "newest" ? "newest" : "popular",
    allLanguages: params.get("lang") === "all",
  };
}

// Only what differs from the default, so /explore stays the plain address.
export function choiceParams({ sort, allLanguages }: ExploreChoices) {
  const params = new URLSearchParams();
  if (sort === "newest") params.set("sort", "newest");
  if (allLanguages) params.set("lang", "all");
  return params;
}

// The shelf, a page at a time, in the language asked: the page's ("en" or "he") or "all".
export function exploreListQuery(sort: ExploreSort, lang: string) {
  return infiniteQueryOptions({
    queryKey: ["explore", "list", { sort, lang }],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ sort, lang });
      if (pageParam) params.set("cursor", pageParam);
      return getJson(`/api/explore?${params.toString()}`, ExploreListSchema);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    // Another order or language keeps the cards on screen, dimmed, while it loads.
    placeholderData: keepPreviousData,
  });
}

// Each post once: a save between two pages can move a post across the cut, so a later page may
// bring one again (§14.1). The first place it was seen wins.
export function uniquePosts(pages: { items: ExploreItem[] }[]) {
  const seen = new Set<string>();
  const posts: ExploreItem[] = [];
  for (const item of pages.flatMap((page) => page.items)) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    posts.push(item);
  }
  return posts;
}

// A post's preview (X4): its newest answer, read only. A 404 when nobody has it any more.
export function explorePostQuery(key: string) {
  return queryOptions({
    queryKey: ["explore", "post", key],
    queryFn: () => getJson(postPath(key), ExplorePostSchema),
  });
}

// A post's page and picture: its key in one segment of the address ("instagram%3AC9x").
export function postPath(key: string) {
  return `/api/explore/${encodeURIComponent(key)}`;
}
