import { CircleCheck, TriangleAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";
import { pageIsRtl } from "../../i18n.ts";
import { useDarkTheme } from "../../lib/theme.ts";
import { useMediaQuery } from "../../lib/useMediaQuery.ts";

// lg: Tailwind's 1024 px, where the toasts move from the top to the bottom corner on the end side:
// the right, or the left in Hebrew (design §14, §16.4). Below it that corner is Write a recipe's,
// which floats there (Header).
const wide = "(min-width: 64rem)";
// At the top, under the header (69 px at its tallest, from 768 px), so a toast never covers it.
const belowHeader = { top: "4.5rem" };
// The app's one focus ring (globals.css), which Sonner's own outline: none hides.
const focusRing =
  "focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-ring!";

// shadcn's Sonner (its toast), on Pinch's tokens. Mounted once, in the Layout.
// Placed by width in JS, not CSS: Sonner takes one position, and its own phone rule (under
// 600 px) keeps it, so a bottom-right Toaster would sit at the bottom below 1024 px, over the
// floating button and, on a phone, the thumb. The media query is read as it changes: a turned phone follows.
// alwaysTop keeps them at the top on every width (the page says why: Layout).
// The toasts are in English in both languages (design §16.8, D46): in Hebrew they keep the
// page's corner, but each reads left to right, its button and ✕ on the right, and says it's
// English (lang), so a screen reader reads it right. display: contents, so the wrapper takes no
// room.
export function Toaster({ alwaysTop }: { alwaysTop: boolean }) {
  const atBottom = useMediaQuery(wide) && !alwaysTop;
  const rtl = pageIsRtl();
  const dark = useDarkTheme();
  return (
    // Not on paper: a toast is fixed, so print would repeat it on every page (design D49).
    <div lang="en" className="contents print:hidden">
      <Sonner
        dir="ltr"
        // Sonner's phone rule (600 px and under) gives its list the screen's width and its
        // toasts that less the gutters, which a page right to left sets off by a gutter: a
        // fixed box too wide for its left and right keeps the side its page reads from.
        // Fitted between the gutters instead, the list sits where it should in both directions.
        className="max-[601px]:w-auto!"
        position={atBottom ? (rtl ? "bottom-left" : "bottom-right") : "top-center"}
        // Both: Sonner's phone rule (mobileOffset) stops at 600 px, the top's at 1024.
        offset={atBottom ? undefined : belowHeader}
        mobileOffset={belowHeader}
        // Sonner's own dark colours (the close button's hover) follow the page's theme, the one
        // chosen in the avatar's menu or the system's (lib/theme.ts), as Pinch's do.
        theme={dark ? "dark" : "light"}
        icons={{
          success: <CircleCheck className="size-4 text-primary" />,
          error: <TriangleAlert className="size-4 text-destructive" />,
        }}
        // Sonner's own colours read these; the tokens follow the theme (globals.css).
        style={
          {
            "--normal-bg": "var(--color-popover)",
            "--normal-text": "var(--color-popover-foreground)",
            "--normal-border": "var(--color-border)",
            "--border-radius": "var(--radius-card)",
          } as CSSProperties
        }
        toastOptions={{
          // Important (!): Sonner's own rules are more specific than a utility. The action is a
          // link-like button, as in the wireframe, 44 px tall for a thumb (ui-craft); the close
          // button stays a small mark but takes 44 px of touch (the after: around it), inside the
          // top corner on the end side rather than astride the start one, with room kept for it
          // (pe-8). Logical (end, start, pe), as every class (design §16.4). The action is in the
          // toast's own colour, underlined: green on a finished one, dark on the others. The
          // accent read as an error on the green toast.
          // On a phone a description keeps to one line, so a toast covers less of the page (the
          // card says the rest).
          classNames: {
            toast: `shadow-sheet! text-sm! has-[[data-close-button]]:pe-8! max-[601px]:w-full! ${focusRing}`,
            title: "font-semibold!",
            description: "text-muted-foreground! max-md:line-clamp-1!",
            actionButton: `h-11! bg-transparent! px-3! text-sm! font-semibold! text-inherit! underline! underline-offset-4 ${focusRing}`,
            closeButton: `start-auto! end-1.5! top-1.5! transform-none! after:absolute after:-inset-3.5 after:content-[''] ${focusRing}`,
          },
        }}
      />
    </div>
  );
}
