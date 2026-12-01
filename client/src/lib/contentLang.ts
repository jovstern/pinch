// The language of text a user or a post wrote, for its `lang` beside its dir="auto" (design
// §16.5, WCAG 3.1.2): a screen reader then reads a Hebrew title in the English interface with its
// Hebrew voice, and the reverse. Read as dir="auto" reads the direction, by the first letter, so
// the voice and the direction agree: "Instant Pot ב…" is English, "500 גרם" Hebrew. Pinch speaks
// only these two (D39); no letter at all ("2 × 3") is English, as dir="auto" is left to right.
export function contentLang(text: string): "en" | "he" {
  return /^[^\p{L}]*\p{Script=Hebrew}/u.test(text) ? "he" : "en";
}
