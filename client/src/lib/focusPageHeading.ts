// The focus to the page's title, where nothing navigates: what loaded after Try again
// (TryAgainButton), or the page under a toast closed by its Undo, Try again or Retry (toasts.tsx).
// A page that opens does it by itself (PageHeading).
export function focusPageHeading() {
  document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
}
