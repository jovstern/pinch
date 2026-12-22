import { Combobox } from "./ui/Combobox.tsx";
import { Textarea } from "./ui/Textarea.tsx";
import type { FieldBox } from "./TextField.tsx";

// TextField's boxes other than an input, for the recipe editor: in a file of their own, so a page
// with only inputs (Log in, Sign up) doesn't load them (docs/metrics/m11.md).

// Up to a limit, so a long pasted caption doesn't push the button below it far off the screen.
export function textarea(onChange: (value: string) => void) {
  return (box: FieldBox) => (
    <Textarea
      {...box}
      className={`max-h-80 ${box.className}`}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

// Suggestions under the box as you type (design §16.12), and the list's name for a screen
// reader; anything else typed is kept.
export function combobox(
  onChange: (value: string) => void,
  options: readonly string[],
  listLabel: string,
) {
  return (box: FieldBox) => (
    <Combobox {...box} options={options} listLabel={listLabel} onValueChange={onChange} />
  );
}
