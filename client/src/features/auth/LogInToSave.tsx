import { fieldErrors, LoginInputSchema, type Me } from "@pinch/shared";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { ErrorsCounted } from "../../components/FieldError.tsx";
import { InSentence } from "../../components/InSentence.tsx";
import { TextField } from "../../components/TextField.tsx";
import { Button } from "../../components/ui/Button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/Dialog.tsx";
import { GoogleButton } from "./GoogleButton.tsx";
import { logIn, meQuery } from "./authQueries.ts";
import { SubmitAlert } from "./SubmitAlert.tsx";
import { submitError } from "./submitError.ts";

// Log in without leaving a recipe form whose Save found the session ended (design §8.3, launch
// audit edges-1): a phone has no handy second tab. A Log in button by Save's message opens this:
// the same account (its email is the one the page was signed in with, so only the password is
// asked), and once in, the form saves (saved). Google is a trip there and back, which reloads the
// page, so the form is kept first (leaving) and its page takes it back (RecipeForm).
export function LogInToSave({ saved, leaving }: { saved: () => void; leaving: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  // Still the user who was signed in: an ended session isn't acted on while the form has
  // changes (lib/api.ts), so the cache keeps them.
  const me = useQuery(meQuery).data;
  const [open, setOpen] = useState(false);
  // Logged in: focus goes where saved puts it (Save), not back to this button, which goes with
  // the message.
  const loggedIn = useRef(false);
  const form = useForm({
    defaultValues: { email: me?.email ?? "", password: "" },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: ({ value }) => {
        const result = LoginInputSchema.safeParse(value);
        return result.success ? undefined : { fields: fieldErrors(result.error) };
      },
      onSubmitAsync: async ({ value }) => {
        try {
          const signedIn: Me = await logIn(LoginInputSchema.parse(value));
          // The same account, with a new session: nothing else changes, so no new page (Log in's
          // loadPage would lose the form).
          queryClient.setQueryData(meQuery.queryKey, signedIn);
          loggedIn.current = true;
          setOpen(false);
          saved();
          return null;
        } catch (error) {
          return submitError(error);
        }
      },
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!form.state.isSubmitting) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        {/* Kept whole: "Log in" never breaks over two lines (as SubmitAlert's). A word in a line
            of text, so its after: gives it a 44 px touch area. */}
        <Button
          type="button"
          variant="link"
          className="relative min-h-0 px-0 whitespace-nowrap after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']"
        >
          {t("auth.logIn")}
        </Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (loggedIn.current) event.preventDefault();
        }}
      >
        <DialogTitle className="pe-8 text-lg font-semibold">{t("auth.logInToSave")}</DialogTitle>
        <DialogDescription className="mt-2 text-sm text-pretty text-text-muted">
          {/* The email in its own direction, in a Hebrew sentence too (design §16.5). */}
          <InSentence
            sentence={(email) => t("auth.logInToSaveWhy", { email })}
            text={me?.email ?? ""}
          />
        </DialogDescription>
        {/* Its own form, outside the recipe's in the DOM (the dialog is portalled), so Enter here
            logs in and doesn't save the recipe. */}
        <form
          noValidate
          className="mt-4 grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (form.state.isSubmitting) return;
            void form.handleSubmit();
          }}
        >
          {/* The account's email, for the browser's saved passwords: not asked, as it's this
              account's (above). */}
          <input type="hidden" name="email" autoComplete="username" value={me?.email ?? ""} />
          {/* Inside the editor, whose errors are counted by Save (FieldError); this form has no
              count, so its error is an alert. */}
          <ErrorsCounted value={false}>
            <form.Field name="password">
              {(field) => (
                <TextField
                  field={field}
                  label={t("auth.password")}
                  required
                  type="password"
                  autoComplete="current-password"
                />
              )}
            </form.Field>
          </ErrorsCounted>
          <form.Subscribe
            selector={(state) => (state.isSubmitting ? undefined : state.errorMap.onSubmit)}
          >
            {(error) => <SubmitAlert error={error} />}
          </form.Subscribe>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" aria-disabled={isSubmitting} aria-busy={isSubmitting}>
                {isSubmitting ? t("auth.loggingIn") : t("auth.logInAndSave")}
              </Button>
            )}
          </form.Subscribe>
          <GoogleButton next={pathname} leaving={leaving} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
