import type { DuplicateLink } from "@pinch/shared";
import { useNavigate } from "react-router";
import { thingsToLookAt } from "../../lib/thingsToLookAt.ts";
import { toastAlreadyPinching, toastAlreadySaved, toastReady } from "../../lib/toasts.tsx";
import { focusHeading } from "../../lib/useHeadingFocus.ts";

// What the user already has from a link sent again (a 409, design §4.6): a toast that points to
// it. Add recipe's box and a post's Save to My recipes (All recipes).
export function useShowExisting() {
  const navigate = useNavigate();
  return (existing: DuplicateLink["existing"]) => {
    const { id } = existing;
    if (existing.kind === "recipe") {
      toastAlreadySaved(
        existing.title,
        () => void navigate(`/recipes/${id}`, { state: focusHeading }),
      );
    } else if (existing.status === "ready") {
      // The queue's own toast for it, by its id, saying the same: one, not two.
      const { title = "Your draft", lookAt = 0 } = existing;
      const review = () => void navigate(`/imports/${id}`);
      toastReady(id, title, review, lookAt > 0 ? thingsToLookAt(lookAt) : undefined);
    } else {
      toastAlreadyPinching();
    }
  };
}
