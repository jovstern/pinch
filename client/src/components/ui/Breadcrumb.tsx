import { ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { contentLang } from "../../lib/contentLang.ts";
import { focusHeading } from "../../lib/useHeadingFocus.ts";

type BreadcrumbProps = {
  // The pages above this one, from the top: "My recipes", then (in the editor) the recipe.
  links: { label: string; to: string }[];
  // This page: plain text, not a link; a translated sentence around a title (Review: …) is an
  // InSentence, the title in its own <bdi> (design §16.5).
  page: ReactNode;
};

// shadcn/ui's Breadcrumb markup (D26), on Pinch's tokens, as one component: every inner page
// says where it belongs (D24). The links are React Router's. Where Pinch departs from shadcn: one
// prop per part instead of six parts to compose, as the pages only ever pass links and a page;
// each link 44 px tall for touch; one row, where only the recipe's title is cut with an
// ellipsis, never the first crumb (the way back), and at 28 characters on every width, so a long
// title never pushes "Cook" or "Edit" to the far side of a wide screen.
export function Breadcrumb({ links, page }: BreadcrumbProps) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("ui.breadcrumb")}>
      <ol className="-mx-1 flex items-center gap-1 text-sm text-muted-foreground">
        {links.map((link, index) => (
          <Fragment key={link.to}>
            <li className={index === 0 ? "shrink-0" : "max-w-[28ch] min-w-0"}>
              <Link
                to={link.to}
                // The page it leads to takes the focus on its title, as the crumb is gone.
                state={focusHeading}
                dir="auto"
                lang={contentLang(link.label)}
                className="block truncate px-1 leading-11 underline-offset-4 hover:text-foreground hover:underline"
              >
                {link.label}
              </Link>
            </li>
            <li role="presentation" aria-hidden="true" className="shrink-0">
              {/* Points the reading way, so it mirrors in Hebrew (design §16.4). */}
              <ChevronRight className="size-3.5 rtl:-scale-x-100" />
            </li>
          </Fragment>
        ))}
        {/* The title is the page itself (My recipes › title) or the link before it (My recipes ›
            title › Cook): only the title gives way, so "Cook" or "Edit" stays whole. */}
        <li className={links.length > 1 ? "shrink-0" : "max-w-[28ch] min-w-0"}>
          {/* A sentence around a title (Review: …): only the title gives way, cut at its own end,
              as a <bdi> takes its own direction. A plain string is cut as before. */}
          <span
            aria-current="page"
            dir="auto"
            lang={typeof page === "string" ? contentLang(page) : undefined}
            className="block truncate px-1 font-medium text-foreground [&_bdi]:min-w-0 [&_bdi]:truncate [&>span]:flex [&>span]:whitespace-pre"
          >
            {page}
          </span>
        </li>
      </ol>
    </nav>
  );
}
