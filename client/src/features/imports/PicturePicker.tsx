import type { Thumbnail as ThumbnailSize } from "@pinch/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";

type Props = {
  // The import's id, whose pictures these are.
  id: string;
  cover?: ThumbnailSize;
  pictures: ThumbnailSize[];
  // The other picture chosen, by its place; undefined for the cover (or none, without one).
  chosen?: number;
  choose: (picture: number | undefined) => void;
};

// A draft's other pictures, to choose instead of the post's cover (design D58): quiet, small,
// under the picture, never in the way; the cover stays the recipe's unless one is pressed. Toggle
// buttons (aria-pressed) in a named group: each says which it is, and whether it's the one. A
// draft without a cover starts with none, and pressing the chosen one again takes it back off.
export function PicturePicker({ id, cover, pictures, chosen, choose }: Props) {
  const { t } = useTranslation();
  const labelId = useId();
  if (pictures.length === 0) return null;
  const options = [
    ...(cover
      ? [{ src: `/api/imports/${id}/thumbnail`, label: t("editor.coverPicture"), value: undefined }]
      : []),
    ...pictures.map((_, n) => ({
      src: `/api/imports/${id}/pictures/${String(n)}`,
      label: t("editor.otherPicture", { n: n + 1 }),
      value: n,
    })),
  ];
  return (
    <div className="grid gap-1.5 print:hidden">
      <p id={labelId} className="text-xs text-muted-foreground">
        {t("editor.otherPictures")}
      </p>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
        {options.map(({ src, label, value }) => {
          const pressed = chosen === value;
          return (
            <button
              key={src}
              type="button"
              aria-label={label}
              aria-pressed={pressed}
              onClick={() => {
                choose(pressed && !cover ? undefined : value);
              }}
              className={cn(
                "size-11 overflow-hidden rounded-control",
                pressed
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                  : "opacity-75 hover:opacity-100",
              )}
            >
              <img src={src} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
