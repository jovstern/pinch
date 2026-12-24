# Accessibility audit

Phase 2 of `docs/ACCESSIBILITY_PLAN.md`: what was checked, what was found, and what is open. The
target is WCAG 2.1 AA. The first pass is Claude's, on 2026-12-24, on master `c05255d`.

**Pinch does not meet AA today:** three findings below are accepted as known limitations, two of
them of level A.
**No person has tested with a screen reader yet** (Phase 5, the checklist below), so nothing here
says that Pinch works with one. Only the plan's own table was checked, not every criterion of WCAG
2.1: orientation (1.3.4), content on hover (1.4.13) and pointer gestures (2.5.1), for example,
weren't.

## How it was checked

All on 2026-12-24, with Playwright scripts in Chromium, on the production build, the e2e database
and its fake extractor.

- **Every route, in 8 combinations** (English and Hebrew, light and dark, 1280 and 320 px): `/`,
  `/recipes`, `/recipes/new`, `/recipes/:id`, its `/edit` and `/cook`, `/imports/:id`, `/explore`,
  `/explore/:key`, `/privacy`, a page not found, `/login`, `/signup`. With them the errors of the
  recipe form, the paste box, Log in and Sign up, the account menu and the delete account question.
  On each: axe, sideways scrolling, text cut off with 1.4.12's spacing, the title, language,
  direction and headings.
- **Tab through each route**, checking that the focused control has a ring, is on the screen and
  isn't covered. The three longest (`/recipes`, `/recipes/new`, `/imports/:id`) to their end, in
  both languages and widths; the others up to 45 stops, which was their end.
- **Once, in English:** where the focus goes after each kind of navigation; six more dialogs and
  menus at 390 px; five routes at 200% and 400% zoom's real size (640 × 400 and 320 × 256); how long
  an Undo stays.
- **In the code:** what a row below says was read there.

**Not covered:** Safari and Firefox, a real phone, any screen reader, enlarged text alone; the
page with an import cooking, failed or stuck, or with a toast on it; empty pages and pages that
didn't load; the form to log in again.

## Findings

| # | Route | Issue | WCAG | Severity | Status |
|---|---|---|---|---|---|
| F1 | `/` | The steam keeps moving and the placeholder changes every 2 s. Only the system's reduced motion stops the steam; typing stops the placeholder too | 2.2.2 (A) | Serious | **Accepted** (the user, 2026-12-24): a known limitation, for the statement |
| F2 | `/` | While an import cooks, its line changes every 3 s and shimmers. A progress indicator may be exempt; lines that say nothing of the progress are arguable | 2.2.2 (A) | Moderate | **Accepted** (the user, 2026-12-24): the line keeps changing; a known limitation, for the statement |
| F3 | Every page with an Undo | The Undo after deleting a recipe goes after 8 s, and Pinch it's after 5, even with the focus on it. Only a mouse over it holds it, or Sonner's Alt+T, which Pinch doesn't mention | 2.2.1 (A) | Serious | **Fixed** 2026-12-24: a toast with an Undo stays until it's used or closed with its ✕ |
| F4 | `/recipes/new`, `/edit`, `/imports/:id`, `/login`, `/signup` | Nothing says which fields are required until the form is sent: no words, no `aria-required` | 3.3.2 (A) | Moderate | **Fixed** 2026-12-24: "(required)" and "(at least one)" by the labels, and `aria-required` |
| F5 | Every signed-in page | The current tab differs from the others only by colour, at every width, and the two colours are under 3:1 apart (icons on a phone 2.5:1, words from 768 px 2.9:1 light and 2.3:1 dark). Screen readers do get `aria-current` | 1.4.1 (A) | Moderate | **Fixed** 2026-12-24: a bar under the current tab, at every width |
| F6 | Most links and buttons that open a page | The focus is lost to the top of the document after Cook, Edit, Cancel, a recipe's tag, Ready to review, and Log in to Sign up. After a header tab it stays on the tab, so the new page may not be said. Only a card and the breadcrumbs move it to the new page's title | 2.4.3 (A) | Serious | **Fixed** 2026-12-24: every page opened in the app takes the focus on its title |
| F7 | `/recipes`, `/explore`, Similar recipes | A card's title is cut at two lines, so with wider text spacing some words go. The whole title is on the page it opens | 1.4.12 (AA) | Minor | **Accepted** (the user, 2026-12-24): a known limitation, for the statement |
| F8 | Every signed-in page | The toasts are the queue's only announcements, and their live region is added with the first toast, so a screen reader may miss that one. An import that gets ready on its own review page isn't announced (read in the code) | 4.1.3 (AA) | Moderate | **Fixed** 2026-12-24: the region is there a second after the page, and a draft that gets ready on its own page takes the focus on its title; to confirm with a screen reader |
| F9 | The editor's Unit | The suggestion the arrow keys are on is marked only by a fill, about 1.2:1 against the list | 1.4.11 (AA) | Minor | **Fixed** 2026-12-24: the suggestion has the focus ring |
| F10 | `/recipes`, 320 px | Tab to a quick filter at the row's end leaves about two thirds of it off the screen | 2.4.7 (AA), an improvement | Minor | **Fixed** 2026-12-24: a chip tabbed to comes whole into view |

Not a failure, but worth knowing: the toasts are in English in Hebrew too (design §16.8). They are
marked as English, so WCAG is met; a user who reads only Hebrew still can't read them.

## The plan's table

| Area | Result |
|---|---|
| Keyboard | No trap, and a logical order, in English and Hebrew. The flows themselves, by keyboard only, are for Phase 5 |
| Focus | Every stop had a ring, uncovered, in both themes, and was on the screen but for **F10**. The ring is at least 4.9:1 against the page, a card and a fill. In cook mode a step's card slides in after the focus lands on it, within a second |
| Menus and dialogs | Pass: the account and ⋯ menus, the photos, Filters and tags dialogs, and the delete account, delete recipe and leave questions take the focus as they open, keep Tab inside, close with Escape and give the focus back |
| Contrast | **F9.** Text: no axe failure. axe couldn't decide some (words over pictures, steam or near an edge); of those, by calculation, a badge over any photo is at least 12:1 and text over the thickest steam at least 5:1, and the rest use the same colours that pass elsewhere. The paste box's edge is 3:1 against its own fill but not against the steam (2.76:1 at worst, `docs/ux/plan.md` §6), which is enough to see the box |
| Colour | **F5.** Chips have a ✓, errors have words, a failed import has an icon |
| Zoom and reflow | Pass: nothing scrolls sideways at 320 px. At 400% the editor's Save bar takes 69 of 256 px, and cook mode's footer 61 |
| Text spacing | **F7.** Also cut to one line: breadcrumbs, a queued link, the account's name and email. Overlap wasn't checked |
| Errors | Pass: in words, tied to the field. The first one takes the focus (tried in the recipe form; the others read in the code) |
| Required fields | **F4** |
| Async status | **F8** |
| Route changes | Titles pass. **F6** |
| Images | Pass: a card's picture is decorative, and its link has the recipe's name |
| "Saved" marker | Pass: "In My recipes" is in the card's text |
| Embedded video | None: Pinch links to the post. The only sound is a timer the cook starts |
| Autocomplete | Pass: name, email, and the current or new password |

## Next

No finding is left to fix: F1, F2 and F7 are accepted, for the accessibility statement (Phase 3),
and the rest are fixed. F8 is still to be confirmed with a screen reader (Phase 5).

## Manual tests (Phase 5)

For a person, on https://pinch.co.il. Fill in the browser, the screen reader, their versions, the
date and the result (pass, or what went wrong); leave a row empty if it wasn't done. Try each with the keyboard only, then
VoiceOver (macOS or iOS), then NVDA (Windows); TalkBack and JAWS if there's a chance.

| Flow | Listen or look for | Keyboard only | VoiceOver | NVDA | TalkBack | JAWS |
|---|---|---|---|---|---|---|
| Sign up, log in, log out | Each field's name and error; where the focus is after | | | | | |
| Import from a link, and one that fails | "Ready" and "failed" are said without moving the focus; Retry says which import | | | | | |
| Upload photos | How many are chosen; the focus after removing one | | | | | |
| Write, save and edit a recipe | "Ingredient 2" and its fields; the count of errors | | | | | |
| Browse, filter and save from All recipes | The filters' state; "Saved" is said; the ✓ | | | | | |
| Read a recipe, and cook mode | Lists are lists; a new step is read; a timer's end is said | | | | | |
| Change the language and the theme | Hebrew and English are read in their own voices | | | | | |
| Open and cancel Delete account | The question is read; the focus goes back to the avatar | | | | | |

| Tool | Version | Tested by | Date |
|---|---|---|---|
| | | | |
