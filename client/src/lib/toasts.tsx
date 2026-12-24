import { isHeld, type Import } from "@pinch/shared";
import { Clock, LoaderCircle } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import type { ExternalToast } from "sonner";
import { ApiError } from "./api.ts";
import { contentLang } from "./contentLang.ts";
import { focusPageHeading } from "./focusPageHeading.ts";

// Every toast in the app, by name, with how long it stays (design §14; the table in the
// wireframe home.html). In English in both languages (the user's call, design §16.8, D46), so
// written here, not in the locales; the Toaster lays them out left to right. A recipe's title is
// in a <bdi>, in its own direction and language (design §16.5).
const seconds = (n: number) => n * 1000;
const short = seconds(3);
const normal = seconds(5);
const long = seconds(8);
// An error and an Undo stay until they're closed (✕) or used: an error so it can't be missed, an
// Undo so nobody has to be quick (WCAG 2.2.1, design §14).
const untilClosed = { duration: Infinity, closeButton: true, onDismiss: refocusIfLost };

// A recipe's title in a toast's sentence or description.
function Title({ title }: { title: string }) {
  return <bdi lang={contentLang(title)}>{title}</bdi>;
}

// Whether a toast has been sent yet. The Layout mounts the Toaster then, or a second after the
// page: fetched as the app started, it and Sonner were on every page's path to its first
// paint, ~0.2 s of LCP (docs/metrics/m08.md). A toast sent before the Toaster is there shows once
// it is: Sonner gives a new Toaster the toasts still open.
let toastSent = false;
const listeners = new Set<() => void>();

// The store React reads it from (useSyncExternalStore: it lives outside React).
export function useToastSent() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toastSent,
  );
}

// Sonner is its own chunk, as the Toaster is (Layout): it keeps ~9 kB out of the first load. If
// it can't be fetched, nothing is shown: a toast is a nicety, and the page shows the change too.
function showToast(
  kind: "message" | "success" | "error",
  title: ReactNode,
  options: ExternalToast,
) {
  if (!toastSent) {
    toastSent = true;
    listeners.forEach((listener) => {
      listener();
    });
  }
  import("sonner").then(
    ({ toast }) => toast[kind](title, options),
    () => undefined,
  );
}

export function dismissToast(id: string) {
  // None sent, none to close: Sonner isn't fetched for nothing (the review page closes its
  // draft's toast as it opens).
  if (!toastSent) return;
  import("sonner").then(
    ({ toast }) => toast.dismiss(id),
    () => undefined,
  );
}

// The toast of a send. Not the import's id alone, which its ready or failed toast has: Sonner would
// change this one where it is, under any newer toast, where the news isn't seen.
const sentId = (id: string) => `sent-${id}`;

// An import's toasts, both: it's reviewed, retried or gone.
export function dismissImportToasts(id: string) {
  dismissToast(sentId(id));
  dismissToast(id);
}

// Every toast closed: a session that ended mid-visit (SessionGate) leaves nothing of the user's.
export function dismissAllToasts() {
  if (!toastSent) return;
  import("sonner").then(
    ({ toast }) => toast.dismiss(),
    () => undefined,
  );
}

// A toast's button that opens no page (Undo, Try again, Retry). Sonner closes the toast as it's
// pressed, and sends the focus back to where it was before the toast took it; when that's gone (a
// deleted recipe's page, a closed dialog), the focus fell to <body>, the next Tab starting from
// the logo (the launch audit's a11y-3). It goes to the page's h1 first, which Sonner then moves on
// from if it can (design §14). Only from the toast: Safari's click leaves the focus where it was,
// in the paste box say, and there it stays.
function keepingFocus(label: string, onClick: () => void) {
  return {
    label,
    onClick: () => {
      const focused = document.activeElement;
      if (
        focused === null ||
        focused === document.body ||
        focused.closest("[data-sonner-toaster]")
      ) {
        focusPageHeading();
      }
      onClick();
    },
  };
}

// A toast closed with the focus in it: Sonner gives the focus back only when no other toast is open
// and what had it is still there. Otherwise it falls to <body>, so it goes to the page's h1.
function refocusIfLost() {
  if (!document.activeElement?.closest("[data-sonner-toaster]")) return;
  // Once Sonner has taken the toast off the page, 200 ms later.
  setTimeout(() => {
    if (document.activeElement === document.body) focusPageHeading();
  }, 300);
}

// A toast with Undo, on a send or a delete (design D27). What it does is the caller's: a request,
// then the queries to refresh. Sonner closes the toast as it's pressed; a failure says so, with
// Try again. A 404 isn't the connection: what it would bring back is gone (deleted for good, or in
// another tab), and Try again would only fail again.
function withUndo(undo: () => Promise<void>) {
  const run = () => {
    undo().catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        showToast("error", "Can't undo", {
          description: "It's already gone",
          duration: normal,
        });
      } else {
        toastCouldntSave(run, "Couldn't undo");
      }
    });
  };
  return { ...untilClosed, action: keepingFocus("Undo", run) };
}

// Green, for a step that finished while the user was elsewhere: a draft ready, a recipe saved or
// back (design §14). Merged with the Toaster's own classes; important (!) over Sonner's. The
// other toasts stay neutral: an undo's, a cancel's, an error's.
const finished = {
  classNames: { toast: "border-success! bg-success-soft! text-success!", icon: "*:text-success!" },
};

// Sent: the queue takes it from here. Undo cancels it. The import's ready or failed toast closes
// it, and so does the review page, so its Undo can't delete the draft being reviewed (launch audit
// flows-1).
export function toastPinching(id: string, undo: () => Promise<void>) {
  showToast("message", "Pinching it", {
    id: sentId(id),
    description: "Usually under a minute",
    icon: <LoaderCircle className="size-4 motion-safe:animate-spin" />,
    ...withUndo(undo),
  });
}

// Sent: "Pinching it", or, past the day's cap, kept for tomorrow (design D57), neutral, as a
// limit isn't something that went wrong. Its Undo deletes it either way.
export function toastPinchingOrHeld(job: Import, undo: () => Promise<void>) {
  if (!isHeld(job)) {
    toastPinching(job.id, undo);
    return;
  }
  showToast("message", "Saved for tomorrow", {
    id: sentId(job.id),
    description: "Today's limit is reached. Retry it from the queue tomorrow.",
    icon: <Clock className="size-4" />,
    ...withUndo(undo),
  });
}

// Pinch it undone: the queue drops it too.
export function toastCancelled() {
  showToast("success", "Cancelled", { duration: short });
}

// The import's id is the toast's: a ready one takes the place of its failure, and the failure
// can be closed once it's retried or gone (importToasts.ts).
// lookAt: what the draft asks the user to check ("3 things to look at"), when it asks anything.
export function toastReady(id: string, title: string, review: () => void, lookAt?: string) {
  dismissToast(sentId(id));
  showToast(
    "success",
    <>
      <Title title={title} /> is ready to review
    </>,
    {
      ...finished,
      id,
      // Sonner merges a toast into the open one with its id: a failure's ✕ goes.
      closeButton: undefined,
      description: lookAt,
      duration: long,
      action: { label: "Review", onClick: review },
    },
  );
}

// retry is left out when no retry can fix it (D23).
export function toastImportFailed(
  id: string,
  title: string,
  reason: string | undefined,
  retry: (() => void) | undefined,
) {
  dismissToast(sentId(id));
  showToast("error", title, {
    ...untilClosed,
    id,
    description: reason,
    action: retry && keepingFocus("Retry", retry),
  });
}

// A link the user pinched before (design §4.6): not an error, a pointer to what they have. A
// draft of it that's ready has the queue's own toast (toastReady); these two are neutral, as
// nothing has just finished.
export function toastAlreadySaved(title: string, view: () => void) {
  showToast("message", "Already in My recipes", {
    description: <Title title={title} />,
    duration: normal,
    action: { label: "View", onClick: view },
  });
}

// A link the worker already has: it says where it is, as there's nothing to open yet.
export function toastAlreadyPinching() {
  showToast("message", "Already pinching it", {
    description: "It's in your queue",
    duration: normal,
  });
}

// Past the day's cap, the user's or everyone's (design §1, D30): trying again won't help, so no
// Try again. Neutral, not red: a limit isn't something that went wrong (as under the paste box).
export function toastLimit(message: string) {
  showToast("message", message, untilClosed);
}

// A new recipe in My recipes, from Review or written by hand. Without the wireframe's View:
// saving already opens the recipe.
export function toastSaved(title: string) {
  showToast("success", "Saved to My recipes", {
    ...finished,
    description: <Title title={title} />,
    duration: normal,
  });
}

export function toastChangesSaved() {
  showToast("success", "Changes saved", { duration: short });
}

export function toastDeleted(title: string, undo: () => Promise<void>) {
  showToast(
    "success",
    <>
      Deleted <Title title={title} />
    </>,
    withUndo(undo),
  );
}

// A deleted recipe undone. The user has left its page (Delete goes to My recipes), so View.
export function toastRestored(title: string, view: () => void) {
  showToast("success", "Back in My recipes", {
    ...finished,
    description: <Title title={title} />,
    duration: normal,
    action: { label: "View", onClick: view },
  });
}

// An undone discard or dismiss needs no toast of its own: the import is back in the queue, and
// the queue's toast says it is ready to review, or failed (useImportToasts).
export function toastDiscarded(title: string | undefined, undo: () => Promise<void>) {
  showToast("success", "Discarded", {
    description: title === undefined ? undefined : <Title title={title} />,
    ...withUndo(undo),
  });
}

export function toastDismissed(undo: () => Promise<void>) {
  showToast("success", "Dismissed", withUndo(undo));
}

// A change that couldn't reach the server, with Try again. Only for one-click actions, which can
// simply be sent again; a form keeps its error by its fields.
export function toastCouldntSave(tryAgain: () => void, title = "Couldn't save", id?: string) {
  showToast("error", title, {
    id,
    description: "Check your connection",
    ...untilClosed,
    action: keepingFocus("Try again", tryAgain),
  });
}
