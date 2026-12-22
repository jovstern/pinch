import type { Ref } from "react";

// A tab page's title and a line under it saying what the page is for (My recipes, All recipes),
// and after the title, muted, how many there are when the page knows (My recipes – 12). The h1 takes the page's heading ref and tabIndex -1, so focus can land on it
// (useHeadingFocus). Smaller than an inner page's title: the tab already names the page.
export function PageTitle({
  title,
  count,
  subtitle,
  headingRef,
}: {
  title: string;
  count?: number;
  subtitle: string;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="mb-6">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-balance">
        {title}
        {count !== undefined && (
          <>
            {" "}
            <span className="font-normal text-muted-foreground tabular-nums">– {count}</span>
          </>
        )}
      </h1>
      <p className="mt-1 text-pretty text-muted-foreground">{subtitle}</p>
    </div>
  );
}
