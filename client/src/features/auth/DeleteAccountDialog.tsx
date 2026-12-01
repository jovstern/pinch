import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "../../components/ui/AlertDialog.tsx";
import { Button } from "../../components/ui/Button.tsx";
import { loadPage } from "../../lib/loadPage.ts";
import { recipeCountQuery } from "../recipes/recipeQueries.ts";
import { deleteAccount } from "./authQueries.ts";

type DeleteAccountDialogProps = {
  onClose: () => void;
  // Where focus goes when it closes: the avatar, as DeleteRecipeDialog's ⋯ (the menu item that
  // had it is gone by then).
  focusOnClose: () => void;
};

// Delete account, from the avatar's menu (design §8.3, §14, D54). It says how many recipes go with
// the account (the My recipes tab's count, most often in the cache already; until it's in, "all
// your recipes"), and there is no Undo: everything is deleted at once.
export function DeleteAccountDialog({ onClose, focusOnClose }: DeleteAccountDialogProps) {
  const { t } = useTranslation();
  const count = useQuery(recipeCountQuery).data?.count;
  // Signed out, Log in, as a new page, as Log out (UserMenu): nothing of the account is kept.
  const deletion = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      loadPage("/login");
    },
  });
  return (
    <AlertDialog
      open
      onOpenChange={(opening) => {
        if (!opening) onClose();
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusOnClose();
        }}
      >
        <AlertDialogTitle className="text-lg font-semibold text-balance">
          {count === undefined
            ? t("account.deleteQuestionAll")
            : t("account.deleteQuestion", { count })}
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-pretty text-text-muted">
          {t("account.cantUndo")}
        </AlertDialogDescription>
        {deletion.isError && (
          <p role="alert" className="mt-3 text-danger">
            {t("account.couldntDelete")}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="secondary">{t("account.keepIt")}</Button>
          </AlertDialogCancel>
          {/* A plain button, as DeleteRecipeDialog's: it stays open until the delete is done or
              shows its error. Done, the page goes, so it never stops saying Deleting…. */}
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              deletion.mutate();
            }}
            disabled={deletion.isPending || deletion.isSuccess}
            aria-busy={deletion.isPending || deletion.isSuccess}
          >
            {deletion.isPending || deletion.isSuccess
              ? t("account.deleting")
              : t("account.deleteIt")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
