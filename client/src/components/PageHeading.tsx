import { useEffect, useRef, type ComponentProps } from "react";

// The first title drawn since the browser loaded the app. Its page leaves the focus alone, as any
// site's first page does; every title drawn after it takes the focus. (Kept between a file's unit
// tests: from the second one on, the first page takes it too.)
let firstDrawn: HTMLHeadingElement | null = null;

// Every page's h1. A page opened from inside the app takes the focus on it, so the keyboard and a
// screen reader carry on from the new page's top, not from a link that is gone (WCAG 2.4.3, design
// §14). As it's drawn, so a page whose title waits for its data (a recipe) does it then, and a
// filter, which draws no new title, never pulls the focus. Without scrolling: Back keeps the
// browser's own scroll. tabIndex -1: code can focus it, Tab doesn't.
export function PageHeading(props: ComponentProps<"h1">) {
  const heading = useRef<HTMLHeadingElement>(null);
  // An effect: focus is the browser's, outside React. The element is compared, not a flag, as
  // StrictMode runs this twice.
  useEffect(() => {
    firstDrawn ??= heading.current;
    if (heading.current !== firstDrawn) heading.current?.focus({ preventScroll: true });
  }, []);
  return <h1 ref={heading} tabIndex={-1} {...props} />;
}
