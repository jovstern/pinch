import type { Thumbnail as ThumbnailSize } from "@pinch/shared";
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
};

// A card's picture (My recipes and All recipes, design §14): 4:5, cropped, so the grid's rows line
// up whatever the post's shape. Without a picture its face (D25), so it doesn't look like a card
// still loading; if the picture fails, the plain tile stays. The emoji at most 64% of the card's
// width (cqw), so in a recipe's smaller similar cards (112 px) it stays clear of the badge. Put
// last in the card's markup with order-first, so the card is named by its title first.
export function CardPicture({ picture, emoji, fromVideo, label, eager }: CardPictureProps) {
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
    </div>
  );
}
