export const meta = {
  name: "launch-audit",
  description:
    "Pre-launch UX/UI audit of the running app: 7 lenses drive it in a browser, each finding re-checked, one report",
  whenToUse:
    "Before going online and before each deploy: a whole-product review (copy and language, states, help, visual, flows, accessibility, edge cases) of a running Pinch, in English and Hebrew, light and dark, phone to desktop. Needs the app running and one account per lens (args).",
  phases: [
    { title: "Audit", detail: "7 lenses, each in its own account, drive the app with Playwright" },
    { title: "Verify", detail: "each lens's must and should findings re-checked in the app" },
    { title: "Report", detail: "one report, deduplicated, in docs/ux/" },
  ],
};

// args: { url, password, accounts: { <lens>: email }, outDir, report, date }
// e.g. { url: "http://localhost:4183", password: "…", accounts: { copy: "audit-copy@example.com", … },
//        outDir: ".metrics/audit", report: "docs/ux/launch-audit.md", date: "2026-11-30" }
const a = args ?? {};
const url = a.url ?? "http://localhost:4183";
const outDir = a.outDir ?? ".metrics/audit";
const report = a.report ?? "docs/ux/launch-audit.md";

const BRIEF = `You are auditing Pinch, a recipe app, before it goes online. It is running at ${url}
(the production build; /api is proxied to its API; the import worker uses the fake extractor, so a
pasted Instagram/YouTube/Facebook link becomes a fake draft in a few seconds).

Read first: .claude/skills/ui-craft/SKILL.md (the bar), docs/system-design.md §14 (every screen, its
states and copy) and §16 (English and Hebrew, right to left, which words stay English: §16.8),
docs/ux/plan.md (the personas and the proposals already decided; don't re-propose a decided one).

How to work:
- Drive the app with Playwright from small Node scripts (import { chromium, webkit, devices } from
  "@playwright/test"), run from the repo root. Keep scripts and screenshots under ${outDir}/<your
  lens>/ (git-ignored). Look at every screenshot you take yourself.
- Your account: the email given below, password "${a.password ?? ""}". Log in through the page or
  POST ${url}/api/auth/login {email,password}. Use only your account. Language: the avatar's menu,
  or PATCH /api/auth/me {"language":"he"|"en"}. Theme: the avatar's menu.
- Widths: 360, 768 and 1440 px; English and Hebrew; light and dark, where your lens needs them.
- Trigger failures with page.route (abort, 500, 503, 429 {"error":{"code":"daily_limit"}}, a delay),
  never by exhausting the real limits: the daily and global caps are shared by every lens.
- Don't change any file outside ${outDir}/, don't touch any other database, don't commit.
- Report only what you saw in the app or read in the code, with a screenshot path where it shows.
  Severity: "must" (broken, inaccessible, misleading, loses data, looks unfinished), "should"
  (polish a careful user would notice), "nice" (ideas). Each fix is concrete (the words, the class,
  the behaviour), and names the file when you know it.
- Also list what your lens did NOT get to cover, honestly.`;

const LENSES = [
  {
    key: "copy",
    title: "Words and language",
    prompt: `Lens: WORDS AND LANGUAGE CONSISTENCY.
Read every string: client/src/locales/en.ts and he.ts, shared/src/messages.ts and the Hebrew it is
said in, the toasts (client/src/lib/toasts.tsx, useImportToasts: English by design, D46), titles,
alt texts, aria-labels in the components. Then see them rendered, in both languages.
- Build a glossary: each thing the app names (recipe, draft, import, pinch, photo / picture / image /
  screenshot, source, tag, servings…) and every word used for it. Flag one thing with two names,
  in either language, and say which word should win.
- Tone and form: sentence case everywhere; the same punctuation (… not ..., quotes, the em dash);
  buttons as verbs; errors that say what happened and what to do; Hebrew in one register (the
  infinitive form the app uses, gender-neutral), natural Hebrew rather than translated English.
- English left on a Hebrew page that §16.8 doesn't allow, Hebrew strings that are missing or
  longer than their place (cut, wrapping badly), numbers, units and dates formatted per language.`,
  },
  {
    key: "states",
    title: "States",
    prompt: `Lens: STATES. For every screen in §14 (Add recipe with its queue, a draft's review, My
recipes with search and filters, a recipe, cook mode, Write a recipe / edit, All recipes, Log in,
Sign up, the 404, a recipe or import that doesn't exist): its loading state (delay the API), empty
state, error state (500 / network down) and its retry, offline, the daily-limit 429, a slow phone
network, very long content (a 120-character title, 40 ingredients, a Hebrew and English mix, many
tags), and many items (fill the queue, many recipes). Every import status on its card (waiting,
fetching, reading, ready, failed, stalled). Is each state there, clear, consistent with the others,
without layout jumps, and does each offer the next step?`,
  },
  {
    key: "help",
    title: "Help and info",
    prompt: `Lens: HELP, INFO ICONS AND GUIDANCE. Find every (i) popover, hint, placeholder, tooltip,
description, "coming soon" and empty-state explanation. For each: is it needed, does it say the
right thing, does it open, read and close the same way as the others (touch, keyboard, Escape,
focus return), is its icon and placement consistent? Then the opposite: walk the app as a new user
and list where someone would hesitate with no help (what a "draft" is, what the ◆ marks mean, what
Pinch it accepts, why an import failed, what Cook does, the photo upload with several photos, the
filters). Propose the smallest help that fixes each.`,
  },
  {
    key: "visual",
    title: "Visual",
    prompt: `Lens: VISUAL CONSISTENCY. Every screen at 360, 768 and 1440 px, light and dark, English
and Hebrew. Spacing on the 4/8 grid and the same between like things; type scale and weights;
one filled button per view and the same variant for the same kind of action; icons from one set,
one size per context; radii and shadows from tokens; images' aspect ratios; alignment; dark mode
contrast and surfaces; right-to-left mirroring (and the deliberate exceptions in §16.4); anything
that looks unfinished. Compare like screens with each other (the editor on Write vs. review, the
cards on My recipes vs. Similar recipes vs. the queue).`,
  },
  {
    key: "flows",
    title: "Flows",
    prompt: `Lens: FLOWS, as the personas in docs/ux/plan.md, on a phone (iPhone-size viewport,
hasTouch, isMobile) and then on a desktop. First as a brand-new user: sign up a fresh account
(POST ${url}/api/auth/signup with {email:"audit-new-<n>@example.com", password, name} and an
X-Forwarded-For header of 10.8.<n>.1) and look at the first visit with nothing in it. Then with
your seeded account: paste a reel link → review the draft (the ◆ marks) → save → find it in My
recipes (search, filters) → open it → cook it → edit it → delete it and undo; upload several photos
as one recipe; write a recipe by hand; print. Count the taps, note every hesitation, dead end,
surprise, lost input or missing confirmation, and what a household member on a phone would need.`,
  },
  {
    key: "a11y",
    title: "Accessibility",
    prompt: `Lens: ACCESSIBILITY beyond axe. Run axe (@axe-core/playwright) on every screen in both
languages and both themes, and also: walk every flow with the keyboard only (order, visible focus,
no traps, Escape, focus return after dialogs, toasts and deletes); the accessibility tree
(page.accessibility / ariaSnapshot) for names, roles, headings and landmarks, live regions for
async results; 200% zoom and a 320 px wide reflow; touch targets under 44 px; reduced motion; the
Hebrew page's lang and dir on mixed content.`,
  },
  {
    key: "edges",
    title: "Edge cases",
    prompt: `Lens: EDGE CASES and going-online readiness.
- Sessions: the cookie cleared mid-edit, then Save; log out in one tab while another edits; two
  tabs editing the same recipe.
- Navigation: Back and Forward through every flow, a deep link opened signed out (does it return
  after log in?), reload on every page, unsaved edits and leaving the page.
- The deploy: the API answering 503 or not at all for 20 seconds (a restart), then coming back:
  what does each page show, does it recover without a reload?
- iPhone Safari: Playwright's webkit with devices["iPhone 15"]: the paste box, the photo upload,
  the header, cook mode, the keyboard covering inputs, safe areas. (If webkit won't launch, say so.)
- Public readiness: page titles, favicon, the link preview (Open Graph) of the address, a manifest,
  a privacy note, deleting one's account and data, what someone not invited would see on sign-up.`,
  },
];

const FINDINGS = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "<lens>-<n>, e.g. copy-3" },
          title: { type: "string" },
          severity: { type: "string", enum: ["must", "should", "nice"] },
          screen: { type: "string", description: "route or screen, width, language, theme" },
          what: { type: "string", description: "what is wrong, as seen" },
          repro: { type: "string", description: "how to see it" },
          fix: { type: "string", description: "the concrete fix, and the file if known" },
          screenshot: { type: "string", description: "path, or empty" },
        },
        required: ["id", "title", "severity", "screen", "what", "repro", "fix", "screenshot"],
      },
    },
    glossary: {
      type: "string",
      description: "copy lens only: the terms table; others leave empty",
    },
    notCovered: { type: "array", items: { type: "string" } },
  },
  required: ["findings", "notCovered"],
};

const VERDICTS = {
  type: "object",
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          verdict: { type: "string", enum: ["confirmed", "refuted"] },
          severity: { type: "string", enum: ["must", "should", "nice"] },
          note: { type: "string", description: "what you saw; a corrected fix if the original was wrong" },
          screenshot: { type: "string" },
        },
        required: ["id", "verdict", "severity", "note"],
      },
    },
  },
  required: ["verdicts"],
};

const results = await pipeline(
  LENSES,
  (lens) =>
    agent(`${BRIEF}\n\nYour lens's folder: ${outDir}/${lens.key}/. Your account: ${a.accounts?.[lens.key] ?? `audit-${lens.key}@example.com`}.\n\n${lens.prompt}`, {
      label: `audit:${lens.key}`,
      phase: "Audit",
      schema: FINDINGS,
    }),
  async (found, lens) => {
    if (!found) return null;
    const toCheck = found.findings.filter((f) => f.severity !== "nice");
    log(`${lens.key}: ${found.findings.length} findings, ${toCheck.length} to verify`);
    if (toCheck.length === 0) return { lens, found, verdicts: [] };
    const checked = await agent(
      `${BRIEF}\n\nYou are a skeptical verifier. Another agent audited the app through the lens "${lens.title}" and reports the findings below. For EACH one, try to reproduce it yourself in the app (your own screenshot under ${outDir}/verify-${lens.key}/) or, for a copy finding, in the strings. Mark it "refuted" if you can't reproduce it, if it describes intended behaviour the design doc decides (§14, §16, D-rows; cite it), or if the fix would be wrong; "confirmed" otherwise. Correct the severity if it's off, and correct the fix if it's wrong. Default to refuted when unsure. Your account: ${a.accounts?.[lens.key] ?? `audit-${lens.key}@example.com`}.\n\nFindings:\n${JSON.stringify(toCheck, null, 1)}`,
      { label: `verify:${lens.key}`, phase: "Verify", schema: VERDICTS },
    );
    return { lens, found, verdicts: checked?.verdicts ?? null };
  },
);

const lenses = results.filter(Boolean).map(({ lens, found, verdicts }) => {
  const byId = new Map((verdicts ?? []).map((v) => [v.id, v]));
  const findings = found.findings
    .map((f) => {
      if (f.severity === "nice") return { ...f, verdict: "unverified (nice)" };
      const v = byId.get(f.id);
      if (!v) return { ...f, verdict: verdicts === null ? "unverified (verifier failed)" : "unverified" };
      return { ...f, verdict: v.verdict, severity: v.severity, verifierNote: v.note, verifierShot: v.screenshot ?? "" };
    })
    .filter((f) => f.verdict !== "refuted");
  const refuted = found.findings.length - findings.length;
  return { lens: lens.key, title: lens.title, findings, refuted, glossary: found.glossary ?? "", notCovered: found.notCovered };
});
const missing = LENSES.filter((l) => !lenses.some((x) => x.lens === l.key)).map((l) => l.key);
if (missing.length) log(`no result from: ${missing.join(", ")}`);

phase("Report");
const written = await agent(
  `Write Pinch's launch audit report to ${report} (create or replace that one file; change nothing else). Dated ${a.date ?? "today"}, app at ${url}.

The input below is every surviving finding by lens (refuted ones are already removed; "nice" ones weren't verified, say so). Structure:
1. A short summary: counts by severity and lens, how many were refuted, the lenses that gave no result (${missing.join(", ") || "none"}), and the 10 most important things to fix first, in order, each one line with its id.
2. Merge duplicates across lenses into one finding (list every id it came from).
3. Then by area (Words and language, with the glossary as a table and the word that should win; States; Help and info; Visual; Flows; Accessibility; Edge cases and going online): each finding as id, severity, screen, what, fix, screenshot path(s).
4. "Not covered": every lens's list, merged.
5. "Suggested slices": the must and should findings grouped into small PRs (≤ ~300 lines each), in order, each with the ids it closes. Mark which need the user's call (design decisions) rather than just work.
Follow the repo's writing style in docs/ux/ (plain, short sentences, sentence case). Return a 5-line summary of the report.

Input:
${JSON.stringify(lenses, null, 1)}`,
  { label: "report", phase: "Report" },
);

return { report, summary: written, counts: lenses.map((l) => ({ lens: l.lens, kept: l.findings.length, refuted: l.refuted })), missing };
