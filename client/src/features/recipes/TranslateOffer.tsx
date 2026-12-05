import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { pageLanguage } from "../../i18n.ts";
import { ApiError } from "../../lib/api.ts";
import { cn } from "../../lib/cn.ts";
import { languageName as nameOf } from "../../lib/languageName.ts";

type Props = {
  // The language the text is in, when it's known.
  language?: string;
  // The original's language when the text is a translation (the API's translatedFrom).
  translatedFrom?: string;
  translate: (to: string) => void;
  translating: boolean;
  error: Error | null;
  // Whether a form has changes, which the answer would replace (a draft's review).
  changed?: boolean;
  // Mounted again by a translation (a draft's form is keyed by its language): take the focus.
  focusOnMount?: boolean;
};

// A draft's or a recipe's offer (design D56): a text in another language than the page's is
// offered in the page's, its units converted; a translated one says so, with the way back.
// Nothing for a draft whose language isn't known (from before D56): the API can't translate it.
// On a review the answer fills the form again, so with changes the first press asks, and the
// second replaces them. While Gemini works, the button says so with the working status's sweep.
export function TranslateOffer(props: Props) {
  const { language, translatedFrom, translate, translating, error } = props;
  const { changed = false, focusOnMount = false } = props;
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sentenceId = useId();
  // An effect: the focus is the DOM's. Its sentence, which describes it, says what happened.
  useEffect(() => {
    if (focusOnMount) button.current?.focus();
  }, [focusOnMount]);
  const page = pageLanguage();

  let sentence: string;
  let action: string;
  let to: string;
  if (translatedFrom) {
    sentence = t("editor.translatedFrom", { language: nameOf(translatedFrom) });
    action = t("editor.showOriginal");
    to = translatedFrom;
  } else if (language && language !== page) {
    sentence = t("editor.inLanguage", { language: nameOf(language) });
    action = t("editor.translate");
    to = page;
  } else {
    return null;
  }
  const confirming = asking && changed;
  // Gemini works only on the way to the page's language; going back is the kept text.
  const sweeping = translating && to === page;

  return (
    // On paper, only that it was translated (D49): an offer can't be pressed there.
    <div className={cn("text-sm", !translatedFrom && "print:hidden")}>
      <p className="flex flex-wrap items-center gap-x-2">
        <span id={sentenceId}>{confirming ? t("editor.replacesChanges") : sentence}</span>
        {/* As Go to first's, a link's look; with aria-busy while Gemini works, its words the
            working status's, in its sweep (globals.css). Not on paper (D49). */}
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
          className={cn(
            "inline-flex min-h-11 items-center font-semibold text-accent-strong print:hidden",
            // A parent's underline can't be taken off its child: none on the sweep.
            !sweeping && "underline underline-offset-4",
          )}
        >
          {sweeping ? (
            <span className="shimmer">{t("editor.translating")}</span>
          ) : confirming ? (
            t("editor.replaceThem")
          ) : (
            action
          )}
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
