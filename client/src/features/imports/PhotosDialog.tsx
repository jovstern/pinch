import {
  ImportSchema,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOTS,
  SCREENSHOT_TYPES,
} from "@pinch/shared";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { ImagePlus } from "lucide-react";
import {
  lazy,
  Suspense,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { ErrorBoundary } from "../../components/ErrorBoundary.tsx";
import { Badge } from "../../components/ui/Badge.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { ApiError, sendForm } from "../../lib/api.ts";
import { serverMessage } from "../../lib/serverMessage.tsx";
import { toastPinchingOrHeld } from "../../lib/toasts.tsx";
import { cancelImport, importListQuery, limitNote } from "./importQueries.ts";
import { getWaiting, setWaiting, useWaiting } from "./waiting.ts";

// The dialog itself is its own chunk (Radix's Dialog, ~13 kB), fetched when it opens: in Add
// recipe's first load it put the page over its JS budget (docs/metrics/m11.md). The button, the
// photos waiting and their send are here, so the paste box's Pinch it can send them unopened. No
// busy cue on the button while it loads, as for Filters (FiltersButton).
const loadContent = () => import("./PhotosDialogContent.tsx");
const PhotosDialogContent = lazy(async () => ({
  default: (await loadContent()).PhotosDialogContent,
}));
// As the menus' (LazyRecipeMenu): fetched as a press nears, so it opens without a wait.
function preloadContent() {
  loadContent().catch(() => undefined);
}

// The photos' send, by its key: the paste box's Pinch it is busy while it runs, wherever it was
// pressed.
const photosSendKey = ["imports", "photos"];
export function useSendingPhotos() {
  return useIsMutating({ mutationKey: photosSendKey }) > 0;
}

// The second way in on / (design §1, §14): photos or screenshots of a recipe, for a post whose
// link and text won't do, or a recipe on paper. They come instead of a link, so they have a
// dialog of their own, opened from the picture button in the paste box: dropped or chosen, they
// wait in it as thumbnails, each with its ✕, so a recipe on several pages is gathered one pick at
// a time (a camera shot per page), and its Pinch it sends them as one import. Closed, they wait
// for the next opening (the button counts them), and the paste box's Pinch it sends them too when
// the box is empty (send, below). Each pick is checked here first, with the API's own limits, so
// a wrong one is said before anything is sent.
export function PhotosDialog({ ref }: { ref?: Ref<{ send: () => void }> }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  // The photos chosen and not yet sent: files on this device, not server data, kept while the
  // user is elsewhere in the app (waiting.ts).
  const { photos } = useWaiting();
  const setPhotos = (photos: File[]) => {
    setWaiting({ photos });
  };
  // Only the local check is kept; the send's failure is the mutation's own.
  const [refused, setRefused] = useState(false);
  // Where focus goes when the dialog closes, as Radix's Trigger would.
  const buttonRef = useRef<HTMLButtonElement>(null);
  // A send under way, this dialog's or one started before the user left / and came back (the
  // mutation's own isPending is this mount's only).
  const sending = useSendingPhotos();
  const upload = useMutation({
    // Its key: the paste box's Pinch it, and this dialog after the user comes back, see it.
    mutationKey: photosSendKey,
    mutationFn: (files: File[]) => {
      const form = new FormData();
      for (const file of files) form.append("images", file);
      return sendForm("/api/imports/screenshots", form, ImportSchema);
    },
    // Only the photos it sent go: more may have been chosen while it ran, from a dialog opened
    // after the user left / and came back.
    onSuccess: (job, sent) => {
      setPhotos(getWaiting().photos.filter((photo) => !sent.includes(photo)));
      // Focus goes back to the picture button (focusOnClose).
      setOpen(false);
      // The new import shows in the list, which starts polling.
      void queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
      toastPinchingOrHeld(job, () => cancelImport(queryClient, job.id));
    },
    // Its message is said in the dialog, so a send from the paste box's Pinch it opens it. A send
    // that fails after the user left / has no dialog to say it: its photos still wait, to send
    // again.
    onError: () => {
      setOpen(true);
    },
  });
  // Nothing more is added while sending (it would be left out) or once there are as many as the
  // API takes.
  const full = photos.length >= MAX_SCREENSHOTS;
  const locked = sending || full;

  function add(picked: File[]) {
    if (picked.length === 0 || locked) return;
    const fits =
      photos.length + picked.length <= MAX_SCREENSHOTS &&
      picked.every(
        (file) => file.size <= MAX_SCREENSHOT_BYTES && SCREENSHOT_TYPES.includes(file.type),
      );
    setRefused(!fits);
    // A change clears the last send's failure: it was about the photos as they were.
    upload.reset();
    if (fits) setPhotos([...photos, ...picked]);
  }

  function remove(index: number) {
    if (sending) return;
    setPhotos(photos.filter((_, i) => i !== index));
    setRefused(false);
    upload.reset();
  }

  function send() {
    if (sending || photos.length === 0) return;
    // A refused pick's message was about that pick, not these photos.
    setRefused(false);
    upload.mutate(photos);
  }

  // For the paste box's Pinch it (ImportForm).
  useImperativeHandle(ref, () => ({ send }));

  const name = t("imports.photos.upload");
  const message = errorMessage(refused, upload.error);
  // A day's limit (past the cap with a day's worth already kept for tomorrow, D57) is a quiet
  // note, as under the paste box; the rest are errors.
  const limit = refused ? undefined : limitNote(upload.error);
  return (
    <>
      {/* In the paste box, by Pinch it (design §14): 44 px, for a finger. Its name for a mouse
          too (title), as an icon alone doesn't say it; with photos waiting, their count on its
          corner and in its name. */}
      <Button
        ref={buttonRef}
        type="button"
        variant="icon"
        title={name}
        aria-label={
          photos.length > 0 ? t("imports.photos.uploadWaiting", { count: photos.length }) : name
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative size-11 shrink-0 px-0"
        onPointerEnter={preloadContent}
        onFocus={preloadContent}
        // Not opened while they send, from the box's Pinch it after the user came back: its
        // answer is said where it was sent from.
        onClick={() => {
          if (!sending) setOpen(true);
        }}
      >
        <ImagePlus aria-hidden="true" className="size-5" />
        {/* On the icon's corner, as the header's ready count on a phone. */}
        {photos.length > 0 && (
          <Badge
            aria-hidden="true"
            className="absolute end-0.5 top-0.5 min-w-4 px-1 py-0 text-[0.6875rem] font-semibold"
          >
            {photos.length}
          </Badge>
        )}
      </Button>
      {/* Open while it's on the page. One that won't load (offline, a new deploy) just doesn't
          open, as RecipeForm's LeaveDialog. */}
      {open && (
        <ErrorBoundary fallback={null}>
          <Suspense>
            <PhotosDialogContent
              name={name}
              photos={photos}
              sending={sending}
              full={full}
              locked={locked}
              message={message}
              limit={limit}
              add={add}
              refuse={() => {
                setRefused(true);
              }}
              remove={remove}
              send={send}
              // Not closed while sending: its answer (the error, or the import) is said there.
              onClose={() => {
                if (!sending) setOpen(false);
              }}
              focusOnClose={() => buttonRef.current?.focus()}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}

// The pick refused here (its own words: the limit counts the photos already chosen), or as the
// paste box says a failed send: the API's message for the files, the day's cap (the user's or
// everyone's), or a plain retry. The API's message is shared's, said in the page's language
// (design §16.7).
function errorMessage(refused: boolean, error: Error | null): ReactNode {
  if (refused) {
    return i18next.t("imports.photos.refused", {
      max: MAX_SCREENSHOTS,
      megabytes: MAX_SCREENSHOT_BYTES / 1_000_000,
    });
  }
  if (!error) return undefined;
  if (error instanceof ApiError && error.fields.images) return serverMessage(error.fields.images);
  return limitNote(error) ?? i18next.t("imports.couldntSendThese");
}
