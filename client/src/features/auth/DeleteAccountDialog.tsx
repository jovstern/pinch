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
import { ApiError } from "../../lib/api.ts";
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
  // A 401 too: the session is gone (deleted from another tab, or a failure midway, which ends the
  // sessions first, design §8.3), and a retry here could never work; logged in again, the account,
  // if it's still there, can be deleted again. lib/api.ts leaves /api/auth/*'s 401s to their page.
  const deletion = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      loadPage("/login");
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) loadPage("/login");
    },
  });
  // Under way, or done and the page on its way: nothing can be undone, so the question can't be
  // closed meanwhile (a failure after it closed would go unsaid).
  const busy = deletion.isPending || deletion.isSuccess;
  return (
    <AlertDialog
      open
      onOpenChange={(opening) => {
        if (!opening) onClose();
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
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
            <Button variant="secondary" disabled={busy}>
              {t("account.keepIt")}
            </Button>
          </AlertDialogCancel>
          {/* A plain button, as DeleteRecipeDialog's: it stays open until the delete is done or
              shows its error. Done, the page goes, so it never stops saying Deleting…. */}
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              deletion.mutate();
            }}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? t("account.deleting") : t("account.deleteIt")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
