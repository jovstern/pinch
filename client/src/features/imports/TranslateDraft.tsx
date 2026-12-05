import type { RecipeDraft } from "@pinch/shared";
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
};

// In the draft's banner (design D56): a draft in another language than the page's is offered in
// the page's, its units converted; a translated one says so, with the way back. Nothing for a
// draft whose language isn't known (from before D56): the API can't translate it. A translation
// replaces what's in the form, so it's offered here, at the top, before anything is typed.
export function TranslateDraft({ draft, translatedFrom, translate, translating, error }: Props) {
  const { t } = useTranslation();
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

  return (
    <div className="text-sm">
      <p className="flex flex-wrap items-center gap-x-2">
        {sentence}
        {/* Pending keeps its look, with aria-busy, as every button's (design §14). */}
        <button
          type="button"
          aria-busy={translating || undefined}
          onClick={() => {
            if (!translating) translate(to);
          }}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          {action}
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
