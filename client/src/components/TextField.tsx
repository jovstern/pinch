import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { contentLang } from "../lib/contentLang.ts";
import { FieldError } from "./FieldError.tsx";
import { Input } from "./ui/Input.tsx";

// What TextField needs from a TanStack Form field, so it fits any text field of any form.
type TextFieldApi = {
  name: string;
  state: { value: string; meta: { errors: unknown[] } };
  handleChange: (value: string) => void;
  handleBlur: () => void;
};

type TextFieldProps = {
  field: TextFieldApi;
  label: string;
  // For a row of boxes under column names (a recipe's ingredients): read, not shown.
  hideLabel?: boolean;
  // Said by the label, in words, and to a screen reader (WCAG 3.3.2, design §14).
  required?: boolean;
  // An example, not instructions: the label says what goes in.
  placeholder?: string;
  // "numeric" for numbers: a text input with the number keyboard, so nothing typed is lost.
  inputMode?: "numeric";
  // For Log in and Sign up: the keyboard, hidden typing, and what the browser may fill in.
  type?: "email" | "password";
  autoComplete?: string;
  // Always shown under the input, and read with it.
  hint?: string;
  // A draft's "thing to look at" (design §14): the id of its note, which the form shows under
  // the field's row. The box is dashed while it's marked, and read with the note.
  markId?: string;
  // The box, when it isn't an input: a textarea or a combobox (fieldBoxes.tsx), given what ties
  // it to the label, the hint and the error. Passed in, not chosen here, so Log in's and Sign
  // up's fields don't load the editor's boxes (docs/metrics/m11.md).
  control?: (box: FieldBox) => ReactNode;
  className?: string;
};

// What a field's box takes from TextField: its id, value, direction, language and description,
// and what to tell the form as it changes.
export type FieldBox = {
  id: string;
  name: string;
  value: string;
  placeholder?: string;
  dir?: "auto" | "ltr";
  lang?: string;
  onBlur: () => void;
  onValueChange: (value: string) => void;
  "aria-required"?: true;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
  "data-marked"?: true;
  className: string;
};

// A label, its input and its error, tied together (react-vite.md): the label names the input,
// and the error is announced and linked to it.
export function TextField({
  field,
  label,
  hideLabel,
  required,
  placeholder,
  inputMode,
  type,
  autoComplete,
  hint,
  markId,
  control,
  className = "",
}: TextFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const invalid = field.state.meta.errors.some((message) => typeof message === "string");
  const describedBy = [];
  if (hint && !invalid) describedBy.push(hintId);
  if (markId) describedBy.push(markId);
  if (invalid) describedBy.push(errorId);
  // A user's own words: not an email, a number or an empty box.
  const ownDirection = type !== "email" && inputMode !== "numeric" && field.state.value !== "";
  // A dashed edge, not colour alone; red still wins when the field is invalid.
  const marked = markId ? "border-2 border-dashed border-check-mark" : "";
  const box: FieldBox = {
    id,
    name: field.name,
    value: field.state.value,
    placeholder,
    // Hebrew reads right to left, English left to right: each box follows what's typed in it. An
    // email is always left to right, in either language (D43, design §16.5). An empty box, and a
    // number's, take the page's direction: Chrome reads an empty dir="auto" as left to right, which
    // put Hebrew's examples and caret at the left (§16.4).
    dir: ownDirection ? "auto" : type === "email" ? "ltr" : undefined,
    // And the language of what's typed, where it has its own direction, so a screen reader reads
    // it in that language's voice; the label is its own element, in the page's (§16.5).
    lang: ownDirection ? contentLang(field.state.value) : undefined,
    onBlur: field.handleBlur,
    onValueChange: field.handleChange,
    "aria-required": required ? true : undefined,
    "aria-invalid": invalid,
    "aria-describedby": describedBy.length > 0 ? describedBy.join(" ") : undefined,
    // The form's "Go to the first" finds marked boxes by it.
    "data-marked": markId ? true : undefined,
    className: marked,
  };

  return (
    <div className={className}>
      <div className={hideLabel ? "sr-only" : "mb-1 flex items-baseline gap-1 text-sm"}>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {/* Beside the label, not in it: aria-required already says it to a screen reader. */}
        {required && !hideLabel && (
          <span aria-hidden="true" className="text-text-muted">
            {t("frame.required")}
          </span>
        )}
      </div>
      {control ? (
        control(box)
      ) : (
        <Input inputMode={inputMode} type={type} autoComplete={autoComplete} {...inputProps(box)} />
      )}
      {/* Not beside an error: the error says it again ("Use at least 8 characters."). */}
      {hint && !invalid && (
        <p id={hintId} className="mt-1 text-sm text-text-muted">
          {hint}
        </p>
      )}
      <FieldError errors={field.state.meta.errors} id={errorId} />
    </div>
  );
}

// A box's props for an input or a textarea, whose change is an event, not a value.
export function inputProps({ onValueChange, ...box }: FieldBox) {
  return {
    ...box,
    onChange: (event: { target: { value: string } }) => {
      onValueChange(event.target.value);
    },
  };
}
