import type { ExploreItem } from "@pinch/shared";
import i18next from "i18next";
import { CardPicture } from "../../components/CardPicture.tsx";
import { contentLang } from "../../lib/contentLang.ts";
import { formatNumber } from "../../lib/formatNumber.ts";
import { platformNames } from "../../lib/platformNames.ts";

// A post on All recipes' shelf (design §14.1): as My recipes' card, with how many saved it. Not a
// link yet: its preview comes with X4.
export function ExploreCard({ item, eager }: { item: ExploreItem; eager: boolean }) {
  return (
    <article className="flex flex-col">
      {/* As RecipeCard: the meta line follows its title's side, its words in their own order. */}
      <div dir="auto">
        <h2
          lang={contentLang(item.title)}
          className="mt-2 line-clamp-2 font-display text-base font-semibold"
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
            src: `/api/explore/${encodeURIComponent(item.key)}/thumbnail`,
            size: item.thumbnail,
          }
        }
        emoji={item.emoji}
        fromVideo
        label={platformNames[item.platform]}
        eager={eager}
      />
    </article>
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
