import type { ExploreItem } from "@pinch/shared";
import i18next from "i18next";
import { Link } from "react-router";
import { CardPicture } from "../../components/CardPicture.tsx";
import { contentLang } from "../../lib/contentLang.ts";
import { formatNumber } from "../../lib/formatNumber.ts";
import { focusHeading } from "../../lib/useHeadingFocus.ts";
import { platformNames } from "../../lib/platformNames.ts";
import { postPath } from "./exploreQueries.ts";

// A post on All recipes' shelf (design §14.1): as My recipes' card, with how many saved it. One
// link to its preview, named by its title first (the picture is last in the markup).
export function ExploreCard({ item, eager }: { item: ExploreItem; eager: boolean }) {
  return (
    <Link
      to={`/explore/${encodeURIComponent(item.key)}`}
      // The page that opens takes the focus on its title (useHeadingFocus), as the card is gone.
      state={focusHeading}
      className="group flex flex-col rounded-card focus-visible:outline-offset-4!"
    >
      {/* As RecipeCard: the meta line follows its title's side, its words in their own order. */}
      <div dir="auto">
        <h2
          lang={contentLang(item.title)}
          className="mt-2 line-clamp-2 font-display text-base font-semibold group-hover:underline"
        >
          {item.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          <bdi>{summary(item)}</bdi>
        </p>
      </div>
      <CardPicture
        picture={
          item.thumbnail && {
            src: `${postPath(item.key)}/thumbnail`,
            size: item.thumbnail,
          }
        }
        emoji={item.emoji}
        fromVideo
        label={platformNames[item.platform]}
        eager={eager}
        mine={item.myRecipeId && i18next.t("explore.inMine")}
      />
    </Link>
  );
}

// "10 min · 2 ingredients · Saved by 3", as My recipes' card, then how many saved it.
function summary(item: ExploreItem) {
  const minutes = (item.prepMinutes ?? 0) + (item.cookMinutes ?? 0);
  const parts: string[] = [i18next.t("recipes.ingredients", { count: item.ingredientCount })];
  if (minutes > 0) parts.unshift(i18next.t("recipes.minutes", { minutes: formatNumber(minutes) }));
  parts.push(i18next.t("explore.savedBy", { count: item.saves }));
  return parts.join(" · ");
}
