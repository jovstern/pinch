import { isHeld, messages, type Import } from "@pinch/shared";
import { useQuery } from "@tanstack/react-query";
import i18next from "i18next";
import { Clock, CloudOff, TriangleAlert } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EmptyState } from "../../components/EmptyState.tsx";
import { RecipeFace } from "../../components/RecipeFace.tsx";
import { Thumbnail } from "../../components/Thumbnail.tsx";
import { TryAgainButton } from "../../components/TryAgainButton.tsx";
import { contentLang } from "../../lib/contentLang.ts";
import { useTryAgain } from "../../lib/useTryAgain.ts";
import { platformNames } from "../../lib/platformNames.ts";
import { serverMessage } from "../../lib/serverMessage.tsx";
import { countToLookAt } from "../../lib/thingsToLookAt.ts";
import { importListQuery } from "./importQueries.ts";

// A failed card's Retry and Dismiss load on their own, after the queue: in the entry they put the
// editor's first load over budget (docs/metrics/m08.md, Method note). Their row's height is kept
// meanwhile, so the cards under it don't move.
const ImportActions = lazy(async () => ({
  default: (await import("./ImportActions.tsx")).ImportActions,
}));

// The queue under the input (design §1, §4.2, §14): each link, text or screenshots being turned
// into a recipe, as a card with how far it has got and what can be done with it.
// After Retry or Dismiss, focusPasteBox moves focus to the paste box (the buttons are gone).
export function ImportList({ focusPasteBox }: { focusPasteBox: () => void }) {
  const { t } = useTranslation();
  const query = useQuery(importListQuery);
  const { data, isLoadingError, isFetching } = query;
  const tryAgain = useTryAgain(query);
  const imports = data?.items ?? [];
  // After Try again the queue keeps the error's height, so an emptier queue doesn't move the
  // centred paste box above it (design §14: "so it never jumps"; the launch audit's states-3).
  const queueRef = useRef<HTMLDivElement>(null);
  const [minHeight, setMinHeight] = useState<number>();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // mt-2: the paste box's messages have their room above it already (ImportForm).
  return (
    <div ref={queueRef} className="mt-2" style={{ minHeight }}>
      {/* The queue is the page's main content, so a failed load can be asked again (as the
          recipes), and it says so as every other error does, under the box, not across the
          page. Once the queue is back, focus goes to its heading, or to the box when it's
          empty. */}
      {(isLoadingError || tryAgain.asking) && (
        // Padding, not a margin: it counts in the height kept after Try again.
        <div className="pt-6">
          <EmptyState
            icon={CloudOff}
            as="h2"
            title={t("imports.couldntLoad")}
            subtitle={t("auth.checkAndTryAgain")}
            role="alert"
            action={
              <TryAgainButton
                retry={() => {
                  setMinHeight(queueRef.current?.offsetHeight);
                  tryAgain.retry();
                }}
                retrying={isFetching}
                focusLoaded={() => {
                  if (headingRef.current) headingRef.current.focus();
                  else focusPasteBox();
                }}
              />
            }
          />
        </div>
      )}
      {/*{data && imports.length === 0 && (*/}
      {/*  <div className="mt-12 text-center">*/}
      {/*    <h2 className="text-xl font-semibold">Nothing cooking yet</h2>*/}
      {/*    <p className="mt-2 text-muted-foreground">*/}
      {/*      Paste a link to an Instagram, Facebook, TikTok or YouTube video, and Pinch writes the recipe*/}
      {/*      down for you.*/}
      {/*    </p>*/}
      {/*  </div>*/}
      {/*)}*/}
      {imports.length > 0 && (
        <>
          {/* A label over the cards, not a title: the sans face, small. It is the list's
              heading too. */}
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mb-2 font-sans text-sm font-semibold text-muted-foreground"
          >
            {queueSummary(imports)}
          </h2>
          <ul className="grid gap-3">
            {imports.map((job, index) => (
              // min-w-0: a grid item is as wide as its content, and a link is one long line.
              <li
                key={job.id}
                className="flex min-w-0 gap-3 rounded-card border border-border bg-card p-3 md:items-center md:gap-4 md:p-4"
              >
                {/* The first cards' pictures are the page's largest thing on a phone, so they
                    don't wait to be found near the screen, as My recipes' first row
                    (docs/metrics/m08.md). */}
                <Picture job={job} eager={index < 2} />
                {/* Phone: the action under the words. From 768 px: at the end. */}
                <div className="min-w-0 flex-1 md:flex md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    {/* Names the card's buttons and link too (aria-describedby), so a screen
                        reader's list of them says which import each is for. The card is laid
                        out by the interface's direction, which reverses #113's dir="ltr" (kept
                        until the app was localised); the title and a pasted text keep their own
                        (dir="auto"), and a link reads left to right (design §16.5, D43); w-fit
                        keeps each at the card's start edge, by the status line. */}
                    <p
                      dir="auto"
                      lang={contentLang(title(job))}
                      id={`import-${job.id}`}
                      className="w-fit max-w-full font-semibold break-words"
                    >
                      {title(job)}
                    </p>
                    {/* One line: shared links carry long tracking codes, and a pasted text is
                        long. A link whole on hover; a text, up to 10,000 characters, isn't. */}
                    <p
                      dir={job.input.type === "link" ? "ltr" : "auto"}
                      lang={
                        job.input.type === "link" ? undefined : contentLang(inputText(job.input))
                      }
                      title={job.input.type === "link" ? job.input.url : undefined}
                      className="w-fit max-w-full truncate text-sm text-muted-foreground"
                    >
                      {inputText(job.input)}
                    </p>
                    <p className={`mt-1 text-sm ${statusColor(job)}`}>{statusText(job)}</p>
                  </div>
                  <Action job={job} focusPasteBox={focusPasteBox} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// The card's picture: the draft's when it has one; else what state it's in.
function Picture({ job, eager }: { job: Import; eager: boolean }) {
  if (job.thumbnail) {
    return (
      <Thumbnail
        src={`/api/imports/${job.id}/thumbnail`}
        size={job.thumbnail}
        shape="tile"
        eager={eager}
      />
    );
  }
  // Kept for tomorrow (D57): nothing went wrong, so not the alert.
  if (isHeld(job)) {
    return (
      <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-control bg-muted text-muted-foreground">
        <Clock aria-hidden="true" className="size-5" />
      </div>
    );
  }
  if (job.status === "failed" || job.stalled) {
    // The alert, not colour alone.
    return (
      <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-control bg-muted text-destructive">
        <TriangleAlert aria-hidden="true" className="size-5" />
      </div>
    );
  }
  // A text draft, a post without a picture, or one still cooking: the dish's emoji once the
  // draft has one, else the pot, with sparkles for a video (D25).
  return (
    <RecipeFace
      emoji={job.draft?.emoji}
      fromVideo={job.input.type === "link"}
      className="h-20 w-16 shrink-0 rounded-control text-3xl"
    />
  );
}

// Only a failed or stuck card has buttons (Retry, Dismiss). A ready one's "Ready to review" is
// its link (ReadyText), and one still cooking has none: its status line says what's happening.
function Action({ job, focusPasteBox }: { job: Import; focusPasteBox: () => void }) {
  if (job.status !== "failed" && !job.stalled) return null;
  return (
    <Suspense fallback={<div className="mt-2 h-11 md:mt-0" />}>
      <ImportActions job={job} focusPasteBox={focusPasteBox} />
    </Suspense>
  );
}

// "2 ready to review · 1 in progress · 1 failed · 1 for tomorrow" (design §14), leaving out
// what's none, each by its plural (§16.3). In progress is waiting or being worked on; a stalled
// one is counted as failed, as its card says it is stuck; one kept past the day's cap (D57) is
// for tomorrow, not failed.
function queueSummary(imports: Import[]) {
  const held = imports.filter(isHeld).length;
  const failed = imports.filter(
    (job) => (job.status === "failed" && !isHeld(job)) || job.stalled,
  ).length;
  const ready = imports.filter((job) => job.status === "ready").length;
  const inProgress = imports.length - failed - ready - held;
  return [
    ready > 0 && i18next.t("imports.ready", { count: ready }),
    inProgress > 0 && i18next.t("imports.inProgress", { count: inProgress }),
    failed > 0 && i18next.t("imports.failed", { count: failed }),
    held > 0 && i18next.t("imports.forTomorrow", { count: held }),
  ]
    .filter(Boolean)
    .join(" · ");
}

// Ready stands out: it's the one waiting for the user. Stuck is a problem, as failed. One being
// worked on (fetching, analyzing) shimmers (globals.css), as long as the worker has it; waiting
// in the queue, or to try again, nothing is working on it yet, so it stays still. w-fit: the
// band sweeps the words, not the card's whole width.
function statusColor(job: Import) {
  if (isHeld(job)) return "text-muted-foreground";
  if (job.stalled || job.status === "failed") return "text-destructive";
  if (job.status === "processing") return "w-fit shimmer";
  return job.status === "ready" ? "font-semibold text-primary" : "text-muted-foreground";
}

// The draft's title once there is one; until then what it was made from: a link (by its site),
// a post's text, pasted, or photos (design §1).
function title(job: Import) {
  if (job.draft) return job.draft.title;
  const input = job.input;
  if (input.type === "link") {
    return i18next.t("imports.platformLink", { platform: platformNames[input.platform] });
  }
  if (input.type === "text") return i18next.t("imports.pastedText");
  return i18next.t("imports.screenshots");
}

function inputText(input: Import["input"]) {
  if (input.type === "link") return input.url;
  if (input.type === "text") return input.text;
  return i18next.t("imports.images", { count: input.count });
}

// waiting → fetching → analyzing → ready to review, or why it failed (design §1).
function statusText(job: Import): ReactNode {
  // Not "working on it" forever when nothing is (§4.3).
  if (job.stalled) {
    return i18next.t("imports.stuck");
  }
  switch (job.status) {
    case "pending":
      // Back in the queue after a failed try (§4.3): when the site refused Pinch, minutes away
      // (§15.6), and said so, by the site's name.
      if (job.attempts === 0) return i18next.t("imports.waiting");
      if (job.error === messages.blocked && job.input.type === "link") {
        return i18next.t("imports.retryingBlocked", { site: platformNames[job.input.platform] });
      }
      return i18next.t("imports.retryingSoon");
    case "processing":
      if (job.step === "fetching") return <WorkingText step={i18next.t("imports.fetching")} />;
      if (job.step === "analyzing") return <WorkingText step={i18next.t("imports.analyzing")} />;
      return <WorkingText step={i18next.t("imports.working")} />;
    case "ready":
      return <ReadyText id={job.id} count={countToLookAt(job)} />;
    case "failed":
      return failureReason(job.error);
  }
}

// While the worker has it, the shimmering line shows the real step, then every 3 s one of the
// extra lines, shuffled, each once until all have shown, then shuffled again (never the same
// twice in a row); the step doesn't
// come back (the user's calls, 2026-12-03). A screen reader gets the step only: the extra line is
// hidden from it, the step kept beside it.
function WorkingText({ step }: { step: string }) {
  const { t } = useTranslation();
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    let order: string[] = [];
    let previous: string | undefined;
    const timer = setInterval(() => {
      if (order.length === 0) {
        order = shuffled(t("imports.workingLines", { returnObjects: true }));
        // A new round doesn't start with the line the last one ended on.
        if (order.at(-1) === previous) order.unshift(order.pop() as string);
      }
      previous = order.pop();
      setLine(previous ?? null);
    }, 3000);
    return () => {
      clearInterval(timer);
    };
  }, [t]);
  if (line === null) return step;
  return (
    <>
      <span aria-hidden="true">{line}</span>
      <span className="sr-only">{step}</span>
    </>
  );
}

// A copy in a random order (Fisher–Yates).
function shuffled<T>(items: readonly T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

// Why it failed: the worker's reason, kept in English, said in the page's language (design §16.7).
function failureReason(error: string | undefined): ReactNode {
  if (error === undefined) return i18next.t("imports.didntWork");
  return serverMessage(error);
}

// "Ready to review · ◆ 3 things to look at" (design §14): the ◆ is the editor's mark, in its
// colour; the words say it without either. "Ready to review" is the link to the review page,
// underlined, its touch area 44 px tall (the after:) around a line of text.
function ReadyText({ id, count }: { id: string; count: number }) {
  const { t } = useTranslation();
  const link = (
    <Link
      to={`/imports/${id}`}
      aria-describedby={`import-${id}`}
      className="relative underline underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
    >
      {t("imports.readyToReview")}
    </Link>
  );
  if (count === 0) return link;
  return (
    <>
      {link} ·{" "}
      <span className="font-normal text-muted-foreground">
        <span aria-hidden="true" className="text-check-mark">
          ◆
        </span>{" "}
        {t("imports.thingsToLookAt", { count })}
      </span>
    </>
  );
}
