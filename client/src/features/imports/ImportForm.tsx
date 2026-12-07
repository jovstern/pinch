import {
  DuplicateLinkSchema,
  ImportInputSchema,
  ImportSchema,
  type DuplicateLink,
  type Import,
} from "@pinch/shared";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { FieldError } from "../../components/FieldError.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { Input } from "../../components/ui/Input.tsx";
import { ApiError, sendJson } from "../../lib/api.ts";
import { cn } from "../../lib/cn.ts";
import { contentLang } from "../../lib/contentLang.ts";
import { thingsToLookAt } from "../../lib/thingsToLookAt.ts";
import { useMediaQuery } from "../../lib/useMediaQuery.ts";
import {
  dismissAllToasts,
  toastAlreadyPinching,
  toastAlreadySaved,
  toastPinchingOrHeld,
  toastReady,
} from "../../lib/toasts.tsx";
import { cancelImport, importListQuery, limitNote } from "./importQueries.ts";
import { PhotosDialog, useSendingPhotos } from "./PhotosDialog.tsx";
import { getWaiting, setWaiting } from "./waiting.ts";

// The main action on / (design §14): paste a link, or a post's text when its link can't be read
// (§1), and the worker turns it into a draft (§4.1). One line: the field, the picture button for
// photos instead (PhotosDialog), then Pinch it, which sends the photos waiting when the box is
// empty (the user's call on 2026-12-01, the launch audit's help-1). Checked as the recipe form is
// (RecipeForm.tsx): on the first send, then on every change, with the API's own schema.
export function ImportForm({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const photosRef = useRef<{ send: () => void }>(null);
  const sendingPhotos = useSendingPhotos();
  // The import just sent: the send is checked as the form's last validator, which can only say
  // whether it worked, so it waits here for onSubmit's toast, whose Undo cancels it.
  const sent = useRef<Import>(undefined);
  // Or what the user already has from that link (a 409, design §4.6): a toast points to it.
  const existing = useRef<DuplicateLink["existing"]>(undefined);
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const form = useForm({
    // What was typed before the user went to another page (waiting.ts).
    defaultValues: { pasted: getWaiting().pasted },
    validationLogic: revalidateLogic(),
    validators: {
      // One field for both inputs, so its first message, whichever input it is.
      onDynamic: ({ value }) => {
        const result = ImportInputSchema.safeParse(importInput(value.pasted));
        return result.success ? undefined : { fields: { pasted: result.error.issues[0]?.message } };
      },
      onSubmitAsync: async ({ value }) => {
        existing.current = undefined;
        try {
          const input = ImportInputSchema.parse(importInput(value.pasted));
          sent.current = await sendJson("POST", "/api/imports", input, ImportSchema);
          return null;
        } catch (error) {
          if (error instanceof ApiError) {
            // Not an error: the field empties, as for a link sent (onSubmit).
            const duplicate = DuplicateLinkSchema.safeParse(error.body);
            if (error.status === 409 && duplicate.success) {
              existing.current = duplicate.data.existing;
              return null;
            }
            const message = error.fields.url ?? error.fields.text;
            if (message) return { fields: { pasted: message } };
            // Past the day's cap with a day's worth already kept for tomorrow (D57), refused: what
            // was pasted is fine, so not on the field, and kept in the box; a note, not an error.
            const limit = limitNote(error);
            if (limit) return { note: limit };
          }
          return t("imports.couldntSend");
        }
      },
    },
    onSubmit: () => {
      // Empty for the next one; the new import shows in the queue, which starts polling.
      empty();
      if (existing.current) {
        showExisting(existing.current);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: importListQuery.queryKey });
      const job = sent.current;
      if (job) toastPinchingOrHeld(job, () => cancelImport(queryClient, job.id));
    },
  });

  // The examples go round only while the box is empty: typing stops them (WCAG's pause), and
  // they aren't shown then anyway.
  const example = useExample(useSelector(form.store, (state) => state.values.pasted === ""));

  // The box empty, with no message, and nothing typed waits (waiting.ts).
  function empty() {
    form.reset({ pasted: "" });
    setWaiting({ pasted: "" });
  }

  function showExisting(existing: DuplicateLink["existing"]) {
    const { id } = existing;
    if (existing.kind === "recipe") {
      toastAlreadySaved(existing.title, () => void navigate(`/recipes/${id}`));
    } else if (existing.status === "ready") {
      // The queue's own toast for it, by its id, saying the same: one, not two.
      const { title = "Your draft", lookAt = 0 } = existing;
      const review = () => void navigate(`/imports/${id}`);
      toastReady(id, title, review, lookAt > 0 ? thingsToLookAt(lookAt) : undefined);
    } else {
      toastAlreadyPinching();
    }
  }

  async function submit() {
    await form.handleSubmit();
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    // A message under the box: below 1024 px toasts sit under the header, over it, so one left
    // from before (a ready draft, say) would hide the message, or the text to fix (the launch
    // audit's help-11). A send that worked keeps them: an earlier send's Undo among them.
    if (
      (invalid || form.state.errorMap.onSubmit) &&
      !window.matchMedia("(min-width: 64rem)").matches
    ) {
      dismissAllToasts();
    }
    // Refused: focus goes back to the box, to fix it (ui-craft; as RecipeForm).
    invalid?.focus();
  }

  return (
    // relative: the line above the box is placed by the form, whose top is the box's (the label
    // and hint before it are out of the flow).
    <form
      ref={formRef}
      noValidate
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        // Not disabled while sending, so focus stays on the button (as Show more).
        if (form.state.isSubmitting || sendingPhotos) return;
        // Nothing typed, and photos waiting: they're what there is to send. An earlier "Paste a
        // link" goes: it was about the box, which isn't sent.
        if (form.state.values.pasted.trim() === "" && getWaiting().photos.length > 0) {
          empty();
          photosRef.current?.send();
          return;
        }
        void submit();
      }}
    >
      <form.Field name="pasted">
        {(field) => {
          const invalid = field.state.meta.errors.some((message) => typeof message === "string");
          return (
            <>
              {/* The placeholder is short and isn't read, so the label names the field and the
                  hint says what goes in it. */}
              <label htmlFor={id} className="sr-only">
                {t("imports.pasteLabel")}
              </label>
              <p id={hintId} className="sr-only">
                {t("imports.pasteHint")}
              </p>
              {/* What the box takes, once the user types and the placeholder's examples are gone
                  (the user's call, 2026-12-07). Above the box, out of the flow, so the centred
                  row doesn't move; one line (28 px with its margin), so with the box at the top it
                  stays inside main's 32 px over it, clear of the header's tabs, and it never takes
                  a tap. Hidden from screen readers, which read the hint above. Slightly tight
                  letters, so the Hebrew line fits at 360 px (the user's call). */}
              <p
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-x-0 bottom-full mb-2 truncate text-sm tracking-tight text-text-muted motion-safe:transition-opacity",
                  field.state.value === "" && "opacity-0",
                )}
              >
                {t("imports.worksWith")}
              </p>
              {/* shadcn's input group: the group draws the field's edge and focus ring, the
                  input inside has none. The sparkles are Pinch's mark, not a control. The room
                  for them (ps-6, plus the input's own px-3) is the group's: the input is
                  dir="auto", so its own padding would follow what's typed, not the page.
                  Left to right in Hebrew too, the user's call (design §16.4): the sparkles on
                  the left, the picture button and Pinch it on the right, as in English. */}
              <div
                dir="ltr"
                className="relative flex items-center rounded-control border border-input bg-card ps-6 has-[[aria-invalid=true]]:border-destructive has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring"
              >
                <Sparkles
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                {/* The placeholder is drawn over the box, not the input's own: half of it changes,
                    and that half comes in moving (the user's calls, 2026-12-07), which a
                    placeholder can't. Shown only while the box is empty; not read (the hint is). */}
                <div className="relative min-w-0 flex-1">
                  {field.state.value === "" && (
                    <span
                      aria-hidden="true"
                      lang="en"
                      className="pointer-events-none absolute inset-y-0 start-3 end-0 flex items-center overflow-hidden whitespace-pre text-muted-foreground"
                    >
                      {"Paste "}
                      <span key={example} className="min-w-0 truncate motion-safe:animate-word-in">
                        {example}
                      </span>
                    </span>
                  )}
                  <Input
                    ref={inputRef}
                    id={id}
                    name={field.name}
                    value={field.state.value}
                    // Empty, left to right, so the caret sits by the sparkles and the placeholder
                    // (in English in Hebrew too, as Pinch it: design §16.8, the user's call); typed
                    // in, it follows what's typed (Hebrew reads right to left), and says its
                    // language, as the editor's boxes do (§16.5).
                    dir={field.state.value === "" ? "ltr" : "auto"}
                    lang={field.state.value === "" ? "en" : contentLang(field.state.value)}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
                    enterKeyHint="send"
                    // The group shows focus and the edge. Important (!): the global focus ring is
                    // unlayered, so a plain utility can't remove it.
                    className="rounded-none border-0 bg-transparent outline-none!"
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      setWaiting({ pasted: event.target.value });
                    }}
                    onBlur={field.handleBlur}
                    // A recipe's text comes with its lines, which an input would drop, gluing
                    // "2 eggs" to "1 onion": they become " · " instead, at the caret.
                    onPaste={(event) => {
                      const text = event.clipboardData.getData("text");
                      if (!/[\r\n]/.test(text)) return;
                      event.preventDefault();
                      const box = event.currentTarget;
                      const end = box.value.length;
                      box.setRangeText(
                        oneLine(text),
                        box.selectionStart ?? end,
                        box.selectionEnd ?? end,
                        "end",
                      );
                      field.handleChange(box.value);
                      setWaiting({ pasted: box.value });
                    }}
                    onKeyDown={(event) => {
                      // Enter sends (the form's own), but not while an input method is composing
                      // a word: that Enter picks the word.
                      if (event.key === "Enter" && event.nativeEvent.isComposing) {
                        event.preventDefault();
                      }
                    }}
                  />
                </div>
                <PhotosDialog ref={photosRef} />
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <Button
                      type="submit"
                      aria-disabled={isSubmitting || sendingPhotos}
                      aria-busy={isSubmitting || sendingPhotos}
                      // Attached to the group's end edge, tight at the sides (px-3). min-w-26: as
                      // wide as Sending…, so the field doesn't shrink as it's sent (the launch
                      // audit's states-7); Hebrew's is shorter. On a phone only as wide as Pinch
                      // it (min-w-21, a few px over its words), so the field has the room: a
                      // spinner says Sending… there.
                      className="-my-px -me-px min-w-26 shrink-0 self-stretch rounded-s-none px-3 max-md:min-w-21"
                    >
                      {/* English in Hebrew too (§16.8, the user's call). */}
                      {isSubmitting || sendingPhotos ? (
                        <>
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-5 motion-safe:animate-spin md:hidden"
                          />
                          {/* The button's name on a phone too, for a screen reader. */}
                          <span className="max-md:sr-only">{t("imports.sending")}</span>
                        </>
                      ) : (
                        <span lang="en">Pinch it</span>
                      )}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
              {/* The messages' room is kept, two lines (a refusal is that long on a phone),
                  so one showing doesn't move the centred row (the launch audit's states-7).
                  flow-root: their top margin stays inside it. */}
              <div className="flow-root min-h-11">
                <FieldError errors={field.state.meta.errors} id={errorId} />
                <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
                  {(error) => (
                    <>
                      {typeof error === "string" && (
                        <p role="alert" className="mt-1 text-sm text-destructive">
                          {error}
                        </p>
                      )}
                      {/* A day's limit: said quietly (a status, muted), as nothing went
                          wrong. Always on the page, empty until then: a live region must be
                          there before its text, or screen readers may miss it (as
                          RecipeListPage's count). */}
                      <p role="status" className="text-sm text-text-muted not-empty:mt-1">
                        {isNote(error) && error.note}
                      </p>
                    </>
                  )}
                </form.Subscribe>
              </div>
            </>
          );
        }}
      </form.Field>
    </form>
  );
}

// The placeholder's changing half, after "Paste": what the box takes, one after another (the
// user's calls, 2026-12-07), in English in Hebrew too (design §16.8). The longest just fit a
// 360 px phone's box; a narrower one ends them with an ellipsis. The first is the one the box shows while it loads
// (LazyImportForm). With reduced motion, only the first: the hint says all of it.
const EXAMPLES = ["Instagram Reel", "YouTube Short", "TikTok Video", "Facebook Reel", "free text"];

function useExample(going: boolean) {
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!going || still) return;
    const timer = setInterval(() => {
      setIndex((index) => (index + 1) % EXAMPLES.length);
    }, 2000);
    return () => {
      clearInterval(timer);
    };
  }, [going, still]);
  return still ? EXAMPLES[0] : EXAMPLES[index];
}

// TanStack Form types a form's error as unknown, so this checks it (as FieldError does).
function isNote(error: unknown): error is { note: string } {
  return typeof error === "object" && error !== null && "note" in error;
}

// A pasted text's lines as one line: an input has no new lines. A middle dot, not a comma: a
// recipe's lines have commas of their own ("1 onion, chopped"), and the dot still reads as a
// break, to the user and to the model.
export function oneLine(text: string) {
  return text.trim().replace(/\s*[\r\n]+\s*/g, " · ");
}

// One box for both (design §14), so there's nothing to choose: a link is one word, and anything
// with a space or a new line in it is the recipe's text. A link from another site is still a
// link, and is refused as one.
function importInput(pasted: string) {
  return /\s/.test(pasted.trim())
    ? { type: "text" as const, text: pasted }
    : { type: "link" as const, url: pasted };
}
