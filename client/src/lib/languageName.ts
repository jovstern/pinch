import { pageLanguage } from "../i18n.ts";

// A language's name in the page's language, for any code: "Spanish", "ספרדית" (design D56). The
// browser's own names, so no list of ours to keep; an unknown code comes back as it is.
export function languageName(code: string) {
  return new Intl.DisplayNames([pageLanguage()], { type: "language" }).of(code) ?? code;
}
