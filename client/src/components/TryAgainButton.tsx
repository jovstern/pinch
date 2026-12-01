import { useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/Button.tsx";

type TryAgainButtonProps = {
  retry: () => void;
  // Asking again: the button says so (the error stays meanwhile: useTryAgain).
  retrying: boolean;
  // Where focus goes once the retry has worked: what loaded. The page's h1 unless said.
  focusLoaded?: () => void;
};

// Try again, where a load failed (design §14). Not disabled while it asks, so focus stays on it
// (as SessionError). When the retry works, the error goes with this button in it, and the focus
// would fall to <body> (the launch audit's a11y-4): it goes to what loaded instead.
export function TryAgainButton({
  retry,
  retrying,
  focusLoaded = focusPageHeading,
}: TryAgainButtonProps) {
  const { t } = useTranslation();
  const pressed = useRef(false);
  const onGone = useEffectEvent(() => {
    // Only if the focus fell: the user may have moved it on meanwhile.
    if (pressed.current && document.activeElement === document.body) focusLoaded();
  });
  // On unmount, after the commit, so what loaded is on the page.
  useEffect(
    () => () => {
      onGone();
    },
    [],
  );
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={() => {
        if (retrying) return;
        pressed.current = true;
        retry();
      }}
      aria-disabled={retrying}
      aria-busy={retrying}
    >
      {retrying ? t("auth.trying") : t("auth.tryAgain")}
    </Button>
  );
}

// Every page's h1 takes focus with tabIndex -1 (useHeadingFocus).
function focusPageHeading() {
  document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
}
