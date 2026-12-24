import { PageHeading } from "./PageHeading.tsx";

// A tab page's title and a line under it saying what the page is for (My recipes, All recipes),
// and after the title, muted, how many there are when the page knows (My recipes – 12).
// Smaller than an inner page's title: the tab already names the page.
export function PageTitle({
  title,
  count,
  subtitle,
}: {
  title: string;
  count?: number;
  subtitle: string;
}) {
  return (
    <div className="mb-6">
      <PageHeading className="text-2xl font-bold tracking-tight text-balance">
        {title}
        {count !== undefined && (
          <>
            {" "}
            <span className="font-normal text-muted-foreground tabular-nums">– {count}</span>
          </>
        )}
      </PageHeading>
      <p className="mt-1 text-pretty text-muted-foreground">{subtitle}</p>
    </div>
  );
}
