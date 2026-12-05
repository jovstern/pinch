import type { RecipeDraft } from "@pinch/shared";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { pageLanguage } from "../../i18n.ts";
import { ApiError } from "../../lib/api.ts";

type Props = {
  draft: RecipeDraft;
  // The original's language when the draft is a translation (the API's translatedFrom).
  translatedFrom?: string;
  translate: (to: string) => void;
  translating: boolean;
  error: Error | null;
  // Whether the form has changes, which the answer would replace.
  changed: boolean;
  // Mounted again by a translation (the form is keyed by the draft's language): take the focus.
  focusOnMount: boolean;
};

// In the draft's banner (design D56): a draft in another language than the page's is offered in
// the page's, its units converted; a translated one says so, with the way back. Nothing for a
// draft whose language isn't known (from before D56): the API can't translate it. The answer
// fills the form again, so with changes the first press asks, and the second replaces them.
export function TranslateDraft(props: Props) {
  const { draft, translatedFrom, translate, translating, error, changed, focusOnMount } = props;
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sentenceId = useId();
  // An effect: the focus is the DOM's. Its sentence, which describes it, says what happened.
  useEffect(() => {
    if (focusOnMount) button.current?.focus();
  }, [focusOnMount]);
  const page = pageLanguage();
  // The language's name in the page's language, for any code ("Spanish", "ספרדית").
  const nameOf = (code: string) =>
    new Intl.DisplayNames([page], { type: "language" }).of(code) ?? code;

  let sentence: string;
  let action: string;
  let to: string;
  if (translatedFrom) {
    sentence = t("editor.translatedFrom", { language: nameOf(translatedFrom) });
    action = t("editor.showOriginal");
    to = translatedFrom;
  } else if (draft.language && draft.language !== page) {
    sentence = t("editor.inLanguage", { language: nameOf(draft.language) });
    action = translating ? t("editor.translating") : t("editor.translate");
    to = page;
  } else {
    return null;
  }
  const confirming = asking && changed;

  return (
    <div className="text-sm">
      <p className="flex flex-wrap items-center gap-x-2">
        <span id={sentenceId}>{confirming ? t("editor.replacesChanges") : sentence}</span>
        {/* Pending keeps its look, with aria-busy, as every button's (design §14); as Go to
            first's, a link's look. */}
        <button
          ref={button}
          type="button"
          aria-busy={translating || undefined}
          aria-describedby={sentenceId}
          onClick={() => {
            if (translating) return;
            if (changed && !confirming) {
              setAsking(true);
              return;
            }
            setAsking(false);
            translate(to);
          }}
          className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline underline-offset-4"
        >
          {confirming ? t("editor.replaceThem") : action}
        </button>
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error instanceof ApiError && error.status === 429
            ? t("editor.translateLimit")
            : t("editor.couldntTranslate")}
        </p>
      )}
    </div>
  );
}
