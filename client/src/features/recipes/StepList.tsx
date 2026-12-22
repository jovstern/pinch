import { contentLang } from "../../lib/contentLang.ts";
import { keepRangesTogether } from "./ranges.ts";

// A recipe's steps, named by their heading (labelledBy): a recipe's page and a post's preview.
// dir="auto" on the list (a recipe's steps are in one language): a Hebrew recipe's numbers sit on
// the right, with room for them (ps: padding on the side the text starts), and w-fit keeps the
// list under its heading, at the page's start edge.
export function StepList({ steps, labelledBy }: { steps: string[]; labelledBy: string }) {
  return (
    <ol
      aria-labelledby={labelledBy}
      dir="auto"
      lang={contentLang(steps.join(" "))}
      className="mt-3 grid w-fit max-w-prose list-decimal gap-3 ps-6"
    >
      {steps.map((step, index) => (
        <li key={index} className="ps-1 text-pretty">
          {keepRangesTogether(step)}
        </li>
      ))}
    </ol>
  );
}
