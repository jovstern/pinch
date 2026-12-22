import type { Thumbnail as ThumbnailSize } from "@pinch/shared";
import { Check } from "lucide-react";
import { RecipeFace } from "./RecipeFace.tsx";
import { Thumbnail } from "./Thumbnail.tsx";
import { Badge } from "./ui/Badge.tsx";

type CardPictureProps = {
  // The picture and its size, when the recipe has one; without, its face.
  picture?: { src: string; size: ThumbnailSize };
  emoji: string | undefined;
  // Read by Pinch from a post: without a picture or an emoji, its pot has sparkles.
  fromVideo: boolean;
  // Where it came from, on every card (design D52).
  label: string;
  // It loads at once, not when it nears the screen: the first row's.
  eager: boolean;
  // All recipes: the user has a copy of it, said in these words to a screen reader.
  mine?: string;
};

// A card's picture (My recipes and All recipes, design §14): 4:5, cropped, so the grid's rows line
// up whatever the post's shape. Without a picture its face (D25), so it doesn't look like a card
// still loading; if the picture fails, the plain tile stays. The emoji at most 64% of the card's
// width (cqw), so in a recipe's smaller similar cards (112 px) it stays clear of the badge. Put
// last in the card's markup with order-first, so the card is named by its title first.
export function CardPicture({ picture, emoji, fromVideo, label, eager, mine }: CardPictureProps) {
  return (
    <div className="@container relative order-first aspect-4/5 overflow-hidden rounded-card bg-muted">
      {picture ? (
        <Thumbnail src={picture.src} size={picture.size} shape="cover" eager={eager} />
      ) : (
        <RecipeFace
          emoji={emoji}
          fromVideo={fromVideo}
          className="h-full text-5xl"
          emojiClassName="text-[min(100px,64cqw)] sm:text-[min(80px,64cqw)]"
        />
      )}
      <Badge
        variant="secondary"
        className="absolute end-2 top-2 bg-background/90 px-2 py-0.5 text-xs font-medium"
      >
        {label}
      </Badge>
      {/* At the other top corner, a ✓ in the brand's colour: a short mark, as the site's label
          takes most of a phone card's width (design §14.1). Ringed in the page's colour, so a
          dish of the same colour can't swallow it (WCAG 1.4.11). The comma parts it from the
          site's name when read. Its words also as its title, a tooltip for a mouse, as the app's
          other hints (the photos button, a queued link). */}
      {mine && (
        <Badge title={mine} className="absolute start-2 top-2 size-6 p-0 ring-2 ring-background">
          <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
          <span className="sr-only">, {mine}</span>
        </Badge>
      )}
    </div>
  );
}
