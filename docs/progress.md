# Progress

Each milestone from `docs/system-design.md` §12, split into small PRs. Ticked when merged.
Slices for later milestones are filled in when the milestone starts.

## M0 — Spike: can we get recipes out of links?

- [x] `spike/`: a script that takes a list of links, downloads with `yt-dlp` (or passes YouTube
      URLs straight through), sends to Gemini, and writes what came back to a results table
- [x] Run it on real links (10 Instagram reels, 5 Facebook reels, 3 YouTube, 3 stories);
      write the findings into `docs/spike-results.md` and adjust the design if needed

## M1 — Scaffold

- [x] Workspaces + `client/` from the Vite starter (Tailwind), gates green
- [x] `server/`: Express app, config, logging, error handler, `/api/health`, tests
- [x] `server/`: Mongo client, `/api/ready`, dev-user middleware, test database
- [x] `shared/` schemas, Vite proxy `/api`, the client calls `/api/health`; root `check`
- [x] Playwright (`npm run e2e`) with one test of the main flow; end of milestone: UI review,
      observer metrics, demo

## M2 — Recipes CRUD

- [x] Recipe schemas in `shared/`; `POST /api/recipes`, `GET /api/recipes/:id`; Zod → 400 with
      `fields`
- [x] `GET /api/recipes` (newest first, capped at 50; the cursor comes in M3), `PUT`, `DELETE`
- [x] Client: router, app layout, the recipe list with its empty state
- [x] Client: recipe detail, and delete
- [x] Client: the recipe form, and New recipe
- [x] Client: Edit recipe (the same form, filled in; `PUT`)
- [x] e2e of create → list → edit → delete; end of milestone: UI review, observer metrics, demo

## M3 — Find

- [x] Indexes in one module and `npm run db:indexes`; cursor pagination on `GET /api/recipes`,
      its index checked with `explain` in a test
- [x] Tags: the fixed facet lists in `shared/`, stored and kept by `PUT`;
      `GET /api/recipes?tags=` filters with `$all`, on its own index
- [x] Text search: `GET /api/recipes?q=` on the text index, first 50 by score, with the tags
- [x] Client: Show more on the list (the cursor)
- [x] Client: tags in the form and on the recipe
- [x] Client: search and tag filters on the list, kept in the URL
- [x] `npm run db:seed`; e2e of finding a recipe; end of milestone: UI review, observer
      metrics, demo
## M4 — Pipeline without AI

- [x] Imports API: `POST /api/imports { url }` (platform from the link, 202), `GET` the list and
      one, `DELETE`; the imports indexes, with the TTL
- [x] The worker: a second entry point, the atomic claim with a lease (a job whose lease ran
      out is claimed again), 2 jobs at a time, the fake extractor
- [x] Failures: retries with backoff, failed after 3, a deadline under the lease, a killed
      worker's job finished by another
- [x] Approve (idempotent: unique `sourceImportId`), retry (back to pending with `attempts`
      and `error` cleared), discard
- [x] Client: paste a link on `/`, import status polled every 2 s
- [x] Client: review the draft in the recipe form, approve or discard it
- [x] Client: retry or dismiss a failure
- [x] e2e of link → draft → recipe; end of milestone: UI review, observer metrics, demo
- [x] Follow-up: a worker that hits a database error goes on; an import no worker takes is shown
      as stalled, with Dismiss
## M5 — Gemini

- [x] The daily cap: 20 links a day (pasted or retried), a per-user, per-day count; 429 past it
- [x] `extractRecipe` with Gemini (structured output from the Zod schema, a timeout); the worker
      uses it, e2e keeps the fake
- [x] The post's caption and length with `yt-dlp` before Gemini; "This doesn't look like a
      recipe"
- [x] Text fallback, the pipeline: an import can be a post's pasted text (`{ type: "text" }`);
      the worker sends it to Gemini alone; the list and the review page show it
- [x] Text fallback, the box: one textarea on `/` takes a link or the text (auto-detected)
- [x] Nutrition per serving, shown as an estimate
- [x] End of milestone: a real YouTube link becomes a draft; UI review, observer metrics, demo
## The look and cook mode (docs/ux/plan.md U4, U2; approved 2026-11-09)

- [x] U4 PR 1: tokens for light and dark, Fraunces for titles, the type scale
- [x] U4 PR 2: the components on the tokens, the mark
- [x] U2 PR 1: `/recipes/:id/cook`, its type, the steps, Wake Lock
- [x] U2 PR 2: each step's ingredients inline, tick-off
- [x] U2 PR 3: timers
## M6 — Instagram / Facebook

- [x] Instagram and Facebook links: download with `yt-dlp`, length with `ffprobe`, the Gemini
      Files API; media deleted in `finally`
- [x] Thumbnails: the worker makes one (the post's own picture), stored with the draft and
      the recipe, served by the API
- [x] Thumbnails in the client: on the cards, the recipe and the review page
- [x] Screenshot fallback, the pipeline: an import can be up to 4 images
- [x] Screenshot fallback, the box: add images on `/`
- [x] End of milestone: a real reel becomes a draft with a thumbnail; UI review, observer, demo

## M7 — Polish

- [x] Back under the JS budget: Delete's dialog is fetched only when Delete is about to be pressed
- [x] Toward the LCP budget on the pages that wait for data: the font after the page has drawn, the
      form's chunk with the data (2.41 → about 2.11 s; the last 110 ms is a decision, see the PR)
- [x] Logs: request lines without headers; each import attempt's time and Gemini's tokens
- [x] Share and Comments, as "coming soon" (design §1)
- [x] Cook mode, from M6's UI review: more ways of writing a time ("1 hour 20 minutes", "חצי
      שעה"), ranges kept on one line, fewer wrong Hebrew ingredient matches, a loading skeleton
- [x] States: the accessibility e2e on a recipe, cook mode and a draft's review with its picture,
      in both themes (Your imports while loading: left as is, as the list is usually empty and a
      placeholder would jump the other way)
- [x] End of milestone: UI review, observer, demo

## M8 — Redesign (docs/ux/pass-02.md, wireframes in docs/ux/wireframes/)

The UI first, on the API as it is (where they disagree, the API wins for now):

- [x] R1 shadcn/ui base on Pinch's tokens: `cn`, Button, Input, Badge (D26)
- [x] R2 The frame: the two tabs, the avatar, Write a recipe; `/` New recipe, `/recipes` My
      recipes (D24). Breadcrumbs go with each inner page (R6–R8)
- [x] R3 New recipe: the one-line input that grows, the queue as cards
- [x] R4 Toasts for every status change
- [x] R5 My recipes: search, tag chips, Filters (sheet / panel), its states
- [x] R6 A recipe: breadcrumbs, the source in the subtitle, Cook and ⋯
- [x] R7 Cook mode: swipe between steps, breadcrumbs instead of Exit
- [x] R8 The editor: one page for review, writing by hand and editing, with its breadcrumbs
- [x] End of the UI: UI review, observer, e2e, demo

Then the features the design asks the API for, one PR each:

- [x] F1 Filters by source and time, and Sort
- [x] F2 Things to look at: the model marks fields it is unsure of; marks in the editor, the
      count on the queue card
- [x] F3 A face for every recipe: an emoji from the model (D25)
- [x] F4 Undo in the toasts (Pinch it, Delete, Discard, Dismiss): a soft delete (D27)

## M9 — Accounts and links pinched before (design §4.6, §8.3, D28–D30)

- [x] L1 This user's link found: `linkKey` (`shared/src/linkKey.ts`, every link form tested), on
      imports and on a recipe's source; `POST /api/imports` answers 409 `{ existing }` for one
      of theirs (not deleted, not failed), uncounted; the toasts (View, Review); the indexes;
      `db:backfill-link-keys`
- [x] A1 Users and sessions: signup, login, logout, me; argon2id; the hashed cookie token; the
      login rate limit; the indexes
- [x] A2 The user middleware reads the session (401 without one); e2e signs in once and reuses
      it; `db:adopt-dev-data <email>`; `db:seed <email>`
- [x] A3 The client: Log in and Sign up, redirect to `/login` and back, a 401 signs out, the
      avatar's menu (name, Log out)
- [x] A4 Google sign-in: the OIDC code flow (state, PKCE), linking by verified email; the user
      sets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`
- [x] A5 The global daily cap on Gemini calls (D30)
- [x] L2 The shared `links` cache: `EXTRACTION_VERSION`, the worker's lookup (a hit copies and
      is ready) and upsert, recipes only; hits free against both caps; `links:forget <url>`
- [x] End of milestone: UI review, observer, e2e, demo; the fixes (the review's, signed-out pages
      without 401s, the entry as one file: every LCP within its budget, docs/metrics/m09.md)

## M10 — English and Hebrew (design §16, §8.3, D39–D47)

Every Hebrew string is drafted by Claude and read by the user in its PR (§16.9). English stays
exactly as it is: each slice's English screens look the same before and after.

- [x] I1 The language on the account, the API: `language` on the user and in `me` (none reads
      as English), `PATCH /api/auth/me` (JSON only, 400 for anything else), the `pinch_lang`
      cookie on every sign-in, `me` and change (logout keeps it); sign-up's `language` and
      Google's `lang`
- [x] I2 The plumbing, the client: i18next and react-i18next, `en.ts` and `he.ts` typed against
      it; the inline script sets `lang` and `dir`; `main.tsx` waits for Hebrew; Radix's
      `DirectionProvider`; the picker in the avatar's menu, the switch on Log in and Sign up, the
      reload on a new device. Only Header and UserMenu through `t()`; the budget row with the
      app's measured figure (§16.10)
- [x] I3 Right to left: the logical classes and the physical-class test, the mirrored icons,
      Sonner's side, cook mode's row and arrow keys, the import card back to the interface's
      direction (reverses #113); checked with `dir="rtl"`, no Hebrew text yet
- [x] I4 Strings with Hebrew: the frame and accounts (header, Log in, Sign up, the session
      gate, not found); the toasts stay English in both languages (D46, the user's call on
      2026-11-13), left to right with `lang="en"`, a title in its `<bdi>`; `renderInHebrew` and
      its first tests
- [x] I5 Strings with Hebrew: Add recipe and the queue (its heading's plurals, the failure
      reasons by their key; the queue's toasts in `useImportToasts`, "Couldn't read that video",
      "Your recipe" and the things to look at in them, stay English, as every toast, D46)
- [x] I6 Strings with Hebrew: My recipes, Filters and the tag labels; a recipe's page; the
      shared `ui/` labels they bring (Sheet's `aria-label="Close"`, Breadcrumb's
      `aria-label="Breadcrumb"`)
- [x] I7 Strings with Hebrew: the editor and cook mode, page titles with their isolates
- [x] I8 The server's messages and `Intl`: `shared/src/messages.ts` used by the schemas and the
      worker, `validation` in the client; minutes, counts and nutrition through `Intl`
- [x] I9 The Hebrew display face: Frank Ruhl Libre's Hebrew subset with its `unicode-range`,
      its sized fallback, measured
- [x] I10 The unit's combobox (D47, §16.12): the editor's Unit suggests the common units in the
      interface's language, any text still allowed; the ARIA combobox pattern; tests. Also the
      Unit's example ("g") that stays once a row has its name: `form.Field mode="array"` only
      draws again on add or remove, so `example` is stale; read the name through `form.Subscribe`
- [x] End of milestone: UI review in both languages (each screen at 360 and 1440 px in Hebrew),
      observer (budgets, LCP in Hebrew too), e2e with axe in Hebrew and the switch flow, demo

After M10 (found by M10's UI review, not M10's to fix):

- [ ] The floating Write button's place in the tab order on a phone (the review's S4)
- [ ] An English title's alignment on a Hebrew recipe page at desktop width (the review's S6)
- [ ] The quick-tag chips at 40 px, under the 44 px touch target (the review's S7)
- [ ] The top toast covers the paste field on a phone (the review's S8)
- [x] Move the English strings out of the entry (about 6.5 kB gzip that Hebrew users never use;
      measured 3.5, §16.10): frees room on every route and cook's LCP (2.46 of 2.5 s); changes §16.3

## UI pass after M10 (the user's list, 2026-11-13)

- [x] U1 One centred empty state (icon, title, subtitle) for not found, the error page and No recipes yet; the queue's working status shimmers
- [ ] U2 Add recipe's paste box: the row keeps the English layout in Hebrew, an (i) with where to find the link per app, a new placeholder
- [ ] U6 The English strings out of the entry, loaded like Hebrew (the user's choice over raising the budgets; before U3, as the editor is at 209.3 of 210)
- [x] U3 The header: on phones the tabs under the full logo and the avatar; in Hebrew the logo centred; an All recipes tab with a Coming soon page (the shared recipes to clone, ranked: not in v1)
- [x] U4 Light, dark or the system's, from the avatar's menu, saved on this device
- [ ] U5 Google's profile picture in the avatar
- [ ] U7 The header mirrored in Hebrew (the logo at the right) and its tabs centred in both languages (the true centre from 1024 px); on Add recipe, Pinch it and the placeholder in English in Hebrew too, and the (i) hidden for now (the user's calls of 2026-11-14)

## The user's findings (2026-11-24)

- [x] C1 Cooking for: the amounts for more or fewer people on the recipe's page and in cook mode, never saved (D48)
- [ ] C2 Save on the import's review page, on a phone (waiting for the device)
- [x] C3 Print, and save as PDF from the print dialog (D49)
- [x] C4 An Edited mark on a recipe Pinch read and the user then changed (D50)
- [x] C5 Similar recipes under each recipe, from the user's own (D51)
- [x] C6 Small fixes (2026-11-27): "the original recipe" in the scaled line, a source label on every card and Image / By me in Filters (D52), smaller similar cards, a one-row header on a phone
- [x] C7 The header in one row from 375 px: larger tab text on a phone, lower tabs, the ready count on its corner; Write a recipe floats below 1024 px
- [x] C8 Several photos as one recipe: a picture button in the paste box opens a dialog where photos are dropped or chosen, wait as thumbnails (added or removed one at a time), and its Pinch it sends them as one import
- [x] C9 A tag of the user's own in the editor's Tags sheet: lower case, one tag whatever the case, none added twice (D53)

## The launch audit (docs/ux/launch-audit.md, 2026-11-30)

- [x] LA1 The Pinching toast takes the import's id, and a Save after the draft is gone says "No draft yet" (`flows-1`)
- [x] LA2 A form's save after the session ends keeps what was typed, and Log in by its message logs in on the page and saves (`edges-1`)
- [x] LA3 Offline, a page's data says to check the connection and fills in once back; after a
      deploy, a gone chunk loads the page again (`states-1`, `edges-8`)
- [x] LA4 User text in the other language sits at the page's start edge (recipe, cook mode, queue
      cards) and Safari aligns it by its own direction (`visual-1`, `visual-2`, `visual-3`, `edges-12`)
- [x] LA5 Focus stays in view: a control tabbed to near the bottom clears the floating Write a
      recipe, and Tab into cook mode's next card brings it in (`a11y-1`, `a11y-2`)
- [x] LA6 One word for photos, none for imports: "Photos" on every screen (Filters and the card
      label too, the user's call), and no "import" on screen (`copy-1`, `flows-6`, `copy-5`,
      `states-6`, `flows-7`, `copy-3`, `copy-6`)
- [x] LA7 Typography of the words: a number keeps its unit on its line (no-break spaces), Hebrew
      prefixes take U+2011, not the maqaf, and English tags are in sentence case (`copy-7`, `copy-8`,
      `copy-10`, `visual-15`)
- [x] LA8 Add recipe's photos: with the box empty, its Pinch it sends the photos waiting (the
      user's call), and the photos and the box's text wait while the user is on another page
      (`help-1`, `flows-2`, `flows-3`, `help-13`)
- [x] LA9 Add recipe's messages and errors: the queue's error looks like the others, a message
      under the box and Sending… don't move or narrow it, a send closes the toast over the box,
      and Try again keeps the focus, on every page (`states-3`, `visual-9`, `states-7`, `help-11`,
      `a11y-4`)
- [x] LA10 The editor's Save bar and errors: Save is whole in view on a laptop's short screen,
      pinned to the bottom of the side column, and a failed Save is one announced count, not an
      alert from every field (`states-11`, `a11y-6`)
- [x] LA11 The editor's frame: Edit and Review load in the form's shape, the editor is a
      recipe's width so the breadcrumbs don't jump, and a Review opened while the draft cooks
      opens it once it's ready (`states-5`, `visual-8`, `edges-10`)
- [x] LA12 Visual consistency: a similar recipe's title is in the display face, the current tab
      is a step lighter than its row in dark (no shadow), a selected chip is the accent's soft
      tint, and cook mode's All ingredients has the app's chevron (`visual-4`, `visual-5`,
      `visual-10`, `visual-13`, `visual-19`)
- [x] LA13 Focus after toasts and in popovers: after a toast's Undo, Try again or Retry the
      focus goes back where it was, or to the page's h1 when that's gone, and Tab closes the (i)
      (`a11y-3`, `help-2`)
- [x] LA14 Language of user content: a user's text says its language (`lang` by its first
      letter, beside `dir="auto"`), so a screen reader reads a Hebrew recipe in English with its
      Hebrew voice; and cook mode's step card starts at the card's start edge (`a11y-5`)
- [x] LA15 The cache after Delete: the recipe's page and its similar ones leave the cache, so
      Back to a deleted recipe says it's not found instead of showing it; Undo still brings it
      back (`edges-11`)
- [x] LA16 Delete account: in the avatar's menu above Log out, a question that counts the
      recipes, and `DELETE /api/auth/me`, which deletes the account's sessions, recipes, imports
      and counts, then the account; the page is Log in, signed out (`edges-4`, part 2; D54)
- [x] LA17 Privacy page: `/privacy`, signed in or out, in English and Hebrew, linked under Log in
      and Sign up: what Pinch keeps and how long, what Gemini reads, the shared links cache, the
      cookies, no analytics, and Delete account; the wording is a draft for the user (`edges-4`,
      part 1; D55)
- Skipped: slice 16, edits from two tabs (`edges-2`), the user's call on 2026-12-01: rare for
  a one-person recipe app, so the last save wins (design §11)

Each LA PR shows the change: a Before shot from master and an After from the branch, published on
`pr-media` with `.claude/skills/pr-demo/publish-shots.sh` (the user's call on 2026-12-01).

## M11 — Pinch online (design §15, §8.3, D31–D38)

The user's steps (accounts, the domain, secrets) are listed in design §15.9; each slice says
which it needs.

- [x] S0 The cloud-IP spike: the Dockerfile's first version (yt-dlp's Python build, no
      JavaScript runtime), a throwaway Fly app and an Atlas `pinch-spike` database, the 12 M0
      links through the worker on Fly; results in `docs/spike-results.md`. Outcome (a): short
      blocks, each recovered by its retry; the user's call: nothing changes
- [x] B1 Instagram's 429s (Fly's logs, 2026-12-04, §15.6): a static egress IP, and a refused
      `yt-dlp` retried after 5 and 15 minutes, failing with "The site wouldn't let Pinch in just
      now…" (English and Hebrew). The caption fallback (b) is not built: a 429 refuses the
      info too
- [x] D1 The production server: the API serves `client/dist` (long cache for `/assets`, a gone
      chunk a 404, `no-cache` for `index.html`, the SPA fallback) when `NODE_ENV=production`, and
      helmet's CSP with the inline script's hash computed at start and `img-src` for the avatar
      and the chosen photos (§15.4, moved here from D3: the served page needs them to run);
      tested with a built folder. The Dockerfile, which builds the client, came with S0
- [x] D2 Fly: `fly.toml` (two process groups, the release command, a rolling deploy, as
      blue-green passes the Free plan's 3 machines, `kill_signal = "SIGTERM"` and `kill_timeout =
      180`), the API's check on `/api/ready`, the worker's health port; `ci.yml` (the gates on
      every PR, deploy on `master`). The first deploy, on `pinch-recipes.fly.dev`: sign up and a
      real YouTube link work there
- [x] D3 The domain, `pinch.co.il`: `PUBLIC_URL`, its certificates (and `www`'s), every other
      host sent there (308), Google's production redirect
- [x] P1 Password reset, the API: `passwordResets` and its indexes, `POST /api/auth/forgot` and
      `/reset`, their rate limits, every session ended; `email.ts` (Resend through `fetch`, a
      fake in tests), the email in the account's language (design §16.7). Needs Resend and the domain verified
- [ ] P2 Password reset, the pages: "Forgot password?" on Log in, `/forgot`, `/reset`; e2e of a
      reset (the test writes its own token's hash, so no email is read)
- [x] T1 Translating a draft (D56), the server: the extraction's `language`;
      `POST /api/imports/:id/translate` (Gemini, text only, the language's units; the original
      kept, back with no call; 3 a draft, not in the daily cap); the fake translator for e2e
- [x] T2 Translating a draft, the review: the offer in the draft's banner when it isn't in the
      page's language, Translate (Translating…), Show the original, "Translated from English, its
      units converted."; English and Hebrew, e2e with axe. The route takes the original's code back
- [x] T3a The saved recipe says it was translated: approve copies the original's language
      (`translatedFrom`), an edit keeps it, the page's subtitle says "Translated from English";
      the Hebrew e2e saves a translation
- [x] T3b A saved recipe keeps its original and translation (from the import), its page offers
      Translate and Show the original (`POST /api/recipes/:id/translate`, one `switchLanguage`
      for drafts and recipes); "Translating to English…" in the sweep; `writtenIn` (the text
      index's `language`)
- [x] H1 Past a day's cap, an import is kept for tomorrow (D57): saved failed with
      `heldForTomorrow`, Retry pinches it the next day; "Saved for tomorrow" toast, a quiet
      card, "1 for tomorrow" in the queue's count
- [x] I1 Other pictures, the worker (D58): Gemini's `pictureMoments` in the same call, kept
      inside the video and apart, frames by ffmpeg (the download, or YouTube's stream), the other
      photos for screenshots; `pictures` on the import, `GET /api/imports/:id/pictures/:n`,
      approve's `picture`; the fake's five (up to 8 moments asked, for six with the cover)
- [x] I2 Other pictures, the review: "Other pictures", small toggle buttons under the picture,
      the one chosen shown and ringed, Save sends it; English and Hebrew, e2e with axe
- [x] H2 What the paste box takes: the placeholder, "Paste" and then "Instagram Reel", "YouTube
      Short", "Facebook Reel" or "free text", coming up into place; typed in, a muted line above the box names
      them all, photos too
- [x] K0 TikTok, the spike: the worker's download from the Mac and from Fly (5 links, a short
      link among them); Fly needs `curl_cffi` (TikTok's JS challenge), `m.` links need `www.`
- [x] K1 TikTok, the server (D59): `tiktok` a platform, a source and Filters' choice; videos
      (`www.`, `m.`, no `www.`) and short links (`vm.`, `vt.`, `/t/`) taken, anything else on
      TikTok refused; `tiktok:ID` link keys; photo posts refused, also behind a short link;
      `curl_cffi` in the image (the build checks `yt-dlp` can use it); TikTok's block retried
      later; privacy names it. Pinched for real locally: a video and a short link, in Hebrew
- [x] K2 TikTok, the paste box: "Paste TikTok Video" in the placeholder, TikTok in the line
      above the box ("photos" out, to keep it one line), the hint and the help popover; English
      and Hebrew
- [x] E1 A larger emoji face (D25): 100 px on a phone, 80 px from 640 px, on cards and a
      recipe (on a card at most 64% of its width); the cooking pot keeps its size
- [x] Y1 Hebrew titles in Rubik (D45), not Frank Ruhl Libre, hard to read as a title: 600 and
      -1px letter-spacing on an `h1`, 500 on the smaller titles (`:lang(he)`); its sized Arial
      fallback
- [x] Y2 YouTube from Fly (D60): YouTube's "confirm you're not a bot" is a refusal, and a
      refused YouTube video's length, caption and picture come from the YouTube Data API
      (`YOUTUBE_API_KEY`); Gemini watches it from its link as before
- [x] X1 All recipes, the API (D61, §14.1): `GET /api/explore`, the posts people saved from the
      shared links cache, one card per post (a site's key only), Popular or Newest, by
      language, 50 a page; two indexes; the privacy page says so
- [x] X2 A post's preview and picture: `GET /api/explore/:key` (its newest answer, read only,
      with `saves`) and `…/thumbnail` (kept a day); 404 for a post nobody saved or a `url:` key
- [x] X3 All recipes, the grid page, in place of Coming soon: Popular or Newest, the page's
      language or all, in the address; My recipes' cards (`CardPicture`) with how many saved
      each; a post a later page brings again shown once
- [x] X4 The preview page and Pinch it (`urlOfKey`, through `POST /api/imports`): a recipe's
      page, read only, with the post credited; Pinch it as the Add recipe box (its toasts,
      `useShowExisting`); the cards are links, and Show more focuses the first new card
- [x] X5 e2e and the demo (`e2e/explore.spec.ts`): a post another cook saved is on the grid,
      its preview credits it, Pinch it copies the shared answer; by hand: yt-dlp reads TikTok's
      rebuilt `/@_/video/ID` (a real post)
- [x] F1 The reviews' copy: "saved" counts, a missing post's page, 60 cards a page
- [x] F2 A YouTube Short's picture is its portrait cover (`oardefault.jpg`)
- [x] F3 JS size: the import's review page, the photos dialog and Log in to save lazy; the
      field's control passed in (`fieldBoxes.tsx`); Log in / Sign up at 212 kB and the editor at
      216 (the user's budgets)
- [x] F4 The page that opens takes the focus on its title: a card, a crumb, a toast's View; a
      title drawn late, once its data is (`useHeadingFocus(drawn)`)
- [x] F5 The build's brotli copies, sent by the API (the entry 160 kB, against 228); a post's
      picture asks only whether anyone saved it (`isSaved`)
- [x] S1 All recipes' Save to My recipes: a post's answer becomes the user's recipe at once
      (`POST /api/explore/:key/save`, no review), and a post they have is marked (`myRecipeId`:
      a ✓ on its card, Open in My recipes on its preview) (the user's call, 2026-12-22)
- [x] S2 Steam behind Add recipe: a small WebGL shader, a second after the page (the user's call,
      2026-12-22; `docs/ux/plan.md` §6, Motion)
- [x] S3 Drawn avatars (D62), folded in the avatar's menu for every account; the default is Google's
      picture, or the dumpling without one; `avatar` on the account, `PATCH /api/auth/me`
- [x] O1 Monitoring and backups: the 80% warning, the worker's `HEARTBEAT_URL` ping,
      `backup.yml` (nightly, `age`-encrypted)
- [x] End of milestone: e2e locally as always; UI review and observer (Lighthouse, axe) on the
      production URL; a smoke test there (sign up, a real link; the reset email skipped this time,
      the user's call); demo (`docs/ux/m11.md`, `docs/metrics/m11.md`; their fixes F1–F5)
- [x] AC1 Accessibility, Phase 1 (`docs/ACCESSIBILITY_PLAN.md`): a "Skip to content" link comes
      first on every signed-in page (`a11y-7`); the form's headings and the mixed languages were
      right already. The changing placeholder and the steam stay as they are (1.1, the user's
      call, 2026-12-24): a known limitation (WCAG 2.2.2), for the statement. The dark theme's steam is fainter (the
      user's call)
- [x] AC2 Accessibility, Phase 2, the audit (`docs/accessibility-audit.md`): every route in both
      languages and themes at 1280 and 320 px; ten findings, two of them the user's calls,
      one accepted, and the manual tests' checklist
- [x] AC3 The focus and the announcements (the audit's F6, F8): every page opened in the app takes
      the focus on its title (`PageHeading`), and the toasts' region is there before the first toast
- [x] AC4 Undo without a time limit (the audit's F3): a toast with an Undo stays until it's used or
      closed
- [x] AC5 What shows (the audit's F4, F5, F9, F10): required fields say so, the current tab has a
      bar, the Unit's suggestion the focus ring, and a quick filter tabbed to is whole on the screen
