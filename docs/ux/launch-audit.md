# Launch audit

The audit before going online, 2026-11-30, of the production build at http://localhost:4183.
Seven lenses drove the app in a browser: words, states, help, visual, flows, accessibility,
and edge cases. Each checked English and Hebrew, light and dark, and phone to desktop. A second
agent then re-checked each `must` and `should` finding. Refuted findings are left out. Findings
marked **unverified** are `nice` ones that nobody re-checked.

Screenshots and scripts are in `.metrics/audit/` (git-ignored). Each lens's own shots are in
`.metrics/audit/<lens>/`, and the re-check's shots are in `.metrics/audit/verify-<lens>/`.

**Since the audit:** #143 (C8, 2026-12-01) moved the photos into a dialog of their own,
opened from a picture button in the paste box, with its own Pinch it. That addresses `help-1`
and `flows-2`, and changes the screens behind `help-12`, `help-13` and `help-14`, so those
need a re-check. Nothing else in this report has been built yet.

To run the audit again: the `launch-audit` workflow (`.claude/workflows/launch-audit.js`),
with the app running and one account per lens in its args.

## Summary

**80 findings survived: 7 must, 35 should, 38 nice.** 26 were refuted. Every lens gave
results.

| Lens | Must | Should | Nice (of which unverified) | Refuted |
|---|---|---|---|---|
| Words and language (copy) | 0 | 5 | 12 (7) | 4 |
| States | 1 | 5 | 3 (2) | 4 |
| Help and info | 0 | 3 | 6 (4) | 6 |
| Visual | 2 | 9 | 7 (6) | 5 |
| Flows | 1 | 4 | 3 (3) | 4 |
| Accessibility | 2 | 4 | 2 (2) | 0 |
| Edge cases | 1 | 5 | 6 (3) | 3 |
| **All** | **7** | **35** | **38 (27)** | **26** |

These counts are per lens, before merging. Merging the duplicates below leaves 70 distinct
problems.

**Fix these 10 first, in this order:**

1. `flows-1`: the Pinching it toast's Undo deletes the draft you are reviewing.
2. `edges-1`: a save after the session ends throws the edit away.
3. `states-1`: offline, every page's data stays a skeleton forever.
4. `visual-3`: in Hebrew, a queue card's link floats away from its title.
5. `visual-1`: a recipe in the other language drifts far from its headings on wide screens.
6. `a11y-1`: the floating Write a recipe hides the focused Review.
7. `a11y-2`: in cook mode on a phone, Tab moves focus into an off-screen card.
8. `edges-8`: after a deploy, an open tab's Cook or ⋯ breaks the whole page.
9. `help-1` (with `flows-2`): with photos chosen, the main Pinch it refuses them.
10. `edges-4`: the open sign-up has no privacy page and no way to delete an account.

## Merged findings

Several lenses found the same problem. Each merge is listed once, under its first id, in the
area below.

| Merged finding | From | Severity |
|---|---|---|
| One upload, five names (photos, screenshots, images…) | `copy-1`, `flows-6` | should |
| "import" on screen (daily limit, queue error, no draft) | `copy-5`, `states-6`, `flows-7` | should |
| Lowercase tag labels | `copy-10`, `visual-15` | should |
| The queue's error doesn't look like the other errors | `states-3`, `visual-9` (queue part) | should |
| With photos chosen, the main Pinch it refuses | `help-1`, `flows-2`, `help-13` | should |
| A similar card splits "4 ingredients" | `copy-18`, `visual-22` | nice |
| Failed pages don't recover when the API is back | `edges-6`, `edges-14` | nice |

The mixed-direction findings (`visual-1`, `visual-2`, `visual-3`, `edges-12`) come from one
cause, but each is on its own screen, so they stay separate here and share one slice.

## Words and language

### Glossary

The glossary below is the copy lens's table. Three of its rows pointed at findings that were
refuted (`copy-4`, `copy-11`, `copy-12`). For those, "should win" is now "keep as is".

| Thing | English words in use | Hebrew words in use | Should win |
|---|---|---|---|
| The uploaded pictures of a recipe | photos (picker, "Photo 1"), pictures ((i)), images (card "3 images"), screenshots (card title, banner, subtitle, field error, toast), Image (Filters) | תמונות (picker, (i), card count), צילומי מסך (card title, banner, subtitle, field error), תמונה (Filters) | **photos / תמונות** (`copy-1`) |
| A recipe's own picture | picture ((i) "the recipe's picture"), Image (filter) | התמונה של המתכון | picture / תמונה |
| Sending a link or text to be read | Pinch it, Pinching it, Pinch a recipe, pinch (verb), send ("You've sent…"), imports | Pinch it (English, D46), לשמור מתכון מסרטון (label), להוסיף מתכון (empty state, tab), שליחה | **pinch** (en) / **להוסיף** (he) (`copy-2`, `copy-5`) |
| The thing being read (an import) | import(s) (limit, error, no draft), card | מתכונים (limit), התור (error) | not named; say "recipe" (`copy-5`) |
| The list on Add recipe | no name on screen; "your imports" in its error | התור in its error | "the recipes you're pinching" / התור (Hebrew stays) |
| The worker's result | draft (Discard draft, Your draft), recipe (Your recipe, "no recipe to review") | טיוטה | draft / טיוטה; "Your recipe" in the toast fallback (`copy-21`) |
| Checking a draft | Review, Ready to review, Keep reviewing | לבדוק, מוכן לבדיקה, בדיקה: | consistent |
| Saving a draft or recipe | Save recipe, Save to My recipes, Save changes | לשמור… (also used for pinch in he) | Save / לשמור, only for this |
| Leaving a draft | Discard, Discard draft | למחוק, למחוק את הטיוטה (same as Delete) | keep as is (`copy-12` refuted) |
| Removing a saved recipe | Delete…, Delete, Deleted | למחוק | consistent |
| Removing a queue card, photo, tag or row | Dismiss (card), Remove (photo, tag, filter, row) | להסיר (both) | fine |
| A recipe the user wrote | Written by you, By me | נכתב ידנית, כתבתי | keep as is (`copy-11` refuted) |
| Where a recipe came from | Source, the platform's name, From pasted text, From screenshots | מקור, מטקסט מודבק, מצילומי מסך | **From photos / מתמונות** (`copy-1`) |
| Ingredient | ingredient(s) | מצרך/מצרכים | consistent |
| Steps | Steps, step | אופן ההכנה (section), שלב | fine |
| Servings | Serves, people (Cooking for 4 people), servings (an error) | מנות, אנשים | acceptable |
| Tags | tag(s), Common tags, Filter by tags | תגית/תגיות | consistent |
| Notes on a shared recipe | Comments, notes | תגובות | **comments** (`copy-14`) |
| An import in progress | Cooking…, Working on it…, Reading the recipe…, Fetching the video… | בהכנה… (close to הכנה, prep) | keep Cooking… (the user's call) |
| Theme | Theme, System, Light, Dark | מראה, לפי המכשיר, בהיר, כהה | fine |
| Errors' subject | We couldn't…, Pinch couldn't…, Couldn't… (toasts) | no subject | keep as is (`copy-4` refuted) |

### copy-1: one upload has five names (also `flows-6`)

- **Severity:** should.
- **Screen:** `/` (picker, queue card, toast), review banner, a recipe's subtitle, Filters;
  360 px; en and he.
- **What:** since C8 the picker says photos. The queue card then says "Screenshots · 3
  images", the (i) says "pictures", the banner and the subtitle say "screenshots", the field
  error and the failure toast say "screenshots", and Filters says "Image". Hebrew splits
  between תמונות and צילומי מסך. A photo of a cookbook page is not a screenshot.
- **Fix:** use "photos" everywhere the user reads it. en.ts: `imports.screenshots` "Photos",
  `images_one` "1 photo", `images_other` "{{count}} photos", `uploadHelp` "photos" (keep
  "screenshots of a post" in `uploadHelp.what`, where it is accurate), `recipe.fromScreenshots`
  "From photos", `editor.readFromScreenshots` "Pinch read this from your photos".
  `shared/src/messages.ts` screenshots "Add 1 to 4 photos…". `useImportToasts.ts` "those
  photos". he.ts: תמונות, מתמונות, "Pinch קרא את זה מהתמונות", and `validation.screenshots`.
  Key names can stay. "From screenshots" is written into design §14, so the same PR edits §14.
- **The user's call:** "Image" on the Filters chip and the card label is D52 (2026-11-27).
  `copy-1`'s re-check says leave it; `flows-6` says make it "Photos". Decide which.
- **Screenshots:** `.metrics/audit/copy/shots/360-en-add-queue.png`,
  `.metrics/audit/verify-copy/360-en-queue.png`, `.metrics/audit/verify-copy/360-he-queue.png`,
  `.metrics/audit/flows/shots/11-b-review-he-dark.png`.

### copy-5: "import" on screen (also `states-6`, `flows-7`)

- **Severity:** should.
- **Screen:** `/` daily-limit note, its toast and a card's Retry; the queue's load error;
  `/imports/:id` without a draft; en.
- **What:** the user never sees anything called an import, and ux/plan.md §7 says never
  "import" to the user. Three English strings still say it: "You've sent 20 imports today.",
  "We couldn't load your imports" and "This import has no recipe to review". Hebrew is fine.
- **Fix:** en.ts `imports.dailyLimit` and `shared/src/import.ts` `dailyLimitMessage`: "You've
  pinched {{cap}} recipes today. Try again tomorrow." Update any test that matches the old
  text. `imports.couldntLoad`: "We couldn't load the recipes you're pinching" (see
  `states-3`). `editor.noDraftWhy`: "There's no recipe to review here: it's still cooking, it
  failed, or it's gone." Leave the Hebrew as it is.
- **Screenshots:** `.metrics/audit/copy/shots/360-en-add-daily-limit.png`,
  `.metrics/audit/verify-states/shots/submit-daily-en.png`,
  `.metrics/audit/flows/shots/12-a-429.png`.

### copy-10: lowercase tag labels (also `visual-15`)

- **Severity:** should.
- **Screen:** recipe tags, My recipes' chips, the Filters sheet and panel, the tags sheet; en.
- **What:** "italian", "middle eastern", "gluten free" sit next to "Newest", "YouTube" and "By
  me" in one sheet. Proper adjectives in lowercase look like typos, and the rule is sentence
  case always.
- **Fix:** sentence case for every en.ts tag label: "Italian", "Middle eastern", "Dinner",
  "Gluten free", "Meal prep", "Other". The codes (`cuisine:italian`) stay lowercase (§16.8).
- **Screenshots:** `.metrics/audit/copy/shots/360-en-filters-sheet.png`,
  `.metrics/audit/verify-copy/360-en-filters.png`,
  `.metrics/audit/visual/states/filters-768-light-en.png`.

### copy-7: "10 MB" breaks across lines

- **Severity:** should.
- **Screen:** `/` a refused photo pick, the photos' (i); 360 px; he (en has the same text).
- **What:** §16.9 joins a number and its unit with U+00A0. These strings use a plain space,
  so at 360 px in Hebrew the line ends with "עד 10" and "MB כל אחת." starts the next.
- **Fix:** `{{megabytes}} MB` (with U+00A0) in en.ts and he.ts `photosRefused` and
  `uploadHelp.limits`, and `10 MB` in messages.ts and he.ts `validation.screenshots`. Change
  shared and he together, since the Hebrew is matched by its English source.
- **Screenshots:** `.metrics/audit/copy/shots/360-he-photos-refused.png`,
  `.metrics/audit/verify-copy/360-he-refused.png`.

### copy-8: the maqaf (־) where §16.9 asks for U+2011

- **Severity:** should.
- **Screen:** the recipe's scaled line, the ⋯ menu, cook mode's scaled line; he.
- **What:** he.ts:259, :268 and :372–373 use U+05BE ("ל־{{count}}", "כ־PDF"), which lets a line
  break after it. Every other prefix in the file uses ‑. It didn't break at 360 px here.
- **Fix:** "ל‑{{count}}", "כ‑PDF", "ל‑{{servings}}". Maybe also a he.ts test that fails on
  U+05BE.
- **Screenshots:** `.metrics/audit/copy/shots/360-he-cook-timer.png`.

### copy-2: in Hebrew, pinch and save are both לשמור

- **Severity:** nice.
- **Screen:** `/` the paste box's label, `/recipes` empty state, editor Save; he.
- **What:** `pasteLabel` and `pinchOrWrite` say לשמור, the empty state's own button and the
  tab say להוסיף, and Save is "לשמור מתכון".
- **Fix:** `pasteLabel` "להוסיף מתכון מסרטון", `pinchOrWrite` "אפשר להוסיף מתכון מסרטון או
  לכתוב מתכון ידנית." Keep לשמור for Save only.
- **Screenshots:** none.

### copy-3: a stalled photos card says "paste it again"

- **Severity:** nice.
- **Screen:** `/` queue card, a stalled photos import; 360 px; en and he.
- **What:** "Dismiss it and paste it again later" shows for every input, but photos are
  chosen, not pasted.
- **Fix:** "Dismiss it and send it again later." / "אפשר להסיר ולשלוח שוב מאוחר יותר."
- **Screenshots:** `.metrics/audit/verify-copy/360-en-queue.png`.

### copy-6: "No draft yet" also covers drafts that failed or are gone

- **Severity:** nice.
- **Screen:** `/imports/:id` without a draft; en and he.
- **What:** "Yet" promises a draft, but the line under it says it may have failed or be gone.
  See also `edges-10`.
- **Fix:** "No draft to review" / "אין טיוטה לבדיקה". The page title changes with it.
- **Screenshots:** `.metrics/audit/copy/shots/360-he-review-nodraft.png`,
  `.metrics/audit/verify-copy/360-he-nodraft.png`.

### copy-13: Hebrew שלך in two labels

- **Severity:** nice.
- **Screen:** the recipe's Similar recipes, the avatar's accessible name; he.
- **What:** "מתכונים דומים משלך" and "החשבון שלך" are gendered when spoken. Elsewhere the Hebrew
  avoids "you".
- **Fix:** `recipe.similar` "מתכונים דומים", `header.account` "החשבון".
- **Screenshots:** `.metrics/audit/copy/shots/360-he-recipe.png`.

### copy-14: the Comments section talks about "notes"

- **Severity:** nice.
- **Screen:** the recipe page, Comments; en.
- **What:** under "Comments" the line says "notes", which is also the name of an ingredient's
  note field.
- **Fix:** "Coming soon: comments from whoever you share this recipe with."
- **Screenshots:** `.metrics/audit/copy/shots/360-en-recipe.png`.

### copy-15: "YouTube short" in the hint (unverified)

- **Severity:** nice.
- **Screen:** `/` the paste box hint (screen reader); en.
- **What:** the hint says "YouTube short", and the help and Hebrew say "Short".
- **Fix:** "Paste a YouTube Short, a Facebook or Instagram reel, or a recipe as text".
- **Screenshots:** none.

### copy-16: Hebrew quotes are straight, English quotes are curly (unverified)

- **Severity:** nice.
- **Screen:** My recipes no-match, Delete's and Discard's questions, Show more's error; he.
- **What:** §16.9 doesn't say which quote marks Hebrew uses.
- **Fix:** decide in §16.9 (plain "…" or „…”) and apply it to the five strings.
- **Screenshots:** `.metrics/audit/copy/shots/360-he-recipe-delete.png`,
  `.metrics/audit/copy/shots/360-he-recipes-nomatch.png`.

### copy-17: the Hebrew daily-limit line leaves "מחר." alone (unverified)

- **Severity:** nice.
- **Screen:** `/` daily-limit note; 360 px; he.
- **What:** the line wraps with one word on its last line.
- **Fix:** `text-pretty` on ImportForm's note, or "נוצלה המכסה היומית (20 מתכונים). אפשר לנסות
  שוב מחר."
- **Screenshots:** `.metrics/audit/copy/shots/360-he-add-daily-limit.png`.

### copy-18: a similar card splits "4 ingredients" (also `visual-22`, unverified)

- **Severity:** nice.
- **Screen:** the recipe's Similar recipes; 360 px; en.
- **What:** the 112 px cards wrap "45 min · 4 / ingredients", and with a two-line title each
  card is four lines of small text.
- **Fix:** U+00A0 in `recipes.ingredients_other` ("{{count}} ingredients", he "{{count}}
  מצרכים"). Consider `w-32` cards on a phone, or only the time in the small cards.
- **Screenshots:** `.metrics/audit/copy/shots/360-en-recipe.png`,
  `.metrics/audit/visual/shots/recipe-360-light-en.png`.

### copy-19: "Cancelled" is British (unverified)

- **Severity:** nice.
- **Screen:** the toast after Undo on Pinching it.
- **What:** the rest of the app uses American spelling.
- **Fix:** "Canceled" in `lib/toasts.tsx`.
- **Screenshots:** none.

### copy-20: the Hebrew facet "מתאים" reads unfinished (unverified)

- **Severity:** nice.
- **Screen:** the Filters and tags sheets, the "Good for" facet; he.
- **Fix:** "מתאים ל…" or "מתאים במיוחד".
- **Screenshots:** none.

### copy-21: "Your draft" and "Your recipe" for the same untitled draft (unverified)

- **Severity:** nice.
- **Screen:** the "… is ready to review" toast; en.
- **What:** ImportForm.tsx:96 and useImportToasts.ts:69 use different fallbacks for one toast.
- **Fix:** "Your recipe" in both.
- **Screenshots:** none.

## States

### states-1: offline, every page's data stays a skeleton

- **Severity:** must.
- **Screen:** `/recipes` (and a recipe, edit, cook opened offline); 360 px; en.
- **What:** with the network off, My recipes showed card skeletons and "Loading your recipes…"
  for 20 s and more, with no error and no Try again. TanStack's default `networkMode: 'online'`
  pauses the query, so the error state never shows. It fills in once the network is back.
- **Fix:** in `client/src/main.tsx`, add `networkMode: 'always'` to queries and mutations. An
  offline fetch then fails at once into the existing cloud state ("Check your connection, then
  try again."). `refetchOnReconnect: true` with it: "always" turns it off unless it's set
  (found in LA3).
- **Screenshots:** `.metrics/audit/states/shots/offline-recipes-30s.png`,
  `.metrics/audit/verify-states/shots/offline-recipes-20s.png`.

### states-3: the queue's error doesn't look like the other errors (also `visual-9`)

- **Severity:** should.
- **Screen:** `/` when the queue doesn't load; 360 and 1440 px; en and he.
- **What:** it shows only an h2 and Try again, with no cloud icon and no "Check your
  connection…" line, unlike every other error. After Try again works, the input row jumps 31
  to 41 px, against §14's "so it never jumps".
- **Fix:** keep the inline block (it sits under the row, not across the page), but give it
  the CloudOff icon, the "Check your connection, then try again." line and the secondary Try
  again, like EmptyState. Its words come from `copy-5`. Give the queue area the error block's
  min-height until the retried queue renders, so the row stays put. Hebrew "התור לא נטען"
  stays.
- **Screenshots:** `.metrics/audit/states/shots/add-error-500-360-en.png`,
  `.metrics/audit/verify-states/shots/queue-err-en.png`,
  `.metrics/audit/visual/states2/queue-error-360-dark-en.png`.

### states-5: Edit and Review load with a bare text line

- **Severity:** should.
- **Screen:** `/recipes/:id/edit` and `/imports/:id`; 360 px; en.
- **What:** they show only a muted "Loading the recipe…" while the recipe and cook mode show
  skeletons. The form then pops in.
- **Fix:** in EditRecipePage.tsx:45 and ReviewImportPage.tsx:94, a form skeleton (breadcrumbs,
  title, description, three ingredient rows, the Save bar). Keep the text as sr-only.
- **Screenshots:** `.metrics/audit/states/shots/edit-loading-360.png`,
  `.metrics/audit/verify-states/shots/edit-loading.png`.

### states-7: Add recipe's row moves when a message shows, and Pinch it widens

- **Severity:** should.
- **Screen:** `/`; 360 px; en and he.
- **What:** the row is centred, so a note under it moves it up 12 px. While sending, the
  button grows from 88 to 108 px and cuts the link to "https://www.instagram.c".
- **Fix:** in ImportForm, reserve the note's slot under the row (a min-height, or place it
  absolutely), and give Pinch it a min-width that fits "Sending…" (about 7rem), or keep its
  label and add a spinner.
- **Screenshots:** `.metrics/audit/states/shots/g-submit-en.png`,
  `.metrics/audit/verify-states/shots/submit-sending-en.png`.

### states-11: the editor's side column hides Save on a laptop screen

- **Severity:** should.
- **Screen:** `/recipes/:id/edit` and `/imports/:id`; 1440×780; en and he.
- **What:** with 15 tags, Save changes sits at y=762 in a 780 px window, only its top edge
  showing. After a failed save on Review, the error is at the bottom edge.
- **Fix:** make the Save bar (its error, Cancel, Save) `sticky bottom-0` inside the column's
  scroll area, on the surface background, from 1024 px.
- **Screenshots:** `.metrics/audit/states/shots/edit-long-1440.png`,
  `.metrics/audit/verify-states/shots/edit-1440x780.png`.

### states-9: a cold load on a slow network is blank for 3.5 s

- **Severity:** nice.
- **Screen:** every route; 360 px; en; Slow-3G-like throttling.
- **What:** the page is plain cream for 3.5 s and full at 7 s. Nothing is broken; it paints
  late.
- **Fix:** a static header shell inside `#root` in index.html, styled with the built CSS's
  classes, not inline styles (the CSP, §16.2 and D36).
- **Screenshots:** `.metrics/audit/states/shots/g-slow-add.png`,
  `.metrics/audit/verify-states/shots/slow-add-3500.png`.

### states-12: a missing recipe says "Page not found" (unverified)

- **Severity:** nice.
- **Screen:** `/recipes/:id`, `/cook`, `/edit` with an unknown id; 360 px; en.
- **Fix:** keep the crossed-out pin, but say "We can't find this recipe" and "It may have
  been deleted.", with Back to My recipes.
- **Screenshots:** `.metrics/audit/states/shots/recipe-notfound-360.png`.

### states-13: Pinch it offline says the same as a server error (unverified)

- **Severity:** nice.
- **Screen:** `/`; 360 px; en.
- **Fix:** when offline or the fetch throws a TypeError, say "You're offline. Pinch it again
  once you're back online."
- **Screenshots:** `.metrics/audit/states/shots/offline-submit-360-en.png`.

## Help and info

### help-1: with photos chosen, the main Pinch it refuses them (also `flows-2`, `help-13`)

- **Severity:** should.
- **Screen:** `/`; 360 and 390 px; en.
- **What:** after choosing photos, the screen has two "Pinch it" buttons. The filled one
  beside the empty box marks it red with "Paste a link or the recipe's text." and ignores the
  photos right under it. Only the outlined one by the thumbnails sends them.
- **Fix:** in ImportForm, when the box is empty and photos are waiting, send the photos (lift
  the photos' state to ImportPage, or pass an `onEmptySubmit`). If that is too much, keep the
  refusal but word it for the case ("To send your photos, press the Pinch it under them.", en
  and he) and don't mark the box invalid. Update §14's `/` row in the same PR.
- **The user's call:** which of the two fixes. Two buttons is §14's decision (2026-11-30), so
  making the photos' button the primary one is not on the table.
- **Screenshots:** `.metrics/audit/help/photos-main-pinch-360.png`,
  `.metrics/audit/verify-help/h1-main-pinch-360.png`,
  `.metrics/audit/flows/shots/08-a-main-pinch-with-photos.png`.

### help-2: Tab is trapped inside the (i) popover

- **Severity:** should.
- **Screen:** `/`; 1440 px; en; keyboard.
- **What:** opened with Enter, the popover takes focus onto its content. Tab and Shift+Tab
  leave focus there with the popover open. Only Escape gets out.
- **Fix:** in `components/InfoPopover.tsx`, control `open` and close it on Tab from the
  content (`preventDefault`, then `setOpen(false)`). Radix returns focus to the (i).
  LazyPasteHelp gets it for free.
- **Screenshots:** `.metrics/audit/help/info-kbd-tab-1440.png`,
  `.metrics/audit/verify-help/h2-tab-1440.png`.

### help-11: a ready toast covers the paste box

- **Severity:** should.
- **Screen:** `/`; 360 px; en.
- **What:** below 1024 px toasts sit under the header, which on Add recipe is where the box
  is. A ready toast hides the box, with the text the user has to fix, after a refused paste.
- **Fix:** in ImportForm's `submit()`, call `toast.dismiss()` before validating. Keep the
  toast's position as §14 says.
- **Screenshots:** `.metrics/audit/help/refused-other-site-360.png`,
  `.metrics/audit/verify-help/h11-toast-360.png`.

### help-3: a failed import doesn't say what to try next

- **Severity:** nice.
- **Screen:** `/` a failed card; 360 px; en.
- **Fix:** for link imports only, one muted line under the reason: "You can also paste the
  recipe's text or upload screenshots of the post." (`imports.failedTryInstead`, en and he).
- **Screenshots:** `.metrics/audit/help/add-failed-360.png`.

### help-7: a failed photo send's error sits away from its Pinch it

- **Severity:** nice.
- **Screen:** `/` photos; 360 px; en.
- **What:** "We couldn't send these. Try again." shows under the picker, above the thumbnails.
  The one catch-all message for a wrong pick is §14's decision and stays.
- **Fix:** in ScreenshotsUpload.tsx, render `upload.error` inside the Chosen photos group,
  after its Pinch it.
- **Screenshots:** `.metrics/audit/help/photos-refused-360.png`,
  `.metrics/audit/verify-help/h7-abort-360.png`.

### help-12: with 4 photos, the picker looks like a broken link (unverified)

- **Severity:** nice.
- **Screen:** `/` photos; 360 px.
- **Fix:** when full, plain muted text with no underline. Keep the input focusable.
- **Screenshots:** `.metrics/audit/help/photos-full-360.png`.

### help-14: in Hebrew the photos' (i) comes before the label (unverified)

- **Severity:** nice.
- **Screen:** `/`; 360 and 768 px; he.
- **Fix:** lay out the picker and its (i) with the page's `dir` inside the row.
- **Screenshots:** `.metrics/audit/help/add-info-360-he-dark.png`.

### help-15: cook mode's lock line has no next step (unverified)

- **Severity:** nice.
- **Screen:** `/recipes/:id/cook`; 360 px.
- **Fix:** append "Tap the screen now and then to keep it on." to `cook.mayLock`, or leave it.
- **Screenshots:** `.metrics/audit/help/cook-360.png`.

## Visual

### visual-1: a recipe in the other language drifts from its headings

- **Severity:** must.
- **Screen:** `/recipes/:id`; 1024 px and up; en with a Hebrew recipe, and he with an English
  one; both themes.
- **What:** in Hebrew, "אופן ההכנה" ends at x=936 while the English steps start at x=104. In
  English, a Hebrew recipe's steps sit at the far right under a "Steps" on the left, and its
  title is right-aligned in mid-page. It is the common case for a Hebrew cook who saves English
  reels.
- **Fix:** in RecipePage.tsx, replace `me-auto` with `w-fit max-w-full` on the description p,
  and with `w-fit` on the steps ol (it already has `max-w-prose`). Add `w-fit max-w-full` to
  the h1. No physical class, so the D42 test still passes.
- **Screenshots:** `.metrics/audit/visual/shots/recipe-1440-dark-he.png`,
  `.metrics/audit/visual/shots/recipeHe-1440-light-en.png`,
  `.metrics/audit/verify-visual/shots/recipe-en-in-he-1440.png`,
  `.metrics/audit/verify-visual/shots/recipe-he-in-en-1440.png`.

### visual-3: in Hebrew, a queue card's link floats in mid-card

- **Severity:** must.
- **Screen:** `/`; 768 and 1440 px; he; both themes.
- **What:** on every pending or failed link card, the title "קישור מ-Instagram" is on the
  right (x≈983) and the URL line starts at x≈508, next to the buttons.
- **Fix:** in ImportList.tsx l.87–95, add `w-fit max-w-full` to the URL or text line's p and
  to the title p. Not the `<bdi>` option: D43 chose `dir` on the element.
- **Screenshots:** `.metrics/audit/visual/states2/dismiss-fail-toast-1440-dark-he.png`,
  `.metrics/audit/verify-visual/shots/add-he-1440.png`.

### visual-2: cook mode's title sits across the page from its subtitle

- **Severity:** should.
- **Screen:** `/recipes/:id/cook`; 1440 px; he with an English recipe, and the reverse.
- **What:** the same cause as `visual-1`, limited to the h1.
- **Fix:** `w-fit max-w-full` on the h1 in CookPage.tsx l.90. Leave StepCard as it is.
- **Screenshots:** `.metrics/audit/visual/shots/cook-1440-dark-he.png`,
  `.metrics/audit/verify-visual/shots/cook-en-in-he-1440.png`.

### visual-4: Similar recipes' titles are in the sans

- **Severity:** should.
- **Screen:** the recipe's Similar recipes; every width and theme.
- **What:** the same RecipeCard has an h2 (Fraunces) in My recipes and an h3 (system sans)
  under a recipe.
- **Fix:** `font-display` on the Title in RecipeCard.tsx. Don't widen the global h1/h2 rule.
- **Screenshots:** `.metrics/audit/visual/shots/recipe-1440-light-en.png`,
  `.metrics/audit/verify-visual/shots/recipe-en-1440.png`,
  `.metrics/audit/verify-visual/shots/recipes-en-1440.png`.

### visual-5: in dark, the current header tab looks pressed in

- **Severity:** should.
- **Screen:** the header; every page and width; dark.
- **What:** the current tab (#17130f) is darker than its track (#2c241d), and shadow-sm
  doesn't show on near-black.
- **Fix:** add `dark:aria-[current=page]:bg-border` (#3a3029) to `tabClass` in Header.tsx
  l.31. Limit it to the tab.
- **Screenshots:** `.metrics/audit/visual/shots/add-768-dark-en.png`,
  `.metrics/audit/verify-visual/shots/add-dark-768.png`.

### visual-8: the breadcrumbs jump 64 px from a recipe to its Edit

- **Severity:** should.
- **Screen:** 1440 px; `/recipes/:id` against `/recipes/new`, `/recipes/:id/edit`,
  `/imports/:id`.
- **What:** the breadcrumbs start at x=100 on a recipe and x=164 on the editor pages.
- **Fix:** give the editor pages the recipe page's container width and padding, and narrow
  the form inside it. Add recipe's 720 px column stays.
- **Screenshots:** `.metrics/audit/visual/shots/recipe-1440-light-en.png`,
  `.metrics/audit/visual/shots/edit-1440-dark-en.png`,
  `.metrics/audit/verify-visual/shots/recipe-1440-bc.png`,
  `.metrics/audit/verify-visual/shots/new-1440.png`.

### visual-9: "No recipes match" has no icon (queue part merged into `states-3`)

- **Severity:** should for the queue part (see `states-3`); nice for no-match.
- **Screen:** `/recipes` no-match; 360 and 1440 px; both themes.
- **What:** its line already says what narrowed it. Only the icon is missing, and Clear
  filters is outline while other recovery actions are secondary.
- **Fix:** a SearchX icon through EmptyState and `variant="secondary"` on Clear filters.
- **Screenshots:** `.metrics/audit/visual/states2/recipes-nomatch-360-light-en.png`,
  `.metrics/audit/verify-visual/shots/nomatch-360.png`.

### visual-10: a selected chip looks like the primary button

- **Severity:** should.
- **Screen:** the Filters sheet (360) and dialog (768), My recipes' chips; both themes and
  languages.
- **What:** a default Filters sheet shows three solid paprika shapes (Newest, Any, Show 12
  recipes). Plan §6 gives the selected chip `--color-accent-soft`.
- **Fix:** Toggle.tsx l.13: `data-[state=on]:bg-accent-soft
  data-[state=on]:text-accent-strong`. Keep the ✓.
- **Screenshots:** `.metrics/audit/visual/states/filters-360-light-en.png`,
  `.metrics/audit/verify-visual/shots/filters-360.png`.

### visual-13: cook mode's "All ingredients" uses the browser's ▶

- **Severity:** should.
- **Screen:** `/recipes/:id/cook` below 1024 px; both themes and languages.
- **Fix:** in CookPage.tsx, `list-none [&::-webkit-details-marker]:hidden` on the summary,
  `group` on the details, and a Lucide ChevronDown (`size-4`, `group-open:rotate-180`), not
  mirrored (§16.4).
- **Screenshots:** `.metrics/audit/visual/states2/cook-768-light-en.png`,
  `.metrics/audit/verify-visual/shots/cook-768.png`.

### visual-14: the Steps heading is 21 px above the boxed Ingredients heading

- **Severity:** nice.
- **Screen:** `/recipes/:id`; 1440 px.
- **Fix:** `lg:pt-[calc(1.25rem+1px)]` on the steps section in RecipePage.tsx.
- **Screenshots:** `.metrics/audit/verify-visual/shots/recipe-en-1440.png`.

### visual-17: My recipes' loading grid has 4 tiles for 5 columns (unverified)

- **Severity:** nice.
- **Screen:** `/recipes` loading; 1440 px.
- **Fix:** 10 placeholders.
- **Screenshots:** `.metrics/audit/visual/states2/recipes-skeleton-1440-dark-en.png`.

### visual-18: the header tabs' radius equals the track's (unverified)

- **Severity:** nice.
- **Screen:** the header.
- **Fix:** `rounded-[calc(var(--radius-control)-0.25rem)]` on the tabs.
- **Screenshots:** `.metrics/audit/visual/shots/add-1440-light-en.png`.

### visual-19: two shadows outside the one shadow token (unverified)

- **Severity:** nice.
- **Screen:** the current header tab, the chosen photos' ✕.
- **Fix:** drop shadow-sm on the tab (see `visual-5`), and use `ring-1 ring-surface` on the ✕.
- **Screenshots:** `.metrics/audit/visual/states2/photos-360-light-en.png`.

### visual-20: the desktop filter panel is cut mid-row (unverified)

- **Severity:** nice.
- **Screen:** `/recipes`; 1440×900.
- **Fix:** a bottom fade mask on FiltersPanel's scroll area, or a visible thin scrollbar.
- **Screenshots:** `.metrics/audit/visual/shots/recipes-1440-dark-he.png`.

### visual-21: the avatar menu's items start at three x positions (unverified)

- **Severity:** nice.
- **Screen:** the avatar menu; 360 and 1440 px.
- **Fix:** an icon slot (or a `size-4` spacer) for the language items in UserMenu.tsx.
- **Screenshots:** `.metrics/audit/visual/states/menu-1440-dark-en.png`.

## Flows

### flows-1: the Pinching it toast's Undo deletes the draft you are reviewing

- **Severity:** must.
- **Screen:** `/`, then `/imports/:id`; 390 and 1440 px; en.
- **What:** Pinching it (with Undo) stays 5 s. A draft can be ready in 4 s, and at once for a
  link in the links cache (D28). Its toast stacks on the ready toast and follows you to the
  review. Undo there deletes the draft on screen. Save then says "It couldn't be saved. Try
  again.", which can never work.
- **Fix:** `toastPinching(id, undo)` in `lib/toasts.tsx`, passing `{ id }`, from
  ImportForm.tsx:86 and ScreenshotsUpload.tsx:52 (`job.id`). The ready and failed toasts then
  replace it. In ReviewImportPage.tsx, a 404 from approve shows the page's no-draft state,
  not the retry message.
- **Screenshots:** `.metrics/audit/flows/shots/04-c-save-after-undo.png`,
  `.metrics/audit/verify-flows/shots/04-c-save-after-undo.png`.

### flows-3: chosen photos and the box's text are lost when you leave Add recipe

- **Severity:** should.
- **Screen:** `/`; 390 px; en.
- **What:** after My recipes and back, the thumbnails and the typed text are gone. On iOS a
  photo taken from a file input isn't saved to the camera roll, so the shots are lost.
- **Fix:** keep the chosen `File[]` and the box's text in a small module-level store, read
  with `useSyncExternalStore` as toasts.tsx does. Revoke the blob URLs when photos are removed
  or sent. A `beforeunload` guard helps only for a reload or a closed tab.
- **Screenshots:** `.metrics/audit/flows/shots/08-b-back-photos.png`,
  `.metrics/audit/verify-flows/shots/08-b-back-photos.png`.

### flows-10: on a phone, the review's picture fills the first screen (unverified)

- **Severity:** nice.
- **Screen:** `/imports/:id`; 390 px.
- **Fix:** below 1024 px cap the picture (`max-h-40 object-cover`), so the banner, the ◆ count
  and Title fit on the first screen.
- **Screenshots:** `.metrics/audit/flows/shots/02-e-review.png`.

### flows-11: printed tags are loose words (unverified)

- **Severity:** nice.
- **Screen:** `/recipes/:id` printed.
- **Fix:** in the print styles (D49), one line "vegetarian · quick", or hide the tags.
- **Screenshots:** `.metrics/audit/flows/shots/09-f-print.pdf`.

### flows-12: tap counts, and the household gap (unverified)

- **Severity:** nice.
- **Screen:** every flow; 390 px.
- **What:** reel to saved recipe is 6 taps, finding one 5, cooking a 2-step recipe 4, editing
  3, delete and undo 4, writing one 6 plus typing, printing 2. Every step confirmed itself. A
  partner on a phone still can't see a recipe pinched for tonight: Share is "coming soon".
- **Fix:** next, for the household, a Share › "Send to …" or a shared library. Until then,
  say what Share will do ("Share with your household · coming soon").
- **Screenshots:** `.metrics/audit/flows/shots/06-g-menu.png`.

## Accessibility

### a11y-1: the floating Write a recipe hides the focused Review

- **Severity:** must (WCAG 2.2 2.4.11).
- **Screen:** `/` with 2 drafts; 320×640 and 640×400 (200 % zoom); en and he.
- **What:** Tab scrolls Review just into view, under the fixed pill: 70 % covered at 640×400,
  55 % at 320×640. The save bar and cook footer get scroll padding; the pill doesn't.
- **Fix:** `data-write-fab` on the link while it is fixed (Header.tsx), and in globals.css
  `@media (width < 64rem) { html:has([data-write-fab]) { scroll-padding-bottom: 5.5rem; } }`,
  as its own rule.
- **Screenshots:** `.metrics/audit/a11y/shots/obscured-add-en-640x400.png`,
  `.metrics/audit/verify-a11y/shots/v1-640x400-10.png`.

### a11y-2: in cook mode on a phone, Tab moves focus into an off-screen card

- **Severity:** must.
- **Screen:** `/recipes/:id/cook`; 360×780; en and he; Chromium.
- **What:** after step 1's checkboxes, Tab lands on step 2's timer with 19 px of it on screen
  (in Hebrew a checkbox is fully off screen). The row doesn't scroll and the status stays at
  step 1. WebKit scrolls it in; Chromium doesn't.
- **Fix:** in StepCarousel.tsx, on each `<li>`: `onFocus={() => { if (position !== current)
  goTo(position); }}`. Fix the comment that says tabbing scrolls the card in.
- **Screenshots:** `.metrics/audit/a11y/shots/cook-tab-into-step2-en-360.png`,
  `.metrics/audit/verify-a11y/shots/v2-chromium-he.png`.

### a11y-3: focus falls to `<body>` after Undo in a toast

- **Severity:** should.
- **Screen:** `/recipes` after Delete; 1440 px; en (the same code serves Discarded and
  Dismissed).
- **What:** after Undo restores the recipe, the toast that held focus unmounts and the next
  Tab starts at the logo. §14 doesn't cover Undo, so this is a gap in the spec.
- **Fix:** in `lib/toasts.tsx` undoAction, focus `main h1` once undo resolves. On Add recipe,
  focus a heading with `tabIndex={-1}` or the input. Add the rule to §14.
- **Screenshots:** `.metrics/audit/a11y/shots/toast-undone-en-1440.png`,
  `.metrics/audit/verify-a11y/shots/v3-after-undo.png`.

### a11y-4: focus falls to `<body>` after Try again

- **Severity:** should.
- **Screen:** `/` (queue error) and `/recipes/:id` (recipe error); 360 px; en and he.
- **What:** the button gets `disabled` while it fetches, and a disabled button drops focus.
- **Fix:** `aria-disabled` instead of `disabled`, returning early while retrying (as
  StepCarousel does). When the refetch works, focus the loaded page's h1, or the queue's
  heading with `tabIndex={-1}`.
- **Screenshots:** `.metrics/audit/a11y/shots/err-queue-500-en-light.png`,
  `.metrics/audit/verify-a11y/shots/v4-queue-after-en.png`.

### a11y-5: user content has `dir="auto"` but no `lang`

- **Severity:** should (WCAG 3.1.2).
- **Screen:** cards, the recipe, cook, the editor, the queue, toasts; en with a Hebrew recipe
  and the reverse.
- **What:** a Hebrew title on the English page is read with the English voice, and the
  reverse. The direction is already right.
- **Fix:** a `contentLang(text)` helper (Hebrew letters mean `he`, else `en`, D39), set
  wherever `dir="auto"` is set on user text, once per list. The editor's inputs take it from
  their value.
- **Screenshots:** `.metrics/audit/a11y/shots/axe-recipe-he-en-light-1440.png`,
  `.metrics/audit/verify-a11y/shots/v5-en.png`.

### a11y-6: a failed Save fires every field error, but not the count

- **Severity:** should.
- **Screen:** `/recipes/new` and the editor; any width; en and he.
- **What:** each FieldError is `role="alert"`, so three alerts fire together, and then Title
  reads its error again. "3 things to fix before saving" is plain text.
- **Fix:** drop `role="alert"` from FieldError for errors shown on submit (keep
  `aria-describedby`). Make the count an always-rendered `<p role="status">` with only its
  text conditional (RecipeForm.tsx l.473).
- **Screenshots:** `.metrics/audit/a11y/shots/ov-errors-en-1440-light.png`,
  `.metrics/audit/verify-a11y/shots/v6-errors.png`.

### a11y-7: no skip link (unverified)

- **Severity:** nice.
- **Screen:** every signed-in page.
- **Fix:** a "Skip to content" / "לדלג לתוכן" link first in Layout.tsx, and
  `<main id="main" tabIndex={-1}>`.
- **Screenshots:** none.

### a11y-8: lazy menus opened with Enter focus the menu, not its first item (unverified)

- **Severity:** nice.
- **Screen:** the avatar and ⋯ menus, first open; 1440 px.
- **Fix:** focus the first item in `onOpenAutoFocus` once the chunk arrives.
- **Screenshots:** `.metrics/audit/a11y/shots/ov-avatar-en-1440-light.png`.

## Edge cases and going online

### edges-1: a save after the session ends throws the edit away

- **Severity:** must.
- **Screen:** `/recipes/:id/edit` (and `/recipes/new`, `/imports/:id`); 1440 px; en.
- **What:** with the cookie gone (an expired session, or a log out in another tab), Save
  answers 401 and the app goes straight to Log in, with no message. After logging in, the edit
  is gone.
- **Fix:** in `lib/api.ts`, a 401 from a mutation (not the `me` query) rejects into the form's
  save error instead of calling `whenSignedOut`. RecipeForm keeps every field and says by
  Save: "You were signed out. Log in in another tab, then save again." Reads still redirect.
- **Screenshots:** `.metrics/audit/edges/shots/01b-after-save-no-session.png`,
  `.metrics/audit/verify-edges/shots/v1-after-save-no-session.png`.

### edges-8: after a deploy, an open tab's Cook or ⋯ breaks the page

- **Severity:** should.
- **Screen:** `/recipes/:id` → Cook or ⋯; 1440 px.
- **What:** with the old lazy chunks gone (as after every deploy, §15.1), pressing ⋯ swaps the
  whole page for "This page didn't load". Nothing listens for `vite:preloadError`.
- **Fix:** in main.tsx, a `vite:preloadError` listener that reloads once, guarded by
  sessionStorage and cleared once the app renders. Keep the error boundary as the fallback.
- **Screenshots:** `.metrics/audit/edges/shots/15b-stale-chunk-menu.png`,
  `.metrics/audit/verify-edges/shots/v8-stale-chunk-menu.png`.

### edges-4: no privacy page and no way to delete an account

- **Severity:** should.
- **Screen:** `/signup`, `/login`, the avatar menu; every width; en and he.
- **What:** sign-up is open (D29), but nothing says what happens to the links, photos and
  email a stranger gives Pinch, and `/privacy` doesn't exist. No menu item or API route
  deletes an account. Forgot and reset are already planned in M11.
- **Fix:** a static `/privacy` page reachable signed in or out (what is stored, for how long,
  that Gemini reads the video, how to ask for deletion), linked under Sign up. Delete account
  in the avatar menu above Log out: an AlertDialog ("Delete your account and all N recipes?
  This can't be undone."), and `DELETE /api/auth/me` removing recipes, imports, usage and
  sessions. Record both as a D-row in M11. A tagline under the wordmark is a nice extra.
- **The user's call:** what the privacy page says, and whether delete is in scope for going
  online.
- **Decided (2026-12-01):** delete is in scope, built first (LA16, D54), so the privacy page can
  point to it.
- **Decided (2026-12-01):** the privacy page is built (LA17, D55), its wording drafted by Claude
  for the user to review; linked under Log in too.
- **Screenshots:** `.metrics/audit/edges/shots/11a-signup-360.png`,
  `.metrics/audit/verify-edges/shots/v4-signup-360.png`.

### edges-11: Back after deleting a recipe shows it as if it still exists

- **Severity:** should.
- **Screen:** `/recipes/:id` after Delete, then Back; 1440 px.
- **What:** the whole recipe page comes back from the cache while the API answers 404.
- **Fix:** `queryClient.removeQueries` for the recipe's key (and its similar and cook keys) in
  the delete mutation's `onSuccess`. Undo refetches.
- **Screenshots:** `.metrics/audit/edges/shots/04h-back-after-delete.png`,
  `.metrics/audit/verify-edges/shots/v11-back-after-delete.png`.

### edges-12: in Safari, an English step in the Hebrew interface is right-aligned

- **Severity:** should.
- **Screen:** `/recipes/:id/cook`, Similar recipes, breadcrumbs; iPhone 15 (WebKit); he.
- **What:** WebKit inherits `text-align: right` into a `dir="auto"` block whose direction is
  ltr. That breaks D43.
- **Fix:** one rule in globals.css: `[dir=auto] { text-align: start; }`.
- **Screenshots:** `.metrics/audit/edges/shots/09-he-cook.png`,
  `.metrics/audit/verify-edges/shots/v12-cook-he-webkit.png`.

### edges-2: two tabs editing one recipe: the second Save silently wins

- **Severity:** should.
- **Screen:** `/recipes/:id/edit` in two tabs; 1440 px.
- **What:** PUT has no version check (server/src/routes/recipes.ts:117), so tab A's change is
  lost without a word. Rare for this app.
- **Fix:** send the loaded `updatedAt`, filter on `{_id, ownerId, updatedAt}`, and answer 409
  `changed`. RecipeForm then says "This recipe changed in another tab. Reload it to see the
  latest, or save to replace it." with Reload and Save anyway. Record it as a D-row.
- **The user's call:** whether this is worth a D-row now, or last-write-wins stays.
- **Screenshots:** `.metrics/audit/edges/shots/02a-tabB-after-A-saved.png`,
  `.metrics/audit/verify-edges/shots/v2-tabB-before-save.png`.

### edges-5: no link preview or apple-touch-icon

- **Severity:** nice.
- **Screen:** index.html.
- **What:** no `og:*` or `twitter:card`, so a shared link shows a bare preview, and no
  apple-touch-icon. Serving index.html for missing files is §15.1's decision, and the manifest
  is U8.
- **Fix:** `og:title`, `og:description`, `og:image` (1200×630), `og:type`, `twitter:card`, and
  a 180×180 `apple-touch-icon.png` in `client/public`.
- **Screenshots:** none.

### edges-6: failed pages stay failed once the API is back (also `edges-14`)

- **Severity:** nice.
- **Screen:** `/recipes/:id`, the session gate, the header counts; 360 and 1440 px.
- **What:** "We couldn't reach Pinch" and a recipe's error stay up 15 s after the API
  returns. The header's counts vanish in an outage and don't come back. Try again works.
- **Fix:** `refetchInterval: (q) => q.state.status === 'error' ? 5000 : false` on `meQuery`
  and the recipe query. Keep `retry: 1`, which main.tsx chose on purpose. Keep the last count
  while a refetch fails.
- **Screenshots:** `.metrics/audit/edges/shots/06-503-fresh-load-after-up.png`,
  `.metrics/audit/edges/shots/06-503-nav-after-up.png`,
  `.metrics/audit/verify-edges/shots/v6b-up-15s.png`.

### edges-10: a Review opened while it cooks never updates

- **Severity:** nice.
- **Screen:** `/imports/:id`; 1440 px.
- **What:** reached by a reload or Back. It says "No draft yet" and stays that way after the
  draft is ready.
- **Fix:** `refetchInterval: 2000` on the import query while it is pending or processing.
- **Screenshots:** `.metrics/audit/edges/shots/03-reload_imports_garbage.png`,
  `.metrics/audit/verify-edges/shots/v10b-review-after-15s.png`.

### edges-13: Log in after a deep link doesn't say why (unverified)

- **Severity:** nice.
- **Screen:** `/login?next=…`; 360 px.
- **Fix:** with a `next` other than `/`, a muted line: "Log in to open that page." / "התחברו כדי
  לפתוח את הדף."
- **Screenshots:** `.metrics/audit/edges/shots/03a-deeplink-signedout-360.png`.

### edges-15: safe-area paddings do nothing without `viewport-fit=cover` (unverified)

- **Severity:** nice.
- **Screen:** iPhone 15; the editor's Save bar and the sheets.
- **Fix:** add `viewport-fit=cover` with U8 (the home-screen app), and check the header then.
- **Screenshots:** `.metrics/audit/edges/shots/09-en-edit-laststep-focused.png`.

## Not covered

What no lens checked, merged.

**Browsers and devices**

- Almost everything ran in Chromium. WebKit was used only for cook mode's focus and Safari's
  text alignment. Firefox wasn't tried. No real phone was used.
- On a real iPhone: the on-screen keyboard over inputs and the fixed Save bar, the camera and
  Photos picker (HEIC), Wake Lock in cook mode, and swipe gestures.
- Forced colours, text spacing (WCAG 1.4.12), and a real screen reader (VoiceOver, NVDA,
  TalkBack). The accessibility tree and live regions were read, not heard.

**Widths, themes and languages**

- Copy fit was checked at 360 px only. 1024 px was measured in code, not seen. 375 and 1280
  weren't tried.
- Dark was seen only on some screens (Add recipe, review, empty states, the 404). Dark
  contrast was judged by eye and by the token notes, not re-measured.
- Hebrew was seen on the main screens. Much of the Hebrew help, the Filters sheet below
  Cuisine ("מתאים"), and the outage states in Hebrew were read in he.ts only.
- Icon mirroring was spot-checked, not checked for every icon.

**States and screens not reached**

- Toasts: most success and Undo toasts, Undo failing ("Can't undo"), "Couldn't save" on
  Dismiss and Discard, and a 429 on a toast's Retry.
- The real worker's failed and stalled cards (mocked), notARecipe, tooLong, global_limit, and
  real Gemini timings.
- The Leave and Discard dialogs, the tags sheet, the Sort list, the unit combobox, Delete's
  errors, and filtering's loading and error states.
- Pending states under a slow network (aria-busy on Logging in…, Sending…, Saving).
- Nutrition on a recipe (no recipe has it), cook-mode timers ringing and several at once, the
  Hebrew dual, scaling in cook mode, 7+ steps, and other long content.
- The empty My recipes (the mock had the wrong shape), a new account's first look, Sign up's
  409, and keyboard walks of Sign up, Forgot and Reset.
- Forgot and Reset (M11), Google sign-in (not configured), the password-reset email,
  AppDidntLoad, the ErrorBoundary page, and SessionGate's "couldn't reach" page rendered.
- The paste help (hidden by §14).
- Hover, active and focus-visible styles of each button, and motion.
- Real post pictures (the fake extractor's are flat blocks), and the cuisine-tint tiles (not
  built).
- Print in Hebrew, and from a real print dialog.

**Flows and going online**

- Theme and language changed through the avatar menu (an API call was used), log in and out.
- Two household accounts at once, and the shared links cache from a second account.
- Log out in one tab seen by another tab on a real tab switch.
- Back and Forward through cook mode and the filter sheet, and scroll position after Back.
- A real production deploy (Express serving `client/dist`, blue-green, a 404 for a missing
  asset). Port 4183 is a Vite preview.

**Data left behind:** two extra ready drafts in the accessibility lens's account (Instagram
A11yAudit01, YouTube A11yLiveen), and an unchanged Save on Red lentil soup.

## Suggested slices

These are the `must` and `should` findings as small PRs (≤ ~300 lines each), in order. Slices
marked **the user's call** need a decision before the work starts.

1. **The Pinching toast takes the import's id.** `toastPinching(id, undo)`, and a 404 on
   approve shows the no-draft state. Closes `flows-1`.
2. **A save keeps the form when the session has ended.** A 401 from a mutation goes to the
   form's error. Closes `edges-1`.
3. **Offline and after a deploy.** `networkMode: 'always'`, and a one-time reload on
   `vite:preloadError`, both in main.tsx. Closes `states-1`, `edges-8`.
4. **User text sits at its own start edge.** `w-fit` on the recipe page, cook mode and queue
   cards, plus `[dir=auto] { text-align: start }`. Closes `visual-1`, `visual-2`, `visual-3`,
   `edges-12`.
5. **Focus stays in view.** Scroll padding for the floating Write a recipe, and cook mode's
   `onFocus`. Closes `a11y-1`, `a11y-2`.
6. **One word for photos, none for imports.** en, he, shared and §14 together. **The user's
   call** on D52's "Image" chip. Closes `copy-1`, `flows-6`, `copy-5`, `states-6`, `flows-7`.
7. **Typography of the words.** No-break spaces, U+2011, sentence-case tags. Closes `copy-7`,
   `copy-8`, `copy-10`, `visual-15`.
8. **Add recipe's photos.** The main Pinch it with photos waiting, and the photos and text
   kept across navigation in one small store. **The user's call:** send the photos, or a
   better refusal. Closes `help-1`, `flows-2`, `flows-3`.
9. **Add recipe's messages and errors.** The queue's error in the shared style, a reserved
   note slot, a fixed-width Pinch it, the ready toast dismissed on submit, and focus kept after
   Try again. Closes `states-3`, `visual-9`, `states-7`, `help-11`, `a11y-4`.
10. **The editor's Save bar and errors.** A sticky Save bar on wide screens, no alert storm,
    and an announced count. Closes `states-11`, `a11y-6`.
11. **The editor's frame.** A form skeleton for Edit and Review, and the recipe page's
    container width. Closes `states-5`, `visual-8`.
12. **Visual consistency.** The card title face, the dark tab, the soft selected chip, and
    cook's chevron. Closes `visual-4`, `visual-5`, `visual-10`, `visual-13`.
13. **Focus after toasts and in popovers.** Focus after Undo (with the §14 rule), and Tab
    closes the (i). Closes `a11y-3`, `help-2`.
14. **Language of user content.** The `contentLang` helper wherever `dir="auto"` is set.
    Closes `a11y-5`.
15. **The cache after Delete.** Remove the recipe's queries on delete. Closes `edges-11`.
16. **Edits from two tabs.** An `updatedAt` check, a 409, and its message, with a D-row.
    **The user's call:** whether it is worth doing before launch. Closes `edges-2`.
17. **Privacy page.** A static `/privacy` linked under Sign up. **The user's call** on what it
    says. Closes `edges-4` (part 1).
18. **Delete account.** The menu item, its dialog and `DELETE /api/auth/me`, with a D-row.
    **The user's call** on scope. Closes `edges-4` (part 2).

The `nice` findings can ride along with the slice that touches the same file, for example
`copy-3` and `copy-6` with slice 6, `edges-10` with slice 11, and `visual-19` with slice 12.
