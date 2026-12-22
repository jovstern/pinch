import { MapPinOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EmptyState } from "./EmptyState.tsx";
import { Button } from "./ui/Button.tsx";

type NotFoundPageProps = {
  // A page that knows what's missing says so, and leads back to where it was found: a post's
  // preview, to All recipes (design §14.1). Without, the app's Page not found, to My recipes.
  title?: string;
  line?: string;
  back?: { to: string; label: string };
};

export function NotFoundPage({ title, line, back }: NotFoundPageProps) {
  const { t } = useTranslation();
  const heading = title ?? t("frame.notFound");
  const { to, label } = back ?? { to: "/recipes", label: t("frame.backToRecipes") };
  return (
    <>
      <title>{`${heading} · Pinch`}</title>
      <EmptyState
        icon={MapPinOff}
        as="h1"
        title={heading}
        subtitle={line ?? t("frame.nothingHere")}
        action={
          <Button asChild>
            <Link to={to}>{label}</Link>
          </Button>
        }
      />
    </>
  );
}
