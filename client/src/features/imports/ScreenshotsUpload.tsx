import {
  ImportSchema,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOTS,
  SCREENSHOT_TYPES,
} from "@pinch/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { X } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LazyInfoPopover } from "../../components/LazyInfoPopover.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { pageIsRtl } from "../../i18n.ts";
import { ApiError, sendForm } from "../../lib/api.ts";
import { serverMessage } from "../../lib/serverMessage.tsx";
import { toastPinching } from "../../lib/toasts.tsx";
import { cancelImport, importListQuery, limitNote } from "./importQueries.ts";
import { PhotoThumbnail } from "./PhotoThumbnail.tsx";

// The second way in on / (design §1, §14): photos or screenshots of a recipe, for a post whose
// link and text won't do, or a recipe on paper.
// The photos chosen wait under the row, each with its ✕, so a recipe on several pages can be
// gathered one pick at a time (a camera shot per page), and go together as one import on Pinch
// it. Each pick is checked here first, with the API's own limits, so a wrong one is said before
// anything is sent.
export function ScreenshotsUpload() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // The photos chosen and not yet sent: files on this device, not server data.
  const [photos, setPhotos] = useState<File[]>([]);
  // Only the local check is kept; the send's failure is the mutation's own.
  const [refused, setRefused] = useState(false);
  const errorId = useId();
  const countId = useId();
  // Where focus goes once the ✕ pressed or Pinch it is gone, so it isn't lost to the page.
  const pickerRef = useRef<HTMLInputElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const upload = useMutation({
    mutationFn: (files: File[]) => {
      const form = new FormData();
      for (const file of files) form.append("images", file);
      return sendForm("/api/imports/screenshots", form, ImportSchema);
    },
    onSuccess: (job) => {
      // Only if focus is still on the group's Pinch it: a send takes seconds on a phone, and the
      // user may have moved on to the paste box.
      if (groupRef.current?.contains(document.activeElement)) pickerRef.current?.focus();
      setPhotos([]);
      // The new import shows in the list, which starts polling.
      void queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
      toastPinching(() => cancelImport(queryClient, job.id));
    },
  });
  // Nothing more is added while sending (it would be left out) or once there are as many as the
  // API takes.
  const full = photos.length >= MAX_SCREENSHOTS;
  const locked = upload.isPending || full;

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
    if (upload.isPending) return;
    setPhotos(photos.filter((_, i) => i !== index));
    setRefused(false);
    upload.reset();
    pickerRef.current?.focus();
  }

  // Its words say what a pick does now; with 4, why it takes no more.
  function pickerLabel() {
    if (photos.length === 0) return t("imports.addScreenshots");
    if (full) return t("imports.photosFull", { max: MAX_SCREENSHOTS });
    return t("imports.addAnotherPhoto");
  }

  const message = errorMessage(refused, upload.error);
  // A day's limit is a quiet note, as under the paste box; the rest are errors.
  const limit = refused ? undefined : limitNote(upload.error);
  // Its words in the page's direction, in a row laid out left to right in Hebrew too, as the box
  // above (§16.4): on the left, under the box's sparkles.
  const dir = pageIsRtl() ? "rtl" : "ltr";
  return (
    <div dir="ltr" className="mt-1 grid justify-items-start">
      {/* The upload, and its (i) beside it: what can be sent, for what, and what comes of it. */}
      {/* The gap is the (i)'s touch area's reach (10 px), so it never covers the label's end. */}
      <div className="flex items-center gap-2.5">
        {/* Quiet, under the field: the paste is the main way in (design §14). A label with
          Button's link look: the file input inside it is hidden, so the label shows its focus
          (as TagPicker's chips), and relative keeps the input inside it. */}
        {/* The classes on Button, whose cn() lets px-0 win over its own px-4 (asChild's Slot only
          joins them). */}
        <Button
          asChild
          variant="link"
          className="relative cursor-pointer px-0 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-aria-disabled:cursor-not-allowed has-aria-disabled:opacity-60"
        >
          <label dir={dir}>
            {pickerLabel()}
            <input
              ref={pickerRef}
              type="file"
              multiple
              accept={SCREENSHOT_TYPES.join(",")}
              className="sr-only"
              aria-disabled={locked}
              aria-describedby={message ? errorId : undefined}
              onClick={(event) => {
                // aria-disabled keeps it focusable for the ✕'s focus; this keeps the picker shut.
                if (locked) event.preventDefault();
              }}
              onChange={(event) => {
                add([...(event.target.files ?? [])]);
                // Empty again, so choosing the same file twice still adds it.
                event.target.value = "";
              }}
            />
          </label>
        </Button>
        <LazyInfoPopover label={t("imports.uploadHelp.label")} align="start">
          <ul className="mt-3 space-y-2 text-sm">
            <li>{t("imports.uploadHelp.what")}</li>
            <li>
              {t("imports.uploadHelp.limits", {
                max: MAX_SCREENSHOTS,
                megabytes: MAX_SCREENSHOT_BYTES / 1_000_000,
              })}
            </li>
            <li className="text-muted-foreground">{t("imports.uploadHelp.after")}</li>
          </ul>
        </LazyInfoPopover>
      </div>
      {/* The limit's live region is always on the page (empty until then), so screen readers
          hear it; an error is an alert. Either one is the input's description. */}
      <p
        id={limit && errorId}
        dir={dir}
        role="status"
        className="text-sm text-text-muted not-empty:mt-1"
      >
        {limit}
      </p>
      {message && !limit && (
        <p id={errorId} dir={dir} role="alert" className="mt-1 text-sm text-destructive">
          {message}
        </p>
      )}
      {photos.length > 0 && (
        // In the order they'll be read, the first (the recipe's picture) on the left, as the row.
        // A named group, so its Pinch it is told from the paste box's.
        // The gaps (16 px) are wider than a ✕'s touch area reaches past its thumbnail (14 px), so
        // a tap on the picker or Pinch it never lands on a ✕.
        <div
          ref={groupRef}
          role="group"
          aria-label={t("imports.chosenPhotos")}
          className="mt-4 flex flex-wrap items-center gap-4"
        >
          <ul className="flex flex-wrap gap-4">
            {photos.map((file, index) => (
              // By place: the same file can be chosen twice, and the thumbnail follows its file.
              <li key={index} className="relative">
                <PhotoThumbnail file={file} alt={t("imports.photo", { number: index + 1 })} />
                {/* On the corner, small; its after: gives it a 44 px touch area. */}
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={t("imports.removePhoto", { number: index + 1 })}
                  aria-disabled={upload.isPending}
                  className="absolute -end-1 -top-1 size-6 min-h-6 rounded-full p-0 shadow-sm after:absolute after:-inset-2.5 after:content-['']"
                  onClick={() => {
                    remove(index);
                  }}
                >
                  <X aria-hidden="true" className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
          {/* Outlined: the paste box's Pinch it stays the one filled button (pass-02 §13). */}
          <Button
            type="button"
            variant="outline"
            aria-disabled={upload.isPending}
            aria-busy={upload.isPending}
            // How many it sends, so it's told from the paste box's Pinch it in a list of buttons.
            aria-describedby={countId}
            onClick={() => {
              if (upload.isPending) return;
              // A refused pick's message was about that pick, not these photos.
              setRefused(false);
              upload.mutate(photos);
            }}
          >
            {/* English in Hebrew too (§16.8), as the paste box's. */}
            {upload.isPending ? t("imports.sending") : <span lang="en">Pinch it</span>}
          </Button>
          <span id={countId} hidden>
            {t("imports.images", { count: photos.length })}
          </span>
        </div>
      )}
    </div>
  );
}

// The pick refused here (its own words: the limit counts the photos already chosen), or as the
// paste box says a failed send: the API's message for the files, the day's cap (the user's or
// everyone's), or a plain retry. The API's message is shared's, said in the page's language
// (design §16.7).
function errorMessage(refused: boolean, error: Error | null): ReactNode {
  if (refused) {
    return i18next.t("imports.photosRefused", {
      max: MAX_SCREENSHOTS,
      megabytes: MAX_SCREENSHOT_BYTES / 1_000_000,
    });
  }
  if (!error) return undefined;
  if (error instanceof ApiError && error.fields.images) return serverMessage(error.fields.images);
  return limitNote(error) ?? i18next.t("imports.couldntSendThese");
}
