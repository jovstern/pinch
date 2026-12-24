import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Toggle } from "../../components/ui/Toggle.tsx";
import { tagLabel } from "./tagLabels.ts";

// The quick filters under the search (design §14). Fixed for now: the household's most-used
// tags need the API to count them (M8 F1).
const commonTags = [
  "fit:quick",
  "meal:dinner",
  "diet:vegetarian",
  "meal:breakfast",
  "flavor:sweet",
];

type TagChipsProps = {
  selected: string[];
  onChange: (tags: string[]) => void;
};

// A row of toggles for the common tags, on the same tags as the Filters (the address's). It
// scrolls sideways on a phone rather than wrap: one row, so the grid starts high. It runs to the
// screen's edges: its negative margins undo the page's gutter (Layout's px-4 sm:px-6; change
// both together), so a cut-off chip shows there is more, and no scrollbar is needed. py-1: a
// scrolling row clips what overflows it, so it makes room for the chips' focus ring and 44 px touch
// areas.
export function TagChips({ selected, onChange }: TagChipsProps) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("recipes.commonTags")}
      // A chip tabbed to comes whole into view, clear of the screen's edge (scroll-px-4): the
      // browser leaves one that is partly in view where it is. Not one pressed: it would move from
      // under the finger, and the tap would be lost.
      onFocus={(event) => {
        if (!event.target.matches(":focus-visible")) return;
        event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
      }}
      className="-mx-4 mt-2.5 flex scroll-px-4 [scrollbar-width:none] gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6"
    >
      {commonTags.map((tag) => (
        <Toggle
          key={tag}
          pressed={selected.includes(tag)}
          onPressedChange={(on) => {
            onChange(on ? [...selected, tag] : selected.filter((other) => other !== tag));
          }}
        >
          {selected.includes(tag) && <Check aria-hidden="true" className="size-4" />}
          {tagLabel(tag)}
        </Toggle>
      ))}
    </div>
  );
}
