import { useState } from "react";

type FailedQuery = {
  isPending: boolean;
  isPlaceholderData: boolean;
  errorUpdatedAt: number;
  refetch: () => Promise<unknown>;
};

// Try again after a first load failed. TanStack Query puts a query that has no data back to
// "pending" as it refetches (or shows its placeholder data), so by isLoadingError alone the
// error, and the Try again that has the focus, would give way to the skeleton and come back (the
// launch audit's a11y-4, states-3). `asking` keeps the error on screen while the retry the user
// pressed is under way: tied to that failure (its errorUpdatedAt), so a refetch nobody asked for
// (back on the page, a new search) shows the skeleton as before, and a new failure is
// isLoadingError again.
export function useTryAgain(query: FailedQuery) {
  const [pressedOn, setPressedOn] = useState<number>();
  return {
    asking: pressedOn === query.errorUpdatedAt && (query.isPending || query.isPlaceholderData),
    retry: () => {
      setPressedOn(query.errorUpdatedAt);
      void query.refetch();
    },
  };
}
