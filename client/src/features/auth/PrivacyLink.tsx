import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../components/ui/Button.tsx";

// Under Log in's and Sign up's card, before the language switch (design §14, D55): the privacy
// page, for a stranger deciding whether to sign up. As quiet as the switch beside it.
export function PrivacyLink() {
  const { t } = useTranslation();
  return (
    <Button asChild variant="link" className="font-normal text-text-muted">
      <Link to="/privacy">{t("auth.privacy")}</Link>
    </Button>
  );
}
