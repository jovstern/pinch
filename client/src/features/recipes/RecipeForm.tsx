import {
  fieldErrors,
  RecipeInputSchema,
  type Recipe,
  type RecipeInput,
  type UncertainField,
} from "@pinch/shared";
import { revalidateLogic, useForm, useSelector } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "../../components/ui/Button.tsx";
import { ErrorBoundary } from "../../components/ErrorBoundary.tsx";
import { combobox, textarea } from "../../components/fieldBoxes.tsx";
import { InSentence } from "../../components/InSentence.tsx";
import { FieldError } from "../../components/FieldError.tsx";
import { TextField } from "../../components/TextField.tsx";
import { ApiError, holdSignOut } from "../../lib/api.ts";
import { contentLang } from "../../lib/contentLang.ts";
import { meQuery } from "../auth/authQueries.ts";
import { emptyIngredient, toInput, type RecipeFormValues } from "./recipeFormValues.ts";
import { editorColumns } from "./RecipeFormSkeleton.tsx";
import { RecipeSource } from "./RecipeSource.tsx";
import { RecipeTags } from "./RecipeTags.tsx";
import { forgetUnsaved, keepUnsaved, unsavedFor } from "./unsavedRecipe.ts";

// The question is its own chunk (Radix's AlertDialog), fetched on the press of Cancel or Discard,
// as DeleteRecipeDialog is: with Add tag's sheet, Radix's dialog was ~12 kB of the editor's
// first load, for a question most edits never ask (docs/metrics/m08.md). No busy cue on the
// button while it loads, as for Filters (FiltersButton).
const LeaveDialog = lazy(async () => ({
  default: (await import("./LeaveDialog.tsx")).LeaveDialog,
}));

// Log in to save is its own chunk too (Radix's Dialog, ~13 kB), fetched when Save finds the
// session ended, which most edits never do (docs/metrics/m11.md). Fetched as the editor opens,
// after its first load: an editor open for long may outlive a deploy (merges deploy, §15), which
// takes this build's chunks away, and a chunk missing reloads the page (main.tsx), edits and all.
// Its button by Save's message shows once it's here; if it won't load, the message stays without
// it, as LeaveDialog's.
const loadLogInToSave = () => import("../auth/LogInToSave.tsx");
const LogInToSave = lazy(async () => ({ default: (await loadLogInToSave()).LogInToSave }));

// The way out beside Save: Cancel, back to an address, or a draft's Discard, which deletes it.
type Leave =
  { kind: "cancel"; to: string } | { kind: "discard"; discard: () => void; discarding: boolean };

type RecipeFormProps = {
  defaultValues: RecipeFormValues;
  // Shown, not edited: the API keeps a recipe's source and picture (D20), and has no upload.
  source: Recipe["source"];
  picture?: ReactNode;
  // At the top of the left column: a draft's banner (Review). A function is given whether the
  // form has changes, so what it offers can ask before replacing them (TranslateDraft).
  intro?: ReactNode | ((changed: boolean) => ReactNode);
  // A draft's things to look at (design §14): only Review has them.
  uncertain?: UncertainField[];
  submitLabel: string;
  leave: Leave;
  // Sends the recipe; the page that owns the form decides where to go once it's saved.
  save: (input: RecipeInput) => Promise<unknown>;
};

// One editor for three jobs (design §14): writing a recipe, editing one, reviewing a draft. The
// pages give it what differs: the values, the source and picture, Save's label and the way out.
export function RecipeForm({
  defaultValues,
  source,
  picture,
  intro,
  uncertain = [],
  submitLabel,
  leave,
  save,
}: RecipeFormProps) {
  const { t } = useTranslation();
  // The marks still to look at, by field name, each with its reason. Changing a field clears
  // its mark (the form's listener below); removing a row moves the marks of the rows under it.
  const [marks, setMarks] = useState(() =>
    toFieldNames(Object.fromEntries(uncertain.map((mark) => [mark.path, mark.reason]))),
  );
  const marksId = useId();
  // The id of a marked field's note, which its box points to (aria-describedby).
  const markId = (name: string) => (marks[name] === undefined ? undefined : `${marksId}-${name}`);
  // The notes of a row's marked fields, under the row: a note under a narrow box (an amount,
  // Serves) would wrap a word to a line. ◆ and the words, not colour alone.
  const markNotes = (names: string[], className = "") =>
    names.map((name) => {
      const reason = marks[name];
      if (reason === undefined) return null;
      return (
        <p
          key={name}
          id={markId(name)}
          className={`flex gap-1.5 text-sm text-muted-foreground ${className}`}
        >
          <span aria-hidden="true" className="text-check-mark">
            ◆
          </span>
          <span className="sr-only">{t("editor.toLookAt")}</span>{" "}
          <span dir="auto" lang={contentLang(reason)}>
            {reason}
          </span>
        </p>
      );
    });
  const lookAtCount = Object.keys(marks).length;
  const formRef = useRef<HTMLFormElement>(null);
  // Where focus goes when the last row's ✕ takes itself away (any other row's ✕ stays, as the
  // row after it moves up under it).
  const addIngredientRef = useRef<HTMLButtonElement>(null);
  const addStepRef = useRef<HTMLButtonElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  // Back from a Google sign-in that Save's Log in started (LogInToSave): the values kept before
  // the trip, for this page and this account. They come back as changes (below), not saved: the
  // user presses Save, as with anything they've typed.
  const { pathname } = useLocation();
  const me = useQuery(meQuery).data;
  const [restored] = useState(() => unsavedFor(pathname, me?.id));
  // Save met an ended session: Log in goes by its message.
  const [signedOut, setSignedOut] = useState(false);
  const form = useForm({
    defaultValues,
    // Checked on the first Save, then on every change after it (TanStack's revalidateLogic):
    // the errors always describe the form as it is now, and clear as each one is fixed.
    validationLogic: revalidateLogic(),
    // A changed field has been looked at: its mark goes. (A list's own change, a row added or
    // removed, names the list, which has no mark.)
    listeners: {
      onChange: ({ fieldApi }: { fieldApi: { name: string } }) => {
        setMarks((current) => withoutMark(current, fieldApi.name));
      },
    },
    validators: {
      // With the API's own schema, so the messages are the ones the API would send (§8.1).
      onDynamic: ({ value }) => {
        const result = RecipeInputSchema.safeParse(toInput(value));
        return result.success ? undefined : { fields: toFieldNames(fieldErrors(result.error)) };
      },
      // Then the save itself, the last check: its 400 names fields the same way. It lives here,
      // not in onSubmit, because only a validator can put errors on fields.
      onSubmitAsync: async ({ value }) => {
        setSignedOut(false);
        try {
          await save(RecipeInputSchema.parse(toInput(value)));
          return null;
        } catch (error) {
          // A 400 without fields (a body the API couldn't read) has nothing to show on a field.
          if (error instanceof ApiError && error.status === 400 && hasKeys(error.fields)) {
            return { fields: toFieldNames(error.fields) };
          }
          // The session ended (it expired, or Log out in another tab): what's typed stays here,
          // and Log in by the message logs in on the page (launch audit edges-1).
          if (error instanceof ApiError && error.status === 401) {
            setSignedOut(true);
            return t("editor.signedOut");
          }
          // A plain message is an error for the whole form, not one field.
          return t("editor.couldntSave");
        }
      },
    },
  });

  // Anything typed, ticked, added or removed that isn't as it was when the form opened.
  const changed = useSelector(form.store, (state) => !state.isDefaultValue);
  // An effect: the browser's own "Leave site?" when the tab is closed or reloaded with changes.
  // Links inside the app don't ask: that needs a data router's useBlocker, and Pinch's router is
  // declarative (D21). Cancel and Discard ask instead (LeaveButton). Not on the way to Google
  // from Log in (kept): the form is kept for its return, so there's nothing to lose.
  const kept = useRef(false);
  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => {
      if (!kept.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => {
      window.removeEventListener("beforeunload", ask);
    };
  }, [changed]);
  // An effect too: with changes, an ended session doesn't send the user to Log in (lib/api.ts);
  // Save says it (below).
  useEffect(() => (changed ? holdSignOut() : undefined), [changed]);
  // Log in to save's chunk, while this build's is still on the server (above). An effect: it
  // starts a download, outside React; once.
  useEffect(() => {
    loadLogInToSave().catch(() => undefined);
  }, []);
  // An effect: the kept values are sessionStorage's. Over the page's, as changes (keeping the
  // page's as the defaults), so "Leave site?", Cancel's question and the sign-out hold all
  // keep them; taken once, so a later visit doesn't bring them back.
  const restore = useEffectEvent((values: RecipeFormValues) => {
    form.reset(values, { keepDefaultValues: true });
    forgetUnsaved();
  });
  useEffect(() => {
    if (restored) restore(restored);
  }, [restored]);

  async function submit() {
    await form.handleSubmit();
    // ui-craft: after a failed submit, focus moves to the first field to fix. React has drawn
    // the errors by now: handleSubmit resolves after the store update that shows them.
    formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      // Room at the bottom on a phone, so the pinned Save bar (its buttons, the lines above them
      // and the home bar) never covers the last step.
      className={`mt-4 grid gap-8 pb-[calc(10rem+env(safe-area-inset-bottom))] lg:pb-0 ${editorColumns}`}
    >
      {/* What you edit most, on the left from 1024 px; the rest beside it (design §14). In this
          order on a phone too, so the keyboard and the eye go the same way on every width. */}
      <div className="grid gap-8">
        {/* The picture first on a phone, as on the recipe's page; beside, in the right column,
            from 1024 px. */}
        {picture && <div className="lg:hidden">{picture}</div>}
        {intro && (
          <div className="grid gap-2">
            {typeof intro === "function" ? intro(changed) : intro}
            {lookAtCount > 0 && (
              <p className="flex flex-wrap items-center gap-x-2 text-sm">
                <span>
                  <span aria-hidden="true" className="text-check-mark">
                    ◆
                  </span>{" "}
                  {t("editor.lookAt", { count: lookAtCount })}
                </span>
                {/* As a link looks: it moves focus, as a skip link does. */}
                <button
                  type="button"
                  className="min-h-11 font-semibold text-accent-strong underline underline-offset-4"
                  onClick={() => {
                    formRef.current?.querySelector<HTMLElement>("[data-marked]")?.focus();
                  }}
                >
                  {t("editor.goToFirst")}
                </button>
              </p>
            )}
          </div>
        )}
        <div className="grid gap-1">
          <form.Field name="title">
            {(field) => (
              <TextField
                field={field}
                label={t("editor.title")}
                required
                placeholder={t("editor.titlePlaceholder")}
                markId={markId("title")}
              />
            )}
          </form.Field>
          {markNotes(["title"])}
        </div>
        <form.Field name="description">
          {(field) => (
            <TextField field={field} label={t("editor.description")} control={textarea} />
          )}
        </form.Field>

        <form.Field name="ingredients" mode="array">
          {(list) => (
            // More space between rows than inside one, where a row takes two lines (a phone).
            <fieldset className="grid gap-3 sm:gap-2">
              <legend className="mb-3 font-display text-xl font-semibold">
                {t("recipe.ingredients")}{" "}
                <span className="font-sans text-sm font-normal text-text-muted">
                  {t("editor.ingredientsNeeded")}
                </span>
              </legend>
              <FieldError errors={list.state.meta.errors} />
              {/* The columns' names, once over the rows (each box is named for screen readers
                  too). The note has its own line on a phone, named by its placeholder. */}
              <div aria-hidden="true" className={`${ingredientColumns} text-sm font-semibold`}>
                <span>{t("editor.amount")}</span>
                <span>{t("editor.unit")}</span>
                <span>{t("editor.ingredient")}</span>
                <span className="hidden sm:block">{t("editor.note")}</span>
              </div>
              {list.state.value.map((_, index) => {
                const position = String(index + 1);
                // TanStack Form types the name as `ingredients[${number}]`: the index must stay a
                // number, which this rule forbids in a template.
                // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
                const row = `ingredients[${index}]` as const;
                return (
                  // Rows have no id; the index is the row (TanStack Form names fields by it too).
                  // The recipe's own shape (design §6): amount · unit · name, and a note.
                  <fieldset key={index} className={ingredientColumns}>
                    <legend className="sr-only">{t("editor.ingredientRow", { position })}</legend>
                    {/* An example while the row has no name yet (Add ingredient, a new recipe),
                        as the title's; not in a recipe's own rows, where "g" in an empty unit
                        would mislead. Read here, not from the list: the list draws again only when
                        a row comes or goes, so its row's name would be stale once typed. */}
                    <form.Subscribe
                      selector={(state) => state.values.ingredients[index]?.name === ""}
                    >
                      {(example) => (
                        <>
                          <form.Field name={`${row}.quantity`}>
                            {(field) => (
                              <TextField
                                field={field}
                                label={t("editor.amount")}
                                hideLabel
                                placeholder={example ? "200" : undefined}
                                markId={markId(field.name)}
                              />
                            )}
                          </form.Field>
                          <form.Field name={`${row}.unit`}>
                            {(field) => (
                              <TextField
                                field={field}
                                label={t("editor.unit")}
                                hideLabel
                                placeholder={example ? t("editor.unitPlaceholder") : undefined}
                                markId={markId(field.name)}
                                control={combobox(
                                  t("editor.units", { returnObjects: true }),
                                  t("editor.unitSuggestions"),
                                )}
                              />
                            )}
                          </form.Field>
                          <form.Field name={`${row}.name`}>
                            {(field) => (
                              <TextField
                                field={field}
                                label={t("editor.ingredient")}
                                hideLabel
                                required
                                placeholder={
                                  example ? t("editor.ingredientPlaceholder") : undefined
                                }
                                markId={markId(field.name)}
                              />
                            )}
                          </form.Field>
                        </>
                      )}
                    </form.Subscribe>
                    <form.Field name={`${row}.note`}>
                      {(field) => (
                        <TextField
                          field={field}
                          label={t("editor.note")}
                          hideLabel
                          placeholder={t("editor.notePlaceholder")}
                          className="col-span-3 col-start-1 row-start-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto"
                        />
                      )}
                    </form.Field>
                    {/* A recipe needs an ingredient (§6), so the last row stays. */}
                    <RemoveButton
                      label={t("editor.removeIngredient", { position })}
                      disabled={list.state.value.length === 1}
                      onClick={() => {
                        const last = index === list.state.value.length - 1;
                        list.removeValue(index);
                        setMarks((current) => withoutRow(current, "ingredients", index));
                        if (last) addIngredientRef.current?.focus();
                      }}
                      className="col-start-4 row-start-1 sm:col-start-auto sm:row-start-auto"
                    />
                    {markNotes([`${row}.quantity`, `${row}.unit`, `${row}.name`], "col-span-full")}
                  </fieldset>
                );
              })}
              <AddButton
                ref={addIngredientRef}
                onClick={() => {
                  list.pushValue(emptyIngredient);
                }}
              >
                {t("editor.addIngredient")}
              </AddButton>
            </fieldset>
          )}
        </form.Field>

        <form.Field name="steps" mode="array">
          {(list) => (
            <fieldset className="grid gap-3">
              <legend className="mb-3 font-display text-xl font-semibold">
                {t("recipe.steps")}{" "}
                <span className="font-sans text-sm font-normal text-text-muted">
                  {t("editor.stepsNeeded")}
                </span>
              </legend>
              <FieldError errors={list.state.meta.errors} />
              {list.state.value.map((_, index) => {
                const position = String(index + 1);
                // As above: the index must stay a number.
                // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
                const step = `steps[${index}]` as const;
                return (
                  <div
                    key={index}
                    className="grid grid-cols-[1.5rem_minmax(0,1fr)_2.75rem] items-start gap-2"
                  >
                    {/* The number shows; the box's own label says it to screen readers. */}
                    <span aria-hidden="true" className="leading-11 font-semibold tabular-nums">
                      {position}
                    </span>
                    <form.Field name={step}>
                      {(field) => (
                        <TextField
                          field={field}
                          label={t("editor.step", { position })}
                          hideLabel
                          required
                          control={textarea}
                          markId={markId(field.name)}
                          placeholder={index === 0 ? t("editor.stepPlaceholder") : ""}
                        />
                      )}
                    </form.Field>
                    {/* As for ingredients. */}
                    <RemoveButton
                      label={t("editor.removeStep", { position })}
                      disabled={list.state.value.length === 1}
                      onClick={() => {
                        const last = index === list.state.value.length - 1;
                        list.removeValue(index);
                        setMarks((current) => withoutRow(current, "steps", index));
                        if (last) addStepRef.current?.focus();
                      }}
                    />
                    {markNotes([step], "col-start-2 col-span-2")}
                  </div>
                );
              })}
              <AddButton
                ref={addStepRef}
                onClick={() => {
                  list.pushValue("");
                }}
              >
                {t("editor.addStep")}
              </AddButton>
            </fieldset>
          )}
        </form.Field>
      </div>

      {/* In view as the left column scrolls, from 1024 px; it scrolls itself on a short screen,
          so Save is always within reach. No taller than the screen under the header, the page's
          padding and the breadcrumbs (10rem with a gap below, as FiltersPanel's 8rem), so it
          fits before the page has scrolled too: with a column of tags, Save was cut off at the
          window's bottom edge (launch audit states-11). Its scroll padding keeps a box tabbed to
          clear of the Save bar pinned over its bottom (below), as globals.css does on a phone. */}
      <div className="grid gap-6 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-10rem)] lg:scroll-pb-32 lg:overflow-y-auto lg:rounded-card lg:border lg:border-border lg:p-5">
        {picture && <div className="hidden lg:block">{picture}</div>}
        <p className="text-sm text-muted-foreground">
          {t("editor.source")} <RecipeSource source={source} />
        </p>
        <div className="grid grid-cols-3 gap-3">
          <form.Field name="servings">
            {(field) => (
              <TextField
                field={field}
                label={t("editor.serves")}
                inputMode="numeric"
                markId={markId("servings")}
              />
            )}
          </form.Field>
          <form.Field name="prepMinutes">
            {(field) => (
              <TextField
                field={field}
                label={t("editor.prepMinutes")}
                inputMode="numeric"
                markId={markId("prepMinutes")}
              />
            )}
          </form.Field>
          <form.Field name="cookMinutes">
            {(field) => (
              <TextField
                field={field}
                label={t("editor.cookMinutes")}
                inputMode="numeric"
                markId={markId("cookMinutes")}
              />
            )}
          </form.Field>
          {markNotes(["servings", "prepMinutes", "cookMinutes"], "col-span-3")}
        </div>
        <form.Field name="tags">
          {(field) => (
            <RecipeTags
              selected={field.state.value}
              onChange={field.handleChange}
              errors={field.state.meta.errors}
            />
          )}
        </form.Field>

        {/* The Save bar: pinned to the bottom on a phone, in thumb reach on any length of recipe,
            above the home bar where there is one. From 1024 px, pinned to the bottom of the
            column as it scrolls itself, over its padding edge to edge, so the tags pass under it
            (states-11): -bottom-5, as a scroll box holds what's pinned inside its padding. */}
        <div
          data-save-bar
          className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:sticky lg:-bottom-5 lg:-mx-5 lg:-mb-5 lg:px-5 lg:pb-5"
        >
          {/* As wide as a phone's from 768 px, where the whole width would be a long reach. The
              lines' space is their own (mb-2), not a grid gap: the count's line is there when
              empty too (below). */}
          <div className="grid md:mx-auto md:max-w-xl lg:max-w-none">
            <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
              {(error) =>
                typeof error === "string" && (
                  <p role="alert" className="mb-2 text-sm text-danger">
                    {error}
                    {/* The session ended (onSubmitAsync): log in here, on a phone too, where a
                        second tab is a long way round; once in, it saves, focus on Save. */}
                    {signedOut && me && (
                      <>
                        {" "}
                        <ErrorBoundary fallback={null}>
                          <Suspense>
                            <LogInToSave
                              saved={() => {
                                saveRef.current?.focus();
                                void submit();
                              }}
                              leaving={() => {
                                keepUnsaved(pathname, me.id, form.state.values);
                                kept.current = true;
                              }}
                            />
                          </Suspense>
                        </ErrorBoundary>
                      </>
                    )}
                  </p>
                )
              }
            </form.Subscribe>
            {/* Back from Google (above): said by Save, as it's still to be pressed. */}
            {restored && changed && (
              <p role="status" className="mb-2 text-sm text-text-muted">
                {t("editor.restored")}
              </p>
            )}
            {/* What's left to fix, by the button that needs it: the errors themselves may be far
                up the page. The one announcement of a failed Save, and of each fix after it: the
                fields' errors aren't alerts here (ErrorsCounted, LazyRecipeForm). Always on the
                page, only its text changing, so a screen reader hears it come (launch audit
                a11y-6). */}
            <form.Subscribe selector={(state) => countErrors(state.fieldMeta)}>
              {(count) => (
                <p role="status" className="text-sm text-danger not-empty:mb-2">
                  {count > 0 && t("editor.toFix", { count })}
                </p>
              )}
            </form.Subscribe>
            <form.Subscribe
              selector={(state) => ({
                isSubmitting: state.isSubmitting,
                title: state.values.title,
              })}
            >
              {({ isSubmitting, title }) => {
                // Saving and discarding a draft never run together: one or the other would find
                // it gone.
                const discarding = leave.kind === "discard" && leave.discarding;
                return (
                  <div className="flex gap-2">
                    <LeaveButton
                      leave={leave}
                      busy={isSubmitting || discarding}
                      title={title}
                      changed={changed}
                    />
                    <Button
                      ref={saveRef}
                      type="submit"
                      disabled={isSubmitting || discarding}
                      aria-busy={isSubmitting}
                      className="flex-1"
                    >
                      {isSubmitting ? t("editor.saving") : submitLabel}
                    </Button>
                  </div>
                );
              }}
            </form.Subscribe>
          </div>
        </div>
      </div>
    </form>
  );
}

type LeaveButtonProps = {
  leave: Leave;
  // Saving, or discarding already.
  busy: boolean;
  // The title as it is now, for the question.
  title: string;
  // Anything not as it was when the form opened.
  changed: boolean;
};

function LeaveButton({ leave, busy, title, changed }: LeaveButtonProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The question is open while it's on the page: closing takes it away.
  const [asking, setAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Without changes, Cancel just goes.
  if (leave.kind === "cancel" && !changed) {
    return (
      <Button asChild variant="outline" className="w-28">
        {/* replace, as after a save: Back never returns to the form. */}
        <Link to={leave.to} replace>
          {t("editor.cancel")}
        </Link>
      </Button>
    );
  }
  // With changes, Cancel asks first (design §14); a draft's Discard always does.
  const { button, ...question } =
    leave.kind === "cancel"
      ? {
          button: t("editor.cancel"),
          title: t("editor.discardChangesQuestion"),
          description: t("editor.changesWontBeSaved"),
          confirmLabel: t("editor.discardChanges"),
          keepLabel: t("editor.keepEditing"),
          onConfirm: () => {
            void navigate(leave.to, { replace: true });
          },
        }
      : {
          button: leave.discarding ? t("editor.discarding") : t("editor.discard"),
          title: t("editor.discardDraftQuestion"),
          // The title in its own <bdi> (design §16.5).
          description: title.trim() ? (
            <InSentence
              sentence={(text) => t("editor.titleWontBeSaved", { title: text })}
              text={title.trim()}
            />
          ) : (
            t("editor.wontBeSaved")
          ),
          confirmLabel: t("editor.discardDraft"),
          keepLabel: t("editor.keepReviewing"),
          onConfirm: leave.discard,
        };
  return (
    <>
      {/* Not disabled while busy, so focus stays on it (as Show more): it just doesn't open. */}
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        aria-disabled={busy}
        aria-busy={leave.kind === "discard" && leave.discarding}
        onClick={() => {
          if (!busy) setAsking(true);
        }}
        className="w-28"
      >
        {button}
      </Button>
      {/* A question that won't load (offline, a new deploy) just doesn't open: caught here, not
          by the page's ErrorBoundary, which would replace the form and what's typed in it. */}
      {asking && (
        <ErrorBoundary fallback={null}>
          <Suspense>
            <LeaveDialog
              {...question}
              onClose={() => {
                setAsking(false);
              }}
              focusOnClose={() => buttonRef.current?.focus()}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}

// An ingredient's row: amount, unit and name on one line with ✕, even at 360 px; the note under
// them on a phone, beside them from 640 px. The unit wider than the amount ("tablespoons" whole
// from 640 px; on a phone the amount, a few digits, gives it what room a 360 px row has).
const ingredientColumns =
  "grid grid-cols-[3.5rem_5.5rem_minmax(0,1fr)_2.75rem] items-start gap-1.5 sm:grid-cols-[4rem_6.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] sm:gap-2";

// ✕, named for screen readers by the row it removes.
function RemoveButton({
  label,
  className = "",
  ...props
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      className={`px-0 text-muted-foreground ${className}`}
      {...props}
    >
      <X aria-hidden="true" className="size-5" />
    </Button>
  );
}

type AddButtonProps = {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  children: ReactNode;
};

function AddButton({ ref, onClick, children }: AddButtonProps) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      onClick={onClick}
      className="-ms-3 justify-self-start"
    >
      <Plus aria-hidden="true" className="size-4" />
      {children}
    </Button>
  );
}

// How many fields show an error (a row's, a list's, a box's).
function countErrors(fieldMeta: Record<string, { errors: unknown[] } | undefined>) {
  return Object.values(fieldMeta).filter((meta) =>
    meta?.errors.some((message) => typeof message === "string"),
  ).length;
}

// The API names a field "ingredients.0.name"; TanStack Form names it "ingredients[0].name".
function toFieldNames(fields: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(fields).map(([path, message]) => [path.replace(/\.(\d+)/g, "[$1]"), message]),
  );
}

function hasKeys(fields: Record<string, string>) {
  return Object.keys(fields).length > 0;
}

// The marks, by field name, still to look at.
type Marks = Record<string, string>;

// The same marks, unless the field had one. The same object when it hadn't, so a keystroke in
// an unmarked field doesn't draw the form again.
function withoutMark(marks: Marks, name: string) {
  if (marks[name] === undefined) return marks;
  return Object.fromEntries(Object.entries(marks).filter(([marked]) => marked !== name));
}

// A row removed: its marks go, and each row under it moves up one, with its marks.
function withoutRow(marks: Marks, list: "ingredients" | "steps", removed: number) {
  const row = new RegExp(`^${list}\\[(\\d+)\\]`);
  return Object.fromEntries(
    Object.entries(marks).flatMap(([name, reason]) => {
      const index = Number(row.exec(name)?.[1] ?? -1);
      if (index === removed) return [];
      if (index < removed) return [[name, reason]];
      return [[name.replace(row, `${list}[${String(index - 1)}]`), reason]];
    }),
  );
}
