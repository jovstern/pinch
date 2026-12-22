import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { useHeadingFocus } from "../../lib/useHeadingFocus.ts";
import { ImportList } from "./ImportList.tsx";
import { importListQuery } from "./importQueries.ts";
import { LazyImportForm } from "./LazyImportForm.tsx";
import { Steam } from "./Steam.tsx";

// The Add recipe tab, at / (design §14, D24): paste a link or a post's text, or upload photos of a
// recipe from the box's picture button, and the queue of what's being turned into recipes.
export function ImportPage() {
  const { t } = useTranslation();
  // The paste box, where focus goes after an import is retried or dismissed.
  const pasteBoxRef = useRef<HTMLInputElement>(null);
  const headingRef = useHeadingFocus();
  // The queue's height decides where the centred block sits, so the block shows once the queue
  // is known (or failed to load, even while Try again asks again: useTryAgain): drawn before, it
  // would jump as the cards arrive (CLS).
  const query = useQuery(importListQuery);
  const known = !query.isPending || query.errorUpdateCount > 0;
  return (
    <>
      {/* The page is named by its tab (design §16.3: "· Pinch" is kept). */}
      <title>{`${t("header.addRecipe")} · Pinch`}</title>
      {/* The selected tab names the page on screen; the heading names it for screen readers. */}
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        {t("header.addRecipe")}
      </h1>
      {/* Outside the block below, which is invisible until the queue is known. */}
      <Steam />
      {/* In the middle of the height the header leaves (main is a column here: Layout). As the
          queue grows the block grows, and once it no longer fits my-auto is 0: the field is at
          the top and the page scrolls. Not justify-center, which would push the top out of
          reach. */}
      <div className={cn("my-auto", !known && "invisible")}>
        <LazyImportForm inputRef={pasteBoxRef} />
        {/* Photos are the box's picture button (PhotosDialog); Write a recipe is the header's.
            The (i) for where to find a post's link (<LazyPasteHelp />) would sit under the box,
            at its right: hidden for now, the user's call on 2026-11-14. */}
        <ImportList focusPasteBox={() => pasteBoxRef.current?.focus()} />
      </div>
    </>
  );
}
