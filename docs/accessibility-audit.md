# Accessibility audit

Phase 2 of `docs/ACCESSIBILITY_PLAN.md`: what was checked, what was found, and what is open. The
target is WCAG 2.1 AA. The first pass is Claude's, on 2026-12-24, on master `c05255d`.

**No person has tested with a screen reader yet** (Phase 5, the checklist below). Until then
nothing here says that Pinch works with one.

## How it was checked

A Playwright script (Chromium, the production build, the e2e database and its fake extractor)
opened every route in English and Hebrew, light and dark, at 1280 and 320 px: 8 combinations.

- **Routes:** `/`, `/recipes`, `/recipes/new`, `/recipes/:id`, its `/edit` and `/cook`,
  `/imports/:id`, `/explore`, `/explore/:key`, `/privacy`, a page not found, `/login`, `/signup`.
- **States:** the errors of the recipe form, the paste box, Log in and Sign up; the account menu,
  open; the delete account question, open.
- **On each:** axe, sideways scrolling, text cut off with 1.4.12's spacing, the page's title,
  language, direction and headings. On each route, up to 45 presses of Tab, checking that the
  focused control has a ring, is on the screen and isn't covered.

The rest was read in the code, or tried by hand in the same browser. **Not covered:** Safari and
Firefox, a real phone, any screen reader, enlarged text only (not the whole page), and the photos
dialog and Filters sheet in all 8 combinations (e2e covers the sheet with axe in one).

## Findings

| # | Route | Issue | WCAG | Severity | Status |
|---|---|---|---|---|---|
| F1 | `/` | The placeholder changes every 2 s and the steam keeps moving, with no way to stop them but the system's reduced motion | 2.2.2 (A) | Serious | **Accepted** (the user, 2026-12-24): a known limitation, for the statement |
| F2 | `/` | While an import cooks, its line changes every 3 s and shimmers. A progress indicator may be exempt; lines that say nothing of the progress are arguable | 2.2.2 (A) | Moderate | Open: the user's call |
| F3 | Every page with an Undo | The Undo after deleting a recipe goes after 8 s, and Pinch it's after 5. It waits once the focus is on it (measured), but a keyboard or screen reader user must reach it first | 2.2.1 (A) | Serious | Open |
| F4 | `/recipes/new`, `/edit`, `/imports/:id`, `/login`, `/signup` | Nothing says which fields are required until the form is sent: no words, no `aria-required` | 3.3.2 (A) | Moderate | Open |
| F5 | Every signed-in page, under 768 px | The current tab differs from the others only by colour, and the two icon colours are about 2.5:1 apart, under the 3:1 that would do. Screen readers do get `aria-current` | 1.4.1 (A) | Moderate | Open |
| F6 | The header's tabs | After a tab, the page's title changes but the focus stays on the tab, so a screen reader may say nothing. A card already moves the focus to the new page's title | 2.4.3 (A), an improvement | Minor | Open |
| F7 | `/recipes`, `/explore`, Similar recipes | A card's title is cut at two lines, so with wider text spacing some words go. The whole title is on the page it opens | 1.4.12 (AA) | Minor | Open: the user's call |

Not a failure, but worth knowing: the toasts are in English in Hebrew too (design §16.8). They are
marked as English, so WCAG is met; a user who reads only Hebrew still can't read them.

## The plan's table

| Area | Result |
|---|---|
| Keyboard | Pass on every route: no trap, a logical order |
| Focus | Pass: every control reached had a ring, on the screen and uncovered, in both themes. In cook mode a step's card slides in after the focus lands on it, within a second |
| Menus and dialogs | Pass: Escape closes the account menu and the delete question and gives the focus back to the avatar; the question keeps Tab inside |
| Contrast | Pass: no axe failure. By calculation, where axe can't tell: a badge over any photo is at least 12:1, and text over the thickest steam at least 5:1 (`docs/ux/plan.md` §6) |
| Colour | **F5.** Chips have a ✓, errors have words, a failed import has an icon |
| Zoom and reflow | Pass: nothing scrolls sideways at 320 px, which is 1280 at 400% |
| Text spacing | **F7.** Also breadcrumbs, whose whole text is the page's title |
| Errors | Pass: in words, tied to the field; the first one takes the focus |
| Required fields | **F4** |
| Async status | Pass in the code: ready, failed and saved imports are announced by the toasts, one voice. To confirm with a screen reader |
| Route changes | Titles pass. **F6** for the focus |
| Images | Pass: a card's picture is decorative, and its link has the recipe's name |
| "Saved" marker | Pass: "In My recipes" is read with the card |
| Embedded video | None: Pinch links to the post. The only sound is a timer the cook starts |
| Autocomplete | Pass: name, email, and the current or new password |

## Suggested fixes

1. **Forms and tabs** (F4, F5, F6), one PR: the required fields say so, in words and to a screen
   reader; the current tab on a phone gets a mark that isn't colour; a tab moves the focus to the
   new page's title, as a card does.
2. **Undo** (F3), one PR: a toast with an Undo stays until it's closed or used, with a ✕, as an
   error does.
3. **The user's calls:** F2 (suggested: the line stops changing after its first few seconds, and
   the shimmer stays as the progress sign) and F7 (suggested: keep, and list it in the statement).

## Manual tests (Phase 5)

For a person, on https://pinch.co.il. Fill in the browser, the screen reader, their versions, the
date and the result; leave a row empty if it wasn't done. Try each with the keyboard only, then
VoiceOver (macOS or iOS), then NVDA (Windows); TalkBack and JAWS if there's a chance.

| Flow | Listen or look for | Keyboard only | VoiceOver | NVDA |
|---|---|---|---|---|
| Sign up, log in, log out | Each field's name and error; where the focus is after | | | |
| Import from a link, and one that fails | "Ready" and "failed" are said without moving the focus; Retry says which import | | | |
| Upload photos | How many are chosen; the focus after removing one | | | |
| Write, save and edit a recipe | "Ingredient 2" and its fields; the count of errors | | | |
| Browse, filter and save from All recipes | The filters' state; "Saved" is said; the ✓ | | | |
| Read a recipe, and cook mode | Lists are lists; a new step is read; a timer's end is said | | | |
| Change the language and the theme | Hebrew and English are read in their own voices | | | |
| Open and cancel Delete account | The question is read; the focus goes back to the avatar | | | |

| Tool | Version | Tested by | Date |
|---|---|---|---|
| | | | |
