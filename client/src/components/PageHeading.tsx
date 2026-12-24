import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useLocation } from "react-router";

// The history entry the browser itself loaded the app on. Its page leaves the focus alone, as any
// site's first page does.
let loadedOn: string | undefined;

// Every page's h1. A page opened from inside the app takes the focus on it, so the keyboard and a
// screen reader carry on from the new page's top, not from a link that is gone (WCAG 2.4.3, design
// §14). As it's drawn, so a page whose title waits for its data (a recipe) does it then. Without
// scrolling: Back keeps the browser's own scroll. tabIndex -1: code can focus it, Tab doesn't.
export function PageHeading(props: ComponentProps<"h1">) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();
  // The entry the page opened on: a filter changes the address (and the key) without leaving the
  // page, and mustn't pull the focus.
  const [openedOn] = useState(key);
  // An effect: focus is the browser's, outside React.
  useEffect(() => {
    loadedOn ??= openedOn;
    if (openedOn !== loadedOn) heading.current?.focus({ preventScroll: true });
  }, [openedOn]);
  return <h1 ref={heading} tabIndex={-1} {...props} />;
}
