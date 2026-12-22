import { MAX_SCREENSHOT_BYTES, MAX_SCREENSHOTS, SCREENSHOT_TYPES } from "@pinch/shared";
import { ImagePlus, X } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../../components/ui/Dialog.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { cn } from "../../lib/cn.ts";
import { PhotoThumbnail } from "./PhotoThumbnail.tsx";

type PhotosDialogContentProps = {
  name: string;
  photos: File[];
  sending: boolean;
  // As many as the API takes; locked: that, or sending (nothing more is added).
  full: boolean;
  locked: boolean;
  // A refused pick's or a failed send's words (an alert), or the day's limit (a quiet note).
  message: ReactNode;
  limit: string | undefined;
  add: (picked: File[]) => void;
  // Something that isn't a file dropped: said as a wrong pick is.
  refuse: () => void;
  remove: (index: number) => void;
  send: () => void;
  onClose: () => void;
  // Where focus goes when it closes: the picture button that opened it (PhotosDialog), as for
  // LeaveDialog, which has no Trigger either.
  focusOnClose: () => void;
};

// The photos' dialog (design §14), loaded when it opens (PhotosDialog keeps the photos and sends
// them): the drop zone that is also the picker, the photos chosen, each with its ✕, and Pinch it.
export function PhotosDialogContent({
  name,
  photos,
  sending,
  full,
  locked,
  message,
  limit,
  add,
  refuse,
  remove,
  send,
  onClose,
  focusOnClose,
}: PhotosDialogContentProps) {
  const { t } = useTranslation();
  // Photos held over the drop zone, which shows it.
  const [dragging, setDragging] = useState(false);
  const errorId = useId();
  const limitsId = useId();
  // Where focus goes once the ✕ pressed is gone, so it stays in the dialog.
  const pickerRef = useRef<HTMLInputElement>(null);
  return (
    // Open while it's on the page; closing (✕, Escape, a press outside) asks to be taken away.
    <Dialog
      open
      onOpenChange={(opening) => {
        if (!opening) onClose();
      }}
    >
      {/* The whole dialog takes a drop, not only its zone: a photo let go a little off the zone
          is still chosen, rather than opened by the browser in place of the app. Only files are
          taken, and only while there's room; anything else is shown as refused while dragged. */}
      {/* The user's calls on 2026-12-01: on a phone, exactly the paste box's width (the page's
          16 px gutters); from 640 px, wider than the box it opens over (720 px at most), and
          taller, with room around a larger drop zone, so it isn't a thin strip. */}
      <DialogContent
        busy={sending}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusOnClose();
        }}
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
          if (files.length === 0) refuse();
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
                      // Nothing goes while they send, and focus stays on the ✕.
                      if (sending) return;
                      remove(index);
                      pickerRef.current?.focus();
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
