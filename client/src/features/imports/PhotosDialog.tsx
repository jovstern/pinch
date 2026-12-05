import {
  ImportSchema,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOTS,
  SCREENSHOT_TYPES,
} from "@pinch/shared";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { ImagePlus, X } from "lucide-react";
import { useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/Dialog.tsx";
import { Badge } from "../../components/ui/Badge.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { ApiError, sendForm } from "../../lib/api.ts";
import { cn } from "../../lib/cn.ts";
import { serverMessage } from "../../lib/serverMessage.tsx";
import { toastPinchingOrHeld } from "../../lib/toasts.tsx";
import { cancelImport, importListQuery, limitNote } from "./importQueries.ts";
import { PhotoThumbnail } from "./PhotoThumbnail.tsx";
import { getWaiting, setWaiting, useWaiting } from "./waiting.ts";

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
  // Photos held over the drop zone, which shows it.
  const [dragging, setDragging] = useState(false);
  const errorId = useId();
  const limitsId = useId();
  // Where focus goes once the ✕ pressed is gone, so it stays in the dialog.
  const pickerRef = useRef<HTMLInputElement>(null);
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
      // Radix puts focus back on the picture button.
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
    pickerRef.current?.focus();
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
    // Not closed while sending: its answer (the error, or the import) is said here.
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!sending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        {/* In the paste box, by Pinch it (design §14): 44 px, for a finger. Its name for a
            mouse too (title), as an icon alone doesn't say it; with photos waiting, their count
            on its corner and in its name. */}
        <Button
          type="button"
          variant="icon"
          title={name}
          aria-label={
            photos.length > 0 ? t("imports.photos.uploadWaiting", { count: photos.length }) : name
          }
          className="relative size-11 shrink-0 px-0"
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
      </DialogTrigger>
      {/* The whole dialog takes a drop, not only its zone: a photo let go a little off the zone
          is still chosen, rather than opened by the browser in place of the app. Only files are
          taken, and only while there's room; anything else is shown as refused while dragged. */}
      {/* The user's calls on 2026-12-01: on a phone, exactly the paste box's width (the page's
          16 px gutters); from 640 px, wider than the box it opens over (720 px at most), and
          taller, with room around a larger drop zone, so it isn't a thin strip. */}
      <DialogContent
        busy={sending}
        className="w-[calc(100vw-2rem)] sm:w-[min(calc(100vw-1rem),52rem)] sm:p-8"
        onDragOver={(event) => {
          event.preventDefault();
          const takes = !locked && event.dataTransfer.types.includes("Files");
          event.dataTransfer.dropEffect = takes ? "copy" : "none";
          setDragging(takes);
        }}
        onDragLeave={(event) => {
          // Leaving the dialog, not moving from one of its parts to another.
          if (!(
            event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
          )) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (locked) return;
          const files = [...event.dataTransfer.files];
          // Text or a picture dragged from a web page: said, as a wrong pick is.
          if (files.length === 0) setRefused(true);
          add(files);
        }}
      >
        <DialogTitle className="pe-8 text-lg font-semibold">{name}</DialogTitle>
        <DialogDescription className="mt-2 text-sm text-pretty text-text-muted">
          {t("imports.photos.what")}
        </DialogDescription>
        {/* The drop zone is the picker too: a label over the hidden file input, so a press
            anywhere on it opens the device's picker (on a phone, its camera or photos), and the
            label shows the input's focus. It lights up while files are held over the dialog. */}
        <label
          className={cn(
            "mt-4 grid cursor-pointer content-center justify-items-center gap-1 rounded-control border-2 border-dashed border-input px-4 py-6 text-center text-sm *:pointer-events-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:min-h-64",
            dragging && "border-primary bg-secondary",
            locked && "cursor-not-allowed opacity-60",
          )}
        >
          <ImagePlus aria-hidden="true" className="size-6 text-muted-foreground" />
          {full ? (
            <span>{t("imports.photos.full", { max: MAX_SCREENSHOTS })}</span>
          ) : (
            <>
              {/* Dragging is for a mouse: a touch screen is told to choose. */}
              <span className="font-semibold pointer-coarse:hidden">
                {t("imports.photos.drop")}
              </span>
              <span className="hidden font-semibold pointer-coarse:inline">
                {t("imports.photos.choose")}
              </span>
            </>
          )}
          <span id={limitsId} className="text-text-muted">
            {t("imports.photos.limits", {
              max: MAX_SCREENSHOTS,
              megabytes: MAX_SCREENSHOT_BYTES / 1_000_000,
            })}
          </span>
          <input
            ref={pickerRef}
            type="file"
            multiple
            accept={SCREENSHOT_TYPES.join(",")}
            className="sr-only"
            // Its name is the zone's words (a phone's shorter "Choose photos" is in them), without
            // the limits, which describe it, as an error does.
            aria-label={
              full ? t("imports.photos.full", { max: MAX_SCREENSHOTS }) : t("imports.photos.drop")
            }
            aria-disabled={locked}
            aria-describedby={message ? `${limitsId} ${errorId}` : limitsId}
            onClick={(event) => {
              // aria-disabled keeps it in the tab order; this keeps the picker shut.
              if (locked) event.preventDefault();
            }}
            onChange={(event) => {
              add([...(event.target.files ?? [])]);
              // Empty again, so choosing the same file twice still adds it.
              event.target.value = "";
            }}
          />
        </label>
        {/* The limit's live region is always in the dialog (empty until then), so screen readers
            hear it; an error is an alert. Either one is the picker's description. */}
        <p id={limit && errorId} role="status" className="text-sm text-text-muted not-empty:mt-2">
          {limit}
        </p>
        {message && !limit && (
          <p id={errorId} role="alert" className="mt-2 text-sm text-destructive">
            {message}
          </p>
        )}
        {photos.length > 0 && (
          <>
            {/* In the order they'll be read: the first is the recipe's picture. */}
            <ul aria-label={t("imports.photos.chosen")} className="mt-4 grid grid-cols-4 gap-3">
              {photos.map((file, index) => (
                // By place: the same file can be chosen twice, and the thumbnail follows its file.
                <li key={index} className="relative">
                  <PhotoThumbnail
                    file={file}
                    alt={t("imports.photos.photo", { number: index + 1 })}
                  />
                  {/* Inside the corner; its after: gives it a 44 px touch area, which reaches
                      4 px past the thumbnail, less than the gap. A ring of the page's colour
                      keeps it apart from any photo: one shadow in Pinch, for what floats (plan
                      §6). */}
                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={t("imports.photos.remove", { number: index + 1 })}
                    aria-disabled={sending}
                    className="absolute end-1 top-1 size-7 min-h-7 rounded-full p-0 ring-1 ring-surface after:absolute after:-inset-2 after:content-['']"
                    onClick={() => {
                      remove(index);
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-text-muted">{t("imports.photos.after")}</p>
          </>
        )}
        <div className="mt-6 flex justify-end">
          {/* The dialog's one action; unavailable until there's a photo. */}
          <Button
            type="button"
            aria-disabled={photos.length === 0 || sending}
            aria-busy={sending}
            className="w-full sm:w-auto"
            onClick={send}
          >
            {/* English in Hebrew too (§16.8), as the paste box's. */}
            {sending ? t("imports.sending") : <span lang="en">Pinch it</span>}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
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
