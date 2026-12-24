// The focus to the page's title, where nothing navigates and what had it is gone: after Try again
// (TryAgainButton), a toast's Undo, Try again or Retry (toasts.tsx), All recipes' Show all
// languages.
// A page that opens does it by itself (PageHeading).
export function focusPageHeading() {
  document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
}
