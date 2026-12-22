import { useEffect, useRef } from "react";
import { loadOptionalChunk } from "../../lib/optionalChunk.ts";
import { useDarkTheme } from "../../lib/theme.ts";
import { useAfterStart } from "../../lib/useAfterStart.ts";

// White steam rising behind Add recipe (docs/ux/plan.md §6, Motion). The background is painted with
// the page, so it never flashes; the steam is fetched a second later, so it takes nothing from
// the LCP. If it can't be, the page is just plain.
export function Steam() {
  const hostRef = useRef<HTMLDivElement>(null);
  const dark = useDarkTheme();
  const started = useAfterStart();
  useEffect(() => {
    if (!started) return;
    let unmounted = false;
    let stop: (() => void) | undefined;
    void loadOptionalChunk(() => import("./startSteam.ts")).then((steam) => {
      if (steam && !unmounted && hostRef.current) stop = steam.startSteam(hostRef.current, dark);
    });
    return () => {
      unmounted = true;
      stop?.();
    };
  }, [started, dark]);
  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 bg-surface-sunken dark:bg-surface print:hidden"
    />
  );
}
