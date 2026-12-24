# Accessibility plan: pinch.co.il

## Goal

Bring the Pinch web app to **WCAG 2.1 AA** and publish an honest accessibility statement.

The legal baseline in Israel is Israeli Standard **SI 5568 (ת"י 5568), level AA**, which is based on WCAG 2.0. We target 2.1 AA because it is a superset and adds mobile criteria.

## Rules for the agent

- Read the repo first. This plan was written from the live site, without access to the code, so it names no files. Map each task to the real components before editing.
- Follow the repo's existing conventions, component library and i18n setup. All new user-facing text needs Hebrew and English versions.
- Fix the source components. Do **not** install an accessibility overlay or widget: it does not make the site compliant.
- Prefer native HTML over ARIA. Do not add ARIA where a native element already does the job.
- Keep the current visual design unless a criterion requires a change.
- Never invent contact details, test results or dates. Never write that the site is fully compliant. Use the placeholders in Phase 3.
- Work in one small commit or PR per phase. Stop and ask before any large refactor or new runtime dependency.

## What was observed on the live site (2026-12-24)

Checked signed in, on desktop, in Hebrew and light mode: `/`, `/explore`, `/recipes/new`, and the account menu.

Already good; do not regress:

- `<html lang="he" dir="rtl">` and a distinct `<title>` per page
- One `h1` per page, with `header`, `nav` and `main` landmarks
- Form fields have programmatic labels
- No unnamed buttons or links, and no `img` without an `alt` attribute, on the pages checked
- No low-contrast text detected on `/` (solid backgrounds only)

Not checked: signed-out pages, login, recipe detail, `/recipes`, delete-account flow, English UI, dark mode, mobile, keyboard use, screen readers, error states.

## Phase 1: Fix known issues

### 1.1 Rotating text in the paste field (`/`) - WCAG 2.2.2

The hint cycles indefinitely (Instagram Reel, TikTok Video, YouTube Short, free text) with no way to stop it.

- Replace it with static text. This is the preferred fix.
- If the animation must stay, stop it within 5 seconds or add a visible, keyboard-operable pause control. Honouring `prefers-reduced-motion` is good but not sufficient alone.
- The changing text must not be announced repeatedly by screen readers.

**Done when:** nothing on the page moves or changes automatically for more than 5 seconds without a way to stop it.

**Decision (the user, 2026-12-24):** not changed. The placeholder keeps changing, and the steam behind the page keeps moving; both stay still with `prefers-reduced-motion`, and the placeholder's changes are hidden from screen readers. List it in the statement as a known limitation.

### 1.2 Section headings in the recipe form (`/recipes/new`) - WCAG 1.3.1

"מצרכים" and "אופן ההכנה" look like headings but are not `h2` or `h3`.

- First check whether they are already `<legend>` elements of a `<fieldset>`. If so, no change is needed.
- Otherwise use `h2`, or a labelled group.
- Make repeated ingredient fields distinguishable, for example "Ingredient 2, quantity". Remove buttons should say what they remove.

**Done when:** both sections are exposed as headings or named groups, and each ingredient row is identifiable by a screen reader.

### 1.3 Skip link - WCAG 2.4.1 (recommended)

No skip link was found. The `main` landmark already helps, so this is an improvement rather than a confirmed failure.

- Add "דלג לתוכן" / "Skip to content" as the first focusable element, visible on focus, targeting `main`.

**Done when:** Tab then Enter on any page moves focus to the main content.

### 1.4 Language of mixed text - WCAG 3.1.2

The Hebrew UI contains English phrases such as "Paste Instagram Reel" and "Pinch it".

- Translate them, or mark them with `lang="en"`. Brand names alone need no markup.
- Confirm that switching the UI language updates both `lang` and `dir` on `<html>`.
- If a recipe's language is known, set `lang` and `dir` on its content.

**Done when:** screen readers switch pronunciation correctly in both UI languages.

## Phase 2: Audit and fix everything else

Cover every route, signed in and signed out, in Hebrew and English, light and dark, desktop and 320px wide. Record findings in `docs/accessibility-audit.md` with: route, issue, WCAG criterion, severity, status, date.

| Area | Check | WCAG |
|---|---|---|
| Keyboard | Everything works by keyboard, no traps, logical order | 2.1.1, 2.1.2, 2.4.3 |
| Focus | Focus is always visible, in both themes | 2.4.7 |
| Menus and dialogs | Account menu and delete-account dialog: correct focus on open, Escape closes, focus returns to the trigger; dialogs trap focus | 2.1.2, 2.4.3, 4.1.2 |
| Contrast | Text 4.5:1 (large text 3:1); controls, icons and focus rings 3:1; source badges over photos | 1.4.3, 1.4.11 |
| Colour | Selected filters, errors and states are not shown by colour alone | 1.4.1 |
| Zoom and reflow | Usable at 200% zoom, and at 320px width without horizontal scrolling | 1.4.4, 1.4.10 |
| Text spacing | No clipping when users increase text spacing | 1.4.12 |
| Errors | Errors are in text, tied to their field, and announced | 3.3.1, 3.3.3, 4.1.3 |
| Required fields | Required state is clear before submitting | 3.3.2 |
| Async status | Import progress, success and failure, uploads and saves are announced without moving focus | 4.1.3 |
| Route changes | Title updates, and focus or an announcement tells screen reader users the page changed | 2.4.2, 2.4.3 |
| Images | Decorative images use `alt=""`; meaningful ones are described. On `/explore` recipe photos have empty alt: fine if the link includes the recipe name | 1.1.1 |
| "Saved" marker | The check icon on recipe cards has a text equivalent | 1.1.1, 1.3.1 |
| Embedded video | Any player has an accessible title and is keyboard-operable; no audio autoplay | 4.1.2, 1.4.2 |
| Autocomplete | Name and email fields use correct `autocomplete` values | 1.3.5 |

**Done when:** every row is checked on every route, and each issue is fixed or logged as a known limitation.

## Phase 3: Accessibility statement

Add a public page in Hebrew and English (suggested route: `/accessibility`, unless the repo has a convention).

- It must be readable **without signing in**.
- Link to it from every page, signed in and signed out. The app had no footer on the pages checked, so add a small one or another persistent link. The account menu alone is not enough.

Contents:

1. Commitment to accessibility, and the standard being targeted (SI 5568, level AA)
2. Adjustments actually made
3. Browsers and screen readers **actually** tested, with versions
4. Known limitations, including third-party content from Instagram, TikTok, Facebook and YouTube
5. How to report a problem, with contact details
6. Date of the last test and last update

Leave these visible as placeholders and list them in the PR description:

- `[[OPERATOR_LEGAL_NAME]]`
- `[[ACCESSIBILITY_CONTACT_NAME]]`
- `[[ACCESSIBILITY_EMAIL]]`
- `[[ACCESSIBILITY_PHONE]]`
- `[[LAST_TESTED_DATE]]`
- `[[EXEMPTION_TEXT_IF_ANY]]` (owner to decide with a lawyer; remove if not needed)

**Do not deploy this page while any placeholder remains.**

## Phase 4: Prevent regressions

- Add accessibility linting suited to the stack, for example `eslint-plugin-jsx-a11y` for React.
- Add automated axe checks to the existing end-to-end or component tests, covering the main routes and open states (menu, dialog, form errors) in both themes and languages.
- Fail CI on new serious or critical violations.
- Add a short accessibility checklist to the PR template, if there is one.

Automated tools catch only some issues, so a green run does not replace Phase 5.

## Phase 5: Manual testing (human)

The agent prepares a checklist in `docs/accessibility-audit.md`; the owner performs it and records results and dates.

Test with keyboard only, NVDA on Windows, and VoiceOver on macOS or iOS. Add TalkBack and JAWS if available.

Flows:

1. Sign up, sign in, sign out
2. Import a recipe from a link, including a failed import
3. Upload recipe photos
4. Write, save and edit a recipe
5. Browse, filter and save from `/explore`
6. Read a full recipe
7. Change language and theme
8. Open and cancel account deletion

## Definition of done

- [ ] Phase 1 issues fixed and verified
- [ ] Phase 2 audit complete, with remaining issues logged
- [ ] No serious or critical axe violations on tested routes
- [ ] Automated checks running in CI
- [ ] Manual tests completed by a person and dated
- [ ] Statement matches the real test results and has no placeholders
- [ ] Statement is public and linked from every page

## Start here

1. Explore the repo and reply with a short mapping of tasks to files, plus any open questions.
2. Implement Phase 1, run the existing tests, and summarise the changes.
3. Continue to Phase 2 only after Phase 1 is reviewed.
