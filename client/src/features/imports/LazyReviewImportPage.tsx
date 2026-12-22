import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { RecipeFormSkeleton } from "../recipes/RecipeFormSkeleton.tsx";

// A draft's review is its own chunk, fetched when it opens, as cook mode is: with its picture
// picker and translation it was 2.7 kB of every page's first load (docs/metrics/m11.md). Its
// skeleton meanwhile is the one it shows while the draft loads.
const ReviewImportPage = lazy(async () => ({
  default: (await import("./ReviewImportPage.tsx")).ReviewImportPage,
}));

export function LazyReviewImportPage() {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<RecipeFormSkeleton label={t("recipe.loading")} breadcrumbs intro />}>
      <ReviewImportPage />
    </Suspense>
  );
}
