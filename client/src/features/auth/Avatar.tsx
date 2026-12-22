import type { AvatarId, Me } from "@pinch/shared";
import { useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/Button.tsx";

// A drawn avatar's file, in public/ as the logo's: a full square, made round where it's shown.
export function avatarPicture(id: AvatarId) {
  return `/avatars/${id}.svg`;
}

// Google's address ends with its size, "=s96-c" (96 px, cropped square) or "=s96": 132, cropped, is
// the 44 px circle on a 3× screen. An address without it is used as it is.
export function googlePicture(address: string) {
  return address.replace(/=s\d+(-c)?$/, "=s132-c");
}

// The header's avatar (design §14, D24): the drawn one the user picked (D62), else their Google
// picture (§8.3), else the dumpling, in a 44 px circle (36 px on a phone, where the tabs share its row; the after: keeps
// its touch area 44). A button that opens their menu; the props are the menu's (Radix's trigger,
// or LazyUserMenu's).
export function Avatar({ me, ...props }: { me: Me } & ComponentProps<"button">) {
  const { t } = useTranslation();
  // A picture that doesn't load gives way to the next one, and the last to the first letter of the
  // name: never a broken-image icon, as Thumbnail.
  const [failed, setFailed] = useState<string[]>([]);
  const pictures = [
    ...(me.picture && !me.avatar ? [googlePicture(me.picture)] : []),
    avatarPicture(me.avatar ?? "dumpling"),
  ];
  const picture = pictures.find((address) => !failed.includes(address));
  return (
    <Button
      type="button"
      variant="secondary"
      aria-label={t("header.account")}
      aria-haspopup="menu"
      className="group relative size-9 min-h-0 shrink-0 rounded-full px-0 text-base after:absolute after:-inset-1 md:size-11 md:text-lg md:after:hidden"
      {...props}
    >
      {picture ? (
        <img
          src={picture}
          // The button has the name; the picture adds nothing to it.
          alt=""
          // Google's image host can refuse a request that names the page it's on (a 403).
          referrerPolicy="no-referrer"
          // Its box is the circle's before it loads, so nothing moves.
          width={44}
          height={44}
          onError={() => {
            setFailed([...failed, picture]);
          }}
          // The button's hover and press, which its background can't show under the picture.
          className="size-full rounded-full object-cover group-hover:opacity-90 group-active:opacity-80"
        />
      ) : (
        <span aria-hidden="true">{me.name.charAt(0).toUpperCase()}</span>
      )}
    </Button>
  );
}
