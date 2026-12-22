import { AvatarSchema, type AvatarId } from "@pinch/shared";
import { useId, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioPicture,
} from "../../components/ui/DropdownMenu.tsx";
import { pageIsRtl } from "../../i18n.ts";
import { avatarPicture } from "./Avatar.tsx";
import { keepOpen } from "./keepOpen.ts";

// The drawn avatars (design §14, D62), in the avatar's menu for an account with no Google picture:
// six to a row, 44 px each. The pictures load with the menu, not with the page.
export function AvatarPicker({
  chosen,
  onPick,
}: {
  chosen: AvatarId;
  onPick: (avatar: AvatarId) => void;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <>
      <DropdownMenuLabel className="flex gap-2 pb-1 text-sm text-text-muted">
        <span id={labelId}>{t("header.avatar")}</span>
        <span className="font-semibold text-foreground">{t(`header.avatarNames.${chosen}`)}</span>
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-labelledby={labelId}
        value={chosen}
        onValueChange={(value) => {
          const avatar = AvatarSchema.parse(value);
          if (avatar !== chosen) onPick(avatar);
        }}
        onKeyDown={moveSideways}
        className="grid grid-cols-[repeat(6,2.75rem)] justify-center"
      >
        {AvatarSchema.options.map((id) => (
          <DropdownMenuRadioPicture
            key={id}
            value={id}
            src={avatarPicture(id)}
            aria-label={t(`header.avatars.${id}`)}
            onSelect={keepOpen}
          />
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

// Radix's menu moves with ↑ and ↓ only, one choice at a time; in a grid, ← and → are tried first.
// They follow the page's direction: in Hebrew the next one is to the left.
function moveSideways(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const current = event.target as HTMLElement;
  const next = (event.key === "ArrowRight") !== pageIsRtl();
  const sibling = next ? current.nextElementSibling : current.previousElementSibling;
  if (sibling instanceof HTMLElement) sibling.focus();
}
