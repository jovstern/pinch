import { AvatarSchema, type AvatarId } from "@pinch/shared";
import { useId, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioPicture,
} from "../../components/ui/DropdownMenu.tsx";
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
      <DropdownMenuLabel id={labelId} className="pb-1 text-sm text-text-muted">
        {t("header.avatar")}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-labelledby={labelId}
        value={chosen}
        onValueChange={(value) => {
          onPick(AvatarSchema.parse(value));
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
  const rtl = getComputedStyle(current).direction === "rtl";
  const next = (event.key === "ArrowRight") !== rtl;
  const sibling = next ? current.nextElementSibling : current.previousElementSibling;
  if (sibling instanceof HTMLElement) sibling.focus();
}
