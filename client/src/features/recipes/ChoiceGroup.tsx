import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

type ChoiceGroupProps<Value extends string> = {
  legend: string;
  // radio: one of them (Sort, Time); checkbox: any of them (Source, a facet's tags).
  type: "radio" | "checkbox";
  choices: { value: Value; label: string }[];
  selected: Value[];
  // A radio only ever turns on: picking another turns the first off.
  onChange: (value: Value, on: boolean) => void;
  // "chips" (the sheets), "list": a column of rows for a narrow panel (My recipes from 1024 px,
  // as in the wireframe), or "group": chips from 768 px and on a phone one smaller bar of joined
  // buttons, as shadcn's Button Group (All recipes' order and language, the user's call).
  look?: "chips" | "list" | "group";
  // After the choices, in their row: the editor's own tags end with the button that adds one.
  children?: ReactNode;
  // Read out, not shown: where the choices name themselves (All recipes' Popular and Newest).
  hideLegend?: boolean;
};

// The input is hidden in a chip, so the chip shows its state (the accent's soft tint, plan §6,
// and a ✓: not colour alone) and its focus ring, in the text colour so it shows on a filled chip
// too. relative keeps the hidden input inside its chip, so focusing it scrolls there. A list's
// row is the input and its label, 44 px tall for touch.
const chip =
  "group relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-fill px-4 text-sm hover:bg-border has-checked:bg-accent-soft has-checked:text-accent-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-text";

const looks = {
  chips: { values: "flex flex-wrap gap-2", label: chip, input: "sr-only" },
  // On a phone the buttons share their borders (each but the first drawn 1 px back over the one
  // before) and only the bar's ends are rounded. 36 px tall, the after: keeping the touch area
  // 44; the focused one on top, so its ring isn't under its neighbour. Both bars fit one row at
  // 360 px.
  group: {
    values: "flex flex-wrap gap-2 max-md:flex-nowrap max-md:gap-0",
    label: cn(
      chip,
      "max-md:min-h-9 max-md:rounded-none max-md:border max-md:border-border max-md:bg-background max-md:px-2.5",
      "max-md:not-first:-ms-px max-md:first:rounded-s-control max-md:last:rounded-e-control max-md:after:absolute max-md:after:-inset-y-1 max-md:after:inset-x-0 max-md:has-focus-visible:z-10",
    ),
    input: "sr-only",
  },
  list: {
    values: "grid",
    label: "flex min-h-11 cursor-pointer items-center gap-3 text-sm",
    input: "size-4 accent-primary",
  },
};

// A group of choices with a legend, each a real radio or checkbox, so Tab, the arrow keys, Space
// and screen readers work as usual; drawn as chips or as rows (design §14).
export function ChoiceGroup<Value extends string>({
  legend,
  type,
  choices,
  selected,
  onChange,
  look = "chips",
  children,
  hideLegend = false,
}: ChoiceGroupProps<Value>) {
  // The radios' name, so the browser makes them one group (one Tab stop, the arrow keys).
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "mb-2 text-sm font-semibold"}>{legend}</legend>
      <div className={looks[look].values}>
        {choices.map(({ value, label }) => (
          <label key={value} className={looks[look].label}>
            <input
              type={type}
              name={type === "radio" ? name : undefined}
              className={looks[look].input}
              checked={selected.includes(value)}
              onChange={(event) => {
                onChange(value, event.target.checked);
              }}
            />
            {look !== "list" && (
              <Check
                aria-hidden="true"
                className={cn(
                  "hidden size-4 group-has-checked:block",
                  // A phone's bar has no ✓, as a segmented control: the fill says it.
                  look === "group" && "max-md:group-has-checked:hidden",
                )}
              />
            )}
            {label}
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
}
