import { Skeleton } from "../../components/ui/Skeleton.tsx";

// The editor's two columns from 1024 px (design §14), here so the form and its skeleton share
// them: what you edit, at most 48rem wide in a recipe's width (launch audit visual-8), and the
// column with Save at the far edge.
export const editorColumns =
  "lg:grid-cols-[minmax(0,48rem)_22rem] lg:items-start lg:justify-between lg:gap-12";

// While Edit or Review loads its recipe, or any editor its form's chunk: the form's shape (as
// RecipeForm: the title, the description, the ingredients' column names and three rows; from
// 1024 px the details and tags beside them; and the Save bar where Save will be), so the form
// takes its place without a jump (launch audit states-5). As RecipeSkeleton, `label` is said once
// for screen readers and the shapes are hidden; `breadcrumbs` while the page doesn't know its
// own yet, and `intro` for a draft's banner (Review).
export function RecipeFormSkeleton({
  label,
  breadcrumbs = false,
  intro = false,
}: {
  label: string;
  breadcrumbs?: boolean;
  intro?: boolean;
}) {
  return (
    <>
      <p className="sr-only">{label}</p>
      <div aria-hidden="true">
        {/* Padding, not a margin: the breadcrumbs' 44 px row, which a margin would share with
            the form's below it. */}
        {breadcrumbs && (
          <div className="py-3">
            <Skeleton className="h-5 w-48" />
          </div>
        )}
        <div className={`mt-4 grid gap-8 ${editorColumns}`}>
          <div className="grid gap-8">
            {intro && <Skeleton className="h-20 rounded-card" />}
            <Field />
            <Field box="h-24" />
            <div className="grid gap-3 sm:gap-2">
              <Skeleton className="mb-3 h-7 w-32" />
              <Skeleton className="h-5 w-1/2" />
              {[1, 2, 3].map((row) => (
                <Skeleton key={row} className="h-11" />
              ))}
            </div>
          </div>
          <div className="grid gap-6 lg:rounded-card lg:border lg:border-border lg:p-5">
            <div className="hidden gap-6 lg:grid">
              <Skeleton className="h-5 w-40" />
              <div className="grid grid-cols-3 gap-3">
                <Field />
                <Field />
                <Field />
              </div>
              <Field box="h-20" />
            </div>
            {/* The Save bar: pinned to the bottom on a phone, as the form's. */}
            <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:p-0">
              <div className="flex gap-2 md:mx-auto md:max-w-xl lg:max-w-none">
                <Skeleton className="h-11 w-28" />
                <Skeleton className="h-11 flex-1" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// A label and its box.
function Field({ box = "h-11" }: { box?: string }) {
  return (
    <div>
      <Skeleton className="mb-1 h-5 w-20 max-w-full" />
      <Skeleton className={box} />
    </div>
  );
}
