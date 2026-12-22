import { AvatarSchema, type AvatarId, type Me } from "@pinch/shared";
import { ChevronDown } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioPicture,
} from "../../components/ui/DropdownMenu.tsx";
import { pageIsRtl } from "../../i18n.ts";
import { cn } from "../../lib/cn.ts";
import { avatarPicture, googlePicture } from "./Avatar.tsx";
import { keepOpen } from "./keepOpen.ts";

// The avatars (design §14, D62), folded in the avatar's menu each time it opens: the user's Google
// picture, if they have one, then the drawn ones, six to a row, 44 px each. The pictures load when
// it unfolds. onPick's null is the Google picture.
export function AvatarPicker({
  me,
  onPick,
}: {
  me: Me;
  onPick: (avatar: AvatarId | null) => void;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  const [open, setOpen] = useState(false);
  const chosen = me.avatar ?? (me.picture ? "google" : "dumpling");
  return (
    <>
      <DropdownMenuItem
        id={labelId}
        aria-expanded={open}
        onSelect={(event) => {
          keepOpen(event);
          setOpen(!open);
        }}
        className="justify-between"
      >
        {t("header.avatar")}
        <ChevronDown
          aria-hidden="true"
          className={cn("text-muted-foreground", open && "rotate-180")}
        />
      </DropdownMenuItem>
      {open && (
        <DropdownMenuRadioGroup
          aria-labelledby={labelId}
          value={chosen}
          onValueChange={(value) => {
            if (value === chosen) return;
            onPick(value === "google" ? null : AvatarSchema.parse(value));
          }}
          onKeyDown={moveSideways}
          className="grid grid-cols-[repeat(6,2.75rem)] justify-center pt-1"
        >
          {me.picture && (
            <DropdownMenuRadioPicture
              value="google"
              src={googlePicture(me.picture)}
              aria-label={t("header.avatarGoogle")}
              onSelect={keepOpen}
            />
          )}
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
      )}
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
