import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

// After Save, Save changes, Delete or Discard, or a card opened from a grid, the page that opens
// takes the focus on its h1 (tabIndex -1), so the keyboard and a screen reader carry on from the
// top of the new page rather than from the body (ui-craft: focus is never lost). The navigation
// asks for it in its state.
export const focusHeading = { focusHeading: true };

// The page's h1 takes the returned ref. An effect: focus is the browser's, outside React. It runs
// on arriving at that history entry (its key), not on every render, so it never pulls the focus
// back; and the state stays with the entry, so Back, Forward or a reload onto it focus the heading
// again, without scrolling (the browser keeps its own scroll there). A page whose heading waits
// for its data (a recipe, a post's preview, opened from a card) says when it's drawn (drawn):
// the heading is focused then, once for the entry, so a refetch never pulls the focus back.
export function useHeadingFocus(drawn = true) {
  const heading = useRef<HTMLHeadingElement>(null);
  const location = useLocation();
  const { key } = location;
  // Typed any by the router: anything may have been pushed with the address.
  const state: unknown = location.state;
  const asked = typeof state === "object" && state !== null && "focusHeading" in state;
  // The entry whose heading took the focus.
  const focused = useRef<string | null>(null);
  useEffect(() => {
    if (!asked || !drawn || focused.current === key || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    focused.current = key;
  }, [key, asked, drawn]);
  return heading;
}

// The same, where nothing navigates: what loaded after Try again (TryAgainButton), or the page
// under a toast closed by its Undo, Try again or Retry (toasts.tsx). Every page's h1 has tabIndex
// -1 for it.
export function focusPageHeading() {
  document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
}
