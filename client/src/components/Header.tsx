import { useQuery } from "@tanstack/react-query";
import { NotebookText, PenLine, UserRoundGroup, WandSparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { LazyUserMenu } from "../features/auth/LazyUserMenu.tsx";
import { meQuery } from "../features/auth/authQueries.ts";
import { importListQuery } from "../features/imports/importQueries.ts";
import { recipeCountQuery } from "../features/recipes/recipeQueries.ts";
import { cn } from "../lib/cn.ts";
import { Logo } from "./Logo.tsx";
import { Badge } from "./ui/Badge.tsx";
import { Button } from "./ui/Button.tsx";

// The tab that owns each page (design §14, D24): an inner page keeps its tab selected. A page
// of no tab (not found) selects none.
function tabOf(pathname: string) {
  if (pathname === "/" || pathname === "/recipes/new" || pathname.startsWith("/imports/")) {
    return "new";
  }
  if (pathname === "/recipes" || pathname.startsWith("/recipes/")) return "recipes";
  if (pathname === "/explore" || pathname.startsWith("/explore/")) return "all";
  return null;
}

// On a phone each tab is only its icon (the name stays for screen readers), in a circle of its
// own, as an app's top bar: the circles grey, the selected one tinted with the brand's colour and
// its icon in it. 40 px, and the after: keeps the touch area 44.
// From 768 px shadcn's TabsTrigger look, the icon and the name, without its shadow (one shadow in
// Pinch, for what floats: plan §6): the selected one is the page's colour on the row's fill, and
// in dark a step lighter than the row (border), as a near-black page there would look pressed
// into it. group: the count's frame follows the selected fill.
const tabClass = cn(
  "group relative inline-flex items-center justify-center font-medium whitespace-nowrap",
  "size-10 rounded-full bg-muted text-foreground after:absolute after:-inset-0.5 aria-[current=page]:bg-primary/15 aria-[current=page]:text-primary",
  "md:size-auto md:min-h-11 md:flex-1 md:gap-2 md:rounded-control md:bg-transparent md:px-3 md:text-muted-foreground md:after:hidden",
  "md:aria-[current=page]:bg-background md:aria-[current=page]:text-foreground dark:md:aria-[current=page]:bg-border",
);

// The tab's icon, first on screen but after the name in the DOM (order-first), so a screen reader
// says the name before the count that sits on the icon: "Add recipe 2 ready to review".
const iconClass = "relative order-first shrink-0";

// A count on the icon's top corner (the end one: top right, top left in Hebrew), small, as an
// app's count, framed in what's behind it (the page on a phone, where it crosses the circle's
// edge; the row's fill or the selected tab's from 768 px) so it stands off the icon.
const countClass =
  "absolute -end-2 -top-1.5 h-3.5 min-w-3.5 px-0.5 py-0 text-[0.5625rem] leading-none font-semibold tabular-nums ring-2 ring-background md:ring-muted md:group-aria-[current=page]:ring-background dark:md:group-aria-[current=page]:ring-border";

// The app's frame, on every page (design §14, D24): the logo, the three tabs, Write a recipe and
// the avatar, and the imports read for the tab's count. One row: the logo at the start, the
// tabs, the rest at the end; on a phone the tabs are icons, at the end beside the avatar, from
// 768 px they are in the header's true centre (the user's call, 2026-11-14). Write a recipe floats bottom right below 1024 px
// (on Add recipe and My recipes), and is by the avatar from there. Hebrew is its mirror (§16.4).
export function Header({ onTabPage }: { onTabPage: boolean }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const tab = tabOf(pathname);
  // The same query as the queue on Add recipe, so the count moves as it polls (§4.2).
  const { data } = useQuery(importListQuery);
  const ready = data?.items.filter((job) => job.status === "ready").length ?? 0;
  // Not awaited by anything: the tab shows its count once it's there, a second in (useAfterStart).
  const countWanted = useAfterStart();
  const recipeCount = useQuery({ ...recipeCountQuery, enabled: countWanted }).data?.count;
  const me = useQuery(meQuery).data;

  return (
    // A grid of named areas, so each width places the same three parts, kept in the tab order:
    // the logo, the tabs, then Write a recipe and the avatar. On a phone an empty column after
    // the logo pushes the tabs to the end, by the avatar. From 768 px its two outer columns share
    // what's left equally, so the middle one is the header's true centre, where the tabs go. The
    // grid follows dir, so Hebrew needs no classes of its own.
    <header
      className={cn(
        "grid items-center gap-x-3 px-3 pt-3 md:border-b md:border-border md:px-6 md:py-3",
        // Not on paper, on any page: a printed page is only its content (design D49).
        "print:hidden",
        // On a phone: the logo, a gap, then the tabs and the avatar together at the end.
        "grid-cols-[auto_1fr_auto_auto] [grid-template-areas:'logo_._nav_end']",
        // From 768 px the tabs in the centre.
        "md:grid-cols-[1fr_auto_1fr] md:gap-x-4 md:[grid-template-areas:'logo_nav_end']",
      )}
    >
      {/* The logo (D24), the "Pinch" wordmark, as files in public/: inlined, its paths would
          cost the bundle (docs/metrics). In the dark accent in the dark theme (Logo). Asked
          for at low priority, so it waits behind what the page's content needs (LCP). The focus
          ring is the logo's (! over the global ring, which is outside Tailwind's layers). */}
      <Link
        to="/"
        aria-label={t("header.home")}
        className="group flex min-h-11 items-center justify-self-start [grid-area:logo] focus-visible:outline-none!"
      >
        <Logo
          fetchPriority="low"
          className="h-7 rounded-sm group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring md:h-8"
        />
      </Link>
      {/* Links in a nav, not Radix Tabs: each tab is its own page with its own address, and
          Radix Tabs is for panels that switch within one page. It only borrows their look. */}
      <nav
        aria-label={t("header.nav")}
        className="flex gap-2 [grid-area:nav] md:gap-0 md:justify-self-center md:rounded-control md:bg-muted md:p-1"
      >
        <Link to="/" aria-current={tab === "new" ? "page" : undefined} className={tabClass}>
          <span className="max-md:sr-only">{t("header.addRecipe")}</span>{" "}
          {/* A bare "2" says nothing to a screen reader: the hidden words say what it counts
              ("Add recipe 2 ready to review"). Not an aria-label: axe reads the visible text as
              "Add recipe2", which no label contains (label-content-name-mismatch). The spaces
              part the words when read; flex drops them on screen. */}
          <span className={iconClass}>
            <WandSparkles aria-hidden="true" className="size-5" />
            {ready > 0 && (
              <>
                {" "}
                <Badge className={countClass}>{ready}</Badge>
              </>
            )}
          </span>
          {ready > 0 && (
            <>
              {" "}
              <span className="sr-only">{t("header.readyToReview")}</span>
            </>
          )}
        </Link>
        <Link
          to="/recipes"
          aria-current={tab === "recipes" ? "page" : undefined}
          className={tabClass}
        >
          <span className="max-md:sr-only">{t("header.myRecipes")}</span>{" "}
          {/* How many there are, said as the ready count is, with hidden words: "My recipes 12
              recipes". */}
          <span className={iconClass}>
            <NotebookText aria-hidden="true" className="size-5" />
            {recipeCount !== undefined && recipeCount > 0 && (
              <>
                {" "}
                <Badge className={countClass}>{recipeCount}</Badge>
              </>
            )}
          </span>
          {recipeCount !== undefined && recipeCount > 0 && (
            <>
              {" "}
              <span className="sr-only">{t("header.recipeCount", { count: recipeCount })}</span>
            </>
          )}
        </Link>
        {/* The recipes people saved from posts across Pinch (§14.1). Last: the tabs
            go from the user's own work outward. */}
        <Link to="/explore" aria-current={tab === "all" ? "page" : undefined} className={tabClass}>
          <span className="max-md:sr-only">{t("header.allRecipes")}</span>
          <span className={iconClass}>
            <UserRoundGroup aria-hidden="true" className="size-5" />
          </span>
        </Link>
      </nav>

      <div className="flex items-center gap-4 justify-self-end [grid-area:end]">
        {/* One link, placed by width: floating below 1024 px (in thumb reach, on Add recipe and
            My recipes only; in the header it would push the tabs to a second row), in the header
            from 1024 px on every page. Floating, it comes after the tabs in the tab order though
            it shows at the bottom: fine for the header's one action. z-10: over My recipes'
            cards, which are positioned (the site's label on the picture). data-write-fab: a
            control tabbed to near the bottom scrolls clear of it (globals.css, WCAG 2.4.11). */}
        <Button
          asChild
          data-write-fab={onTabPage ? "" : undefined}
          variant="outline"
          className={cn(
            "lg:static lg:inline-flex lg:rounded-control lg:shadow-none",
            onTabPage ? "fixed end-4 bottom-5 z-10 rounded-full shadow-sheet" : "hidden",
          )}
        >
          <Link to="/recipes/new" aria-current={pathname === "/recipes/new" ? "page" : undefined}>
            <PenLine aria-hidden="true" className="size-4" />
            {t("header.writeRecipe")}
          </Link>
        </Button>

        {/* The avatar opens the user's menu: their name, and Log out (design §14). SessionGate
            only shows the page once me is known, so it's here; the check is for TypeScript. */}
        {me && <LazyUserMenu me={me} />}
      </div>
    </header>
  );
}

// The count isn't urgent: asked for a second after the app starts, it keeps out of the way of
// the page's own first requests, on every page (cook and the editor too). Asked with them, it
// cost My recipes 0.2 s of LCP (docs/metrics/m08.md). A timer: something outside React.
const countDelay = 1000;
function useAfterStart() {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setStarted(true);
    }, countDelay);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return started;
}
