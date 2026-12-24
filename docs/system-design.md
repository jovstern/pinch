# Pinch — system design

> **Pinch** — pinch a recipe from a reel, cook it later.
> A learning project: system design first, then code that is simple enough to read line by line.

Status: **design agreed, 2026-10-29.** Changes to the design are made in this file.

---

## 1. Requirements

### Functional (v1)

1. **Import from a link.** The user pastes a link to an Instagram, Facebook, TikTok or YouTube
   reel or video (TikTok from D59). The system turns it into a structured recipe.
2. **Fallback input.** If a link can't be read, the user can paste the caption text or upload
   screenshots instead.
3. **Draft and review.** An import produces a **draft**. Nothing is saved as a recipe until the
   user reviews, edits and approves it.
4. **Import status.** The user sees each import's progress (`waiting → fetching → analyzing →
   ready to review`) or a readable failure with **Retry**.
5. **Categorize.** The AI tags each recipe by cuisine, meal, diet, flavor and best fit.
6. **Nutrition.** An estimate per serving (calories, protein, carbs, fat), marked as an estimate.
7. **Manage.** Create a recipe by hand, edit it, delete it.
8. **Find.** Free-text search plus tag filters, newest first.
9. **Ownership.** Every recipe belongs to one user and only that user sees it.
10. **Cook mode.** A recipe opens for cooking: one step at a time in large type, with the
    screen kept on (docs/ux/plan.md U2).
11. **English and Hebrew** (M10, §16). The user picks the language in the avatar's menu; it is
    saved on the account and follows them to other devices. Hebrew turns the whole interface
    right to left; a recipe, and anything else the user wrote, keeps its own direction.

### Placeholders (UI only, no backend in v1)

- **Share** — a button that says "coming soon".
- **Comments** — a section that says "coming soon". (When built: its own collection, never an
  array inside the recipe, because it grows without limit.)

### Later

Share, comments, a WhatsApp bot or PWA share target, nutrition from a real database, semantic
search. (Accounts are M9: §8.3, D29.) ("recipes like this one").

### Out of scope

Meal planning, shopping lists, unit conversion, Instagram/Facebook **stories** from a link
(they expire after 24h and are usually private; the screenshot fallback covers them).

### Non-functional

| Concern | Target |
|---|---|
| Scale | ~100 users × ~100 recipes (a POC) |
| Responsive | Phone first; works on tablet and desktop |
| Look and feel | Clean and friendly; it should feel finished |
| CRUD latency | < 300 ms |
| Import time | Typically < 60 s, always **asynchronous**: the UI never waits on it |
| Video length | ≤ 5 minutes (checked before downloading when the platform reports it; otherwise right after, see §4.1) |
| Reliability | A crash never loses an import or creates a duplicate recipe |
| Media | **Never stored**, beyond an import's own: a video lives for one attempt, uploaded screenshots until the draft is made (§6). Only text, plus a tiny thumbnail (§5) |
| Cost | Imports per user per day are capped (default 20); online for about $5–9 a month plus Gemini (§15.7) |
| Languages | English and Hebrew (right to left), with no flash of the wrong language or direction; English looks exactly as before (M10, §16) |
| Online | At the user's own domain over HTTPS, deployed by every merge to `master` (M11, §15) |
| Code | Simple and consistent above all — every line should be easy to read |

## 2. Back-of-envelope numbers

- Recipe text ≈ 5 KB, thumbnail ≈ 30 KB → **≈ 35 KB per recipe**.
- 10,000 recipes ≈ **350 MB**: tiny for MongoDB, so one database server is plenty.
- Videos never reach our database. The largest object we hold is a temp video file for about a minute.
- Gemini calls take seconds and cost money. That is why imports are asynchronous and capped.

## 3. High-level design

```mermaid
flowchart LR
  C[React client<br/>Vite · TS · Tailwind] -- "HTTP /api (JSON)" --> A[Express API]
  C -. "poll import status" .-> A
  A <--> M[(MongoDB<br/>users · recipes · imports)]
  W[Import worker<br/>separate process] <-- "claim job / write draft" --> M
  W -- "info + caption (yt-dlp), download for Instagram / Facebook / TikTok" --> S[Instagram / Facebook / TikTok / YouTube]
  W -- "YouTube URL, video file or text" --> G[Gemini API<br/>+ Files API]
```

Three processes, one codebase:

| Process | Job |
|---|---|
| **client** | The React app. Talks only to the API. |
| **API** | Express. Validates input, reads and writes Mongo, creates import jobs. Never calls Gemini or downloads anything, so it always answers fast. |
| **worker** | A loop that claims import jobs from Mongo, does the slow work and writes the result back. Started with its own command; can crash or be restarted without touching the API. |

Mongo is the only shared state. There is no Redis, no queue service and no object storage.

Online (M11), the API and the worker are two process groups of one image on Fly.io, the API
also serves the client's build, and Mongo is Atlas: §15.

## 4. The import pipeline

### 4.1 Flow

1. The client sends `POST /api/imports` with `{ type: "link", url }` or `{ type: "text", text }`.
   The API validates it, finds a link's platform (`instagram | facebook | tiktok | youtube`), checks the
   daily cap, creates an import with
   `status: "pending"` (past a cap, kept for tomorrow instead: `failed` with `heldForTomorrow`,
   D57) and answers **202** with the import.
2. The worker **claims** the job, then:
   - **Every link** → read the post's info with `yt-dlp`: its length, checked against the
     limit, and its **caption**, which often holds the full recipe with quantities (D15).
   - **YouTube** → no download: send the URL to Gemini directly (Gemini can watch public
     YouTube videos). When YouTube refuses `yt-dlp` (its bot check, from a datacenter), the
     length, caption and picture come from the YouTube Data API instead (D60).
   - **Instagram / Facebook** → one `yt-dlp` call reads the info and downloads to a temp
     folder (100 MB at most, when the platform says the size); upload to the **Gemini Files
     API**. Instagram doesn't report a length, so for it the length is checked after the
     download with `ffprobe` (the spike found reels of 3–11 MB); a long Facebook video is
     downloaded before it's turned down. A post with no video (a photo post) is read from its
     caption alone.
   - **Text / screenshots** (fallback) → send them to Gemini as they are: no `yt-dlp`, no
     video. Pasted text is the post's text, so it's fenced as data like a caption (§9).
3. Gemini gets the video and the caption together and returns JSON that matches our recipe
   schema (structured output), with the fields it was unsure of marked (§6, §9). The worker
   **validates it with Zod**, makes the thumbnail (§5), saves `draft` on the import, sets
   `status: "ready"`.
4. **Cleanup in `finally`**: delete the temp file and the Gemini file. Media lives for about a minute.
5. The client polls `GET /api/imports` (all of them in one request) every 2 s while any is
   pending or processing, then stops; a ready one is opened for review.
6. The user edits and approves → `POST /api/imports/:id/approve` → a recipe is created (with
   the draft's nutrition estimate, which the form doesn't edit) and the import is deleted (§4.4).

### 4.2 States

```mermaid
stateDiagram-v2
  [*] --> pending: POST /imports
  pending --> processing: worker claims (lease)
  processing --> ready: draft saved
  processing --> pending: error, attempts < 3 (retry with backoff)
  processing --> failed: error, attempts = 3
  processing --> failed: not a recipe, or too long (no retry)
  processing --> processing: lease expired (worker crashed), claimed again
  processing --> failed: lease expired on the 3rd attempt
  failed --> pending: user clicks Retry
  ready --> [*]: approve → recipe created, import deleted
  ready --> deleted: discard
  failed --> deleted: dismiss
  pending --> deleted: Pinch it's Undo
  processing --> deleted: Pinch it's Undo (the attempt saves nothing)
  deleted --> ready: Undo a discard (restore)
  deleted --> failed: Undo a dismiss (restore)
  deleted --> [*]: an hour later (TTL)
```

"Deleted" isn't a status: it's `deletedAt` set on the import, whatever its status, which restore
unsets (D27). Every read leaves deleted imports out, the claim never takes one, and the worker's
writes skip one, so an import deleted while it's processing never turns ready.

`step` (`fetching | analyzing`) is shown inside `processing` for progress. The extractor sets
it as each part starts (a link is fetched, then analyzed; a text is only analyzed), only while
the attempt still holds the job, as every worker write. A claim starts it empty, and every end
of an attempt clears it.

### 4.3 Worker mechanics (the queue lessons)

- **Atomic claim.** One `findOneAndUpdate` both finds and takes a job, so two workers can never
  take the same one:
  ```js
  findOneAndUpdate(
    { $or: [
        { status: "pending", nextAttemptAt: { $lte: now } },
        { status: "processing", leaseUntil: { $lt: now } },   // a crashed worker's job
    ] },
    { $set: { status: "processing", leaseUntil: now + 3min }, $inc: { attempts: 1 },
      $unset: { step: "" } },                                   // a crashed attempt's step
    { sort: { createdAt: 1 } },
  )
  ```
- **Lease.** If the worker dies mid-job, `leaseUntil` passes and the job is claimed again (the
  same idea as an SQS visibility timeout).
- **Deadline.** A whole attempt must finish inside its lease, or a second worker would claim a
  job that is still running. So each attempt has a deadline under the lease (about 150 s),
  and every external call in it (`yt-dlp`, the YouTube Data API, upload, Gemini) has a timeout
  inside that. In the
  spike one Gemini call hung for 27 minutes. A timeout is a failed attempt and retries as usual.
- **Retries with backoff.** A failed attempt goes back to `pending` with `nextAttemptAt` = now +
  10 s, then 60 s; when the site refused Pinch (Instagram's rate limit, TikTok's block, YouTube's bot check
  or its Data API's quota, `BlockedError`, §15.6, D60),
  5 then 15 minutes, as such a block lasts minutes. After 3 attempts → `failed` with a readable
  `error` (for a refused one, "The site wouldn't let Pinch in just now. Retry later, or upload
  photos of the recipe."). A failure no retry can
  fix (not a recipe, a video over 5 minutes) fails the import at once, with its own message
  and `noRetry: true` (D23): the list offers only Dismiss, and the API refuses its retry. A
  job whose worker died on its third attempt is failed when it's claimed again, not run a
  fourth time.
- **Back-pressure.** At most **2 jobs at a time** per worker, to stay within Gemini rate limits.
- **Idle polling.** With nothing to do, the worker checks again after 1 s.
- **Errors don't stop it.** A database error (Mongo restarting) is logged, and the loop tries
  again after 1 s, rather than end the worker: in development nothing would start it again. A
  job it held is claimed again when its lease runs out.
- **Stalled.** An import still unclaimed 5 minutes after it was due (`nextAttemptAt`, or a
  held one's `leaseUntil`) means no worker is running: the API marks it `stalled`, and the
  client says so and offers Dismiss instead of "working on it" forever. Not exact: with more
  than about four links queued ahead (two at a time, up to 150 s each), a waiting one shows as
  stalled though the workers are busy. Fine for one user; a worker heartbeat would be exact.
- **Expiry.** Every import has `expiresAt` = 7 days; a **TTL index** makes Mongo delete abandoned
  imports by itself.
- **Deleted while it runs** (D27). DELETE only sets `deletedAt`. The claim asks for jobs without
  it, and every write of an attempt (step, picture, draft, failure, retry) matches the job only
  while it's still `processing`, at this attempt's count, and not deleted. Each check-and-write
  is one document's `updateOne`, atomic without a transaction (D9): a delete lands wholly before
  a write (which then updates nothing) or after it (a ready, deleted import: never shown, and
  gone with the TTL). So Pinch it's Undo, at any moment, means the draft never shows.

### 4.4 Approve is idempotent

Approve does two writes: create the recipe, delete the import. A crash between them must not
create a duplicate recipe when the user clicks again.

- The recipe stores `sourceImportId` under a **unique, sparse index**.
- Approve: insert the recipe; on duplicate-key error (`11000`) treat it as "already done"; then
  delete the import. The recipe's `source` is the import's link and platform.
- Repeating approve always ends with exactly one recipe and no import. No transaction and no
  replica set needed. (Chosen over a transaction: §8, decision D9.)

### 4.5 Link extraction risks

| Source | How | Risk |
|---|---|---|
| YouTube | Gemini reads the URL; `yt-dlp` reads the length and caption | Low; public videos only |
| Instagram reel/post | `yt-dlp` download | Medium: breaks when Instagram changes; public posts needed no cookies in the spike; a grey area under Instagram's terms — acceptable for a personal POC, not for a product |
| Facebook reel | `yt-dlp` download | Same as Instagram |
| TikTok video | `yt-dlp` download, passing as a browser (`curl_cffi`, D59) | Medium: TikTok's challenge changes, so `yt-dlp` and `curl_cffi` are raised together; photo posts refused |
| Stories | Not supported from a link | Use the screenshot fallback |

**The spike (M0)** measured this before building anything else: 12 real links (6 YouTube, 3
Instagram, 3 Facebook). `yt-dlp` read all of them without cookies; Gemini turned 10 into
recipes, correctly rejected one promo, and one call hung. Results and findings are in
`docs/spike-results.md`.

### 4.6 A link pinched before (D28; L1 and L2 built in M9)

Every link import carries `linkKey`, the post it points to: `instagram:C9x…`, `youtube:abc`,
`facebook:123…` (`shared/src/linkKey.ts`: Instagram's `/reel/`, `/reels/`, `/p/` and `/tv/`,
also under the author's name (`/chef/reel/…`); YouTube's `shorts/`, `watch?v=`, `youtu.be/`,
`embed/` and `live/`; Facebook's `/reel/`, `watch?v=`, `video.php?v=` and `/<page>/videos/`). A
link with no id we know (`fb.watch/…`, Facebook's `share/r/…` and `story.php?story_fbid=…`) keys
as `url:` plus its host (lower case, without `www.` or `m.`), its path and its query, without the
hash and the share and tracking parameters (`utm_*`, `igsh`, `si`, `fbclid`, `mibextid`,
`feature`, `ref`…), the rest sorted: the query may name the post, and merging two posts would
stop the user pinching the second, while splitting one only costs a Gemini call. Approve copies
it to the recipe's `source.linkKey`, as All recipes' Save does (§14.1). The key is stored, and sent only by All recipes (D61), and
there only a site's key (`instagram:…`, `youtube:…`, `facebook:…`, `tiktok:…`): a `url:` key is
the link itself, less its tracking, and can name who shared it, so such a post isn't on the shelf.
(It's read with a pattern, not `URL`: `shared/` is plain ES.)

1. **This user has it (L1).** `POST /api/imports` looks first: a recipe of theirs with that key
   (not deleted), or an import of theirs with it that is pending, processing or ready, answers
   **409** `{ error: { code: "link_pinched_before", message }, existing }`
   (`DuplicateLinkSchema`): `existing` is `{ kind: "recipe", id, title }` or `{ kind: "import",
   id, status, title?, lookAt? }`, a ready draft's title and its count of things to look at. It's
   answered before the daily cap is counted, so nothing is queued or counted. The client shows it
   as a toast, not an error: "Already in My recipes · Shakshuka" (View), "Already pinching it" ("It's in your queue"),
   "Shakshuka is ready to review" (Review). A deleted recipe and a failed import don't count:
   pinching again is asking for it again, so the new import deletes (D27) the failed ones of that
   link, whose Retry would make a second recipe. Two tabs pasting the same link at the same
   instant can still make two imports (a partial index can't say "only the active ones"), and so
   can pinching a discarded link again, then pressing the discard's Undo: rare, and harmless. `npm run db:backfill-link-keys` gives the key to the links and recipes saved
   before L1.
2. **Anyone has it (L2).** The shared `links` collection keeps the model's answer for each post:
   one document per `{ key, version }`, with no owner. After the worker claims a link import it
   looks there: on a hit it checks the draft with `RecipeDraftSchema` (one that no longer reads
   is a miss), copies it and the pictures into the import with the same fenced write as any
   attempt (§4.3) and makes it ready: no `yt-dlp`, no Gemini, and the user reviews it as any
   draft. On a miss it runs as now and, when the answer is a recipe, upserts it
   into `links` (a fresher answer replaces an older one, whole), once it has reached the import:
   an answer for a job deleted meanwhile isn't kept. A job with no `linkKey` (from before L1)
   isn't looked up. `links` is a cache, not a queue: nothing claims, leases or retries it, and the
   queue stays `imports`. The worker logs `cache hit` with the key, never the user.

- **The version** is a short hash of the model, the prompt and the response schema
  (`EXTRACTION_VERSION`: the first 12 hex characters of SHA-256 over the three, in
  `geminiExtract.ts`), so a change to any of them stops old answers matching, with no bump to
  forget. The fake extractor's is `fake-1`, so its answers never mix with Gemini's. The API and
  the worker both read it from `EXTRACTION[EXTRACTOR]` (`server/src/extraction.ts`): each reads
  `EXTRACTOR` from the same `.env`.
- **Only recipes are kept:** a failure, "not a recipe" and "too long" never are. Text and
  screenshot imports are never looked up or kept: they're one user's own.
- **Copies, not references:** a user's import and recipe get their own copy, so editing,
  tagging or deleting theirs never touches the shared answer or anyone else's.
- **Free:** a hit costs no Gemini call, so it doesn't count against the daily cap (D22) or the
  global one (D30). `POST /api/imports` does the same `{ key, version }` lookup to decide, after
  L1's 409 and before either cap is counted; if the answer arrives between the two, the import is
  at worst one free Gemini call. Free hits are bounded only by the API's request rate. Retry is counted as before: a failed link is rare, and its
  retry is one route more to change for little.
- **Private posts never reach it:** the worker fetches without logging in, so only public posts
  are ever read.
- **A wrong answer** is served to everyone until the prompt or the model changes; for now
  `npm run links:forget <url>` removes one (L2). Already-ready drafts don't seed the cache: it
  fills from new imports.

## 5. Thumbnails

Media is thrown away, but a good-looking list needs images, so each recipe keeps **one tiny
thumbnail** inside its document: WebP inside 400 × 500 (its own shape kept), 20–40 KB, made
with `sharp`, with its width and height so the page keeps its place before it loads, and
beside it (`small`) the queue's tile: 160 × 200 cropped to it (the 64 × 80 tile at 2.5× DPR),
a few KB, made at the same time, so the queue's pictures don't compete with the entry JS
(docs/metrics/m08.md; My recipes' cards and a recipe's page are bigger and keep the picture). The
worker saves it on the import as soon as it has it (as the step), reading at most 5 MB, from
https, with no redirect; approve copies it to the recipe, and editing keeps it (D20). Making it
never fails an import: no picture, no thumbnail.

| Source | Thumbnail from |
|---|---|
| Instagram / Facebook / TikTok / YouTube | The post's own picture (`yt-dlp`'s `thumbnail`: the reel's cover, YouTube's image), fetched at once (the platforms' links expire) and resized. A YouTube Short's cover as named (`maxresdefault`) is 16:9, the portrait video between blurred copies of it; YouTube keeps the same cover in the video's own shape (`oardefault.jpg`, an undocumented name, there only for a portrait video), so it's asked for first, and a landscape video's 404 (about 1 KB) leaves its cover (M11's UI review). Chosen over a frame cut with `ffmpeg`: the cover is the picture the author chose, and one path serves all four |
| Screenshots | The first screenshot, resized |
| Text / manual | None → the recipe's emoji on a soft tile (D25) |

Served by `GET /api/recipes/:id/thumbnail` (a draft's by `GET /api/imports/:id/thumbnail`) with
long cache headers; `?size=small` sends the tile, or the picture when it was made before tiles
(no migration: the browser shrinks it, as before). Every query that answers recipes or imports
leaves both images out, so list responses stay small.

## 6. Data model (MongoDB)

```ts
User {                             // M9 (§8.3, D29)
  _id, email,                      // lowercase, unique
  name, createdAt,
  passwordHash?,                   // argon2id; none for an account made with Google
  googleId?,                       // Google's "sub"; set by a Google sign-in
  picture?,                        // Google's profile picture (https, *.googleusercontent.com), for
                                   // the avatar; set or removed by each Google sign-in (§8.3)
  language?: "en" | "he"           // M10: the interface's language (§16, D40); none reads as "en"
  avatar?                          // the drawn avatar picked (D62), an AvatarSchema id; shown before
                                   // Google's picture; none (or null) is that picture, else the
                                   // dumpling. A Google sign-in leaves it as it was
}

Session {                          // M9: a signed-in browser (§8.3)
  _id, userId,
  tokenHash,                       // SHA-256 of the cookie's token; the token itself is never stored
  createdAt, expiresAt             // TTL
}

PasswordReset {                    // M11: a link to set a new password (§8.3, D33)
  _id,                             // the user's id: one live link per account
  tokenHash,                       // SHA-256 of the emailed token, as a session's
  createdAt, expiresAt             // TTL: an hour later
}

LoginAttempt {                     // M9: the login rate limit (§8.3)
  _id: "email a@b.com 2026-11-11T10:05",   // what is counted ("ip …" or "email …") and its minute
  tries, expiresAt                 // TTL: two minutes later
}

Link {                             // L2: the model's answer for a public post, shared (§4.6, D28)
  _id, key, version,               // unique together: "instagram:C9x…", EXTRACTION_VERSION
  platform,                        // not the link: its tracking parameters can name who shared it
  draft: RecipeDraft,
  thumbnail?: { webp: Binary, small?: Binary, width, height },
  model, extractedAt
}

Recipe {
  _id, ownerId, title, description?,
  ingredients: [{ name, quantity?, unit?, note? }],   // quantity is text: "1/2", "a pinch"
  steps: [string],
  tags: [string],                  // "cuisine:italian", "flavor:spicy" — see §7
  servings?, prepMinutes?, cookMinutes?,
  nutritionPerServing?: { calories, proteinG, carbsG, fatG },   // always Gemini's estimate (D14)
  emoji?: "🍲",                    // its face without a picture (D25): the model's, or its title's
  thumbnail?: { webp: Binary, small?: Binary, width, height },   // the images left out of every query that answers
  source: { type: "instagram" | "facebook" | "youtube" | "tiktok" | "text" | "image" | "manual", url?, linkKey? },   // linkKey: L1 (§4.6)
  sourceImportId?,                 // unique + sparse (§4.4)
  createdAt, updatedAt,
  deletedAt?                       // set by DELETE, unset by restore; TTL an hour later (D27)
}

Import {
  _id, ownerId,
  status: "pending" | "processing" | "ready" | "failed",
  step?: "fetching" | "analyzing",
  input: { type: "link" | "text" | "images", url?, platform?, text?, count?, images? },
  linkKey?,                        // a link's post (§4.6, L1)
  attempts, nextAttemptAt, leaseUntil?, error?, noRetry?,
  draft?: RecipeDraft, thumbnail?: { webp: Binary, small?: Binary, width, height },   // named as on a recipe
  pictures?: [{ webp: Binary, width, height }],   // other pictures to choose from (D58), served by place
  createdAt, updatedAt, expiresAt,  // TTL
  deletedAt?                       // as a recipe's (D27)
}

RecipeDraft = RecipeInput + {
  nutritionPerServing?,
  emoji?,                          // one food emoji for the dish (§9, D25)
  uncertain?: [{ path, reason }]   // "things to look at": up to 10 (§9); for the review only
}

Usage {                            // the daily cap (D22), and the global one (D30, M9)
  ownerId, day: "2026-11-07",      // the UTC day; ownerId "all" for the global count
  imports,                         // links pasted + Retry clicks that day
  expiresAt                        // TTL: two days later
}
```

A draft's `uncertain` marks the fields the model was unsure of, or couldn't find, with a short
reason: `{ path: "ingredients.3.quantity", reason: "the video says a can" }`. A path names a
field as the API's errors do (§8.1): `title`, `servings`, `prepMinutes`, `cookMinutes`,
`steps.N`, or `ingredients.N.quantity` / `.unit` / `.name`. They're a hint, so they never fail
a draft: a reason is cut to 200 characters; a list that isn't one (null, a mark with no path or
reason) is dropped whole; a mark that names no field of the draft (malformed, or past the last
step), has an empty reason or repeats a field is dropped; the first 10 are kept. The draft's
schema checks them when the worker saves the draft and again whenever the API reads it. A saved recipe doesn't keep them: approve takes the form's
recipe (§8), which has no marks.

A recipe's `emoji` is its face when it has no picture (D25): one emoji, which the model picks for
the draft and approve copies, as the nutrition; a recipe written by hand gets the one its title
names, from a short list of dishes in English and Hebrew (`server/src/titleEmoji.ts`: "soup" 🍲,
"סלט" 🥗; the first match in the list wins), or none. Like the marks it is a hint, so it never
fails a draft: the check keeps exactly one pictographic grapheme (an emoji, a ZWJ sequence or one
with a skin tone, at most 16 code units) and drops anything else, flags and keycaps included,
whenever the schema reads it; a browser without `Intl.Segmenter` drops them all. The user doesn't
write it, and editing keeps it (D20); a recipe with none (saved before it, or a title the list
doesn't know) shows a cooking pot, with Pinch's sparkles beside it when it came from a video (§14).

Uploaded screenshots for the fallback (up to 4 PNG, JPEG or WebP files, each made a JPEG at
most 1600 px on a side by the API: typically 200–400 KB, under 2 MB at worst) are held on the import (`input.images`) only until the draft is made:
a failed attempt keeps them for the next try; the import's TTL deletes them in any case.
Every query that answers imports leaves them out.

### Indexes

| Collection | Index | Serves |
|---|---|---|
| recipes | `{ ownerId: 1, tags: 1, createdAt: -1, _id: -1 }` | My recipes, filtered by tags, newest first |
| recipes | `{ ownerId: 1, createdAt: -1, _id: -1 }` | My recipes, no filter, cursor pagination |
| recipes | `{ ownerId: 1, title: 1, _id: 1 }`, collation `en`, strength 2 | My recipes A–Z, whatever the case |
| recipes | `{ ownerId: 1, title: "text", "ingredients.name": "text" }` | Text search inside my recipes |
| recipes | `{ sourceImportId: 1 }` unique, sparse | Idempotent approve |
| recipes, imports | `{ deletedAt: 1 }` TTL (`expireAfterSeconds: 3600`), partial: only documents that have it | A deleted one goes for good an hour later (D27); no read can use it, so it never competes with the others |
| imports | `{ status: 1, nextAttemptAt: 1 }` | The worker's claim query |
| imports | `{ ownerId: 1, createdAt: -1, _id: -1 }` | "My imports" list in the UI |
| imports | `{ expiresAt: 1 }` TTL (`expireAfterSeconds: 0`) | Automatic cleanup |
| usage | `{ ownerId: 1, day: 1 }` unique | Today's count (the daily cap) |
| usage | `{ expiresAt: 1 }` TTL | Old days go |
| recipes | `{ ownerId: 1, "source.linkKey": 1 }`, partial: only those that have it | "Already in My recipes" (L1) |
| imports | `{ ownerId: 1, linkKey: 1 }`, partial: only those that have it | "Already pinching it" (L1) |
| links | `{ key: 1, version: 1 }` unique | The worker's lookup and upsert (L2) |
| links | `{ key: 1, extractedAt: -1, _id: -1 }` | All recipes: each post's newest answer (D61) |
| recipes | `{ "source.linkKey": 1, ownerId: 1 }`, partial: only those that have it | All recipes: who saved each post (D61) |
| users | `{ email: 1 }` unique; `{ googleId: 1 }` unique, sparse | Sign-in (M9) |
| sessions | `{ tokenHash: 1 }` unique; `{ expiresAt: 1 }` TTL | Every request's user; old sessions go (M9) |
| loginAttempts | `{ expiresAt: 1 }` TTL (found by `_id`, so no other index) | Old minutes' counts go (M9) |
| passwordResets | `{ tokenHash: 1 }` unique; `{ expiresAt: 1 }` TTL (replaced by `_id`) | A reset link's lookup; old links go (M11) |

Every index is checked with `.explain("executionStats")`: expect `IXSCAN`, and
`totalDocsExamined` close to `nReturned` (a search fetches each match twice, by the text match
and the not-deleted check, D27: still only the matches).

**Sample data:** `npm run db:seed <email>` adds ten sample recipes for that account (sign up
first, §8.3), so the list, search and filters have something to find; each e2e file's user gets
the same ten through the API (`e2e/fixtures.ts`). Each sample has a fixed id and is written only
when it's missing: running it again leaves an edited sample as it is, and puts back one that was
deleted. The fixed ids make them one account's per database: seeding a second fails.

## 7. Find

**Tags are one flat array of `facet:value` strings.** MongoDB can't put two array fields in one
compound index ("parallel arrays"), so separate `cuisine[]` and `flavor[]` arrays could not be
indexed together. One array can.

Facets and their allowed values (fixed lists, so filters stay clean; the AI must pick from them;
the user can also add tags of their own to a recipe, `custom:<words>`, D53):

| Facet | Values (first draft) |
|---|---|
| `cuisine` | italian, asian, middle-eastern, mexican, american, french, indian, mediterranean, other |
| `meal` | breakfast, lunch, dinner, snack, dessert, drink |
| `diet` | vegetarian, vegan, gluten-free, dairy-free, kosher-dairy, kosher-meat, parve |
| `flavor` | sweet, savory, spicy, sour, smoky, fresh |
| `fit` | quick, weeknight, meal-prep, party, kids, healthy, comfort |

Queries:

- **Filters only:** `{ ownerId, tags: { $all: [...] } }`, sorted by `createdAt: -1`, **cursor
  pagination** on `(createdAt, _id)`: the next page asks for items older than the last one seen.
  (`skip` reads and throws away every skipped document, so it gets slower page by page.)
- **The cursor** is the last recipe's `(createdAt, _id)`; the next page is
  `{ $or: [{ createdAt < c }, { createdAt = c, _id < id }] }` plus a plain `createdAt ≤ c`.
  Without that range, Mongo's chosen plan scanned the index from the newest recipe and dropped
  the pages before (`explain`: 101 documents read for a page of 51). A page asks for 51 and
  answers 50, so `nextCursor` is null on the last page instead of pointing at an empty one.
- **Tags:** the index holds one entry per tag of a recipe (multikey), so with two tags the scan
  reads the recipes with the **first** tag of `$all` and checks the other on each; Mongo doesn't
  pick the rarer one. With every recipe a dinner and half Italian, `cuisine:italian,meal:dinner`
  reads 51 documents for a page of 51 (`explain`, in a test), `meal:dinner,cuisine:italian`
  reads 101. Either is fast at this scale, and never more than my recipes with that one tag; if
  it matters later, the route can put the narrower facet first.
- **Sort, Time and Source** (M8 F1): `sort` is `newest`, `quickest` or `az`; left out, newest
  first, or with a search, the best match first. Each order sorts by one value, then `_id` the
  same way, and the cursor is the order, that value and the `_id` (`newest:<ms>_<id>`,
  `quickest:<minutes>_<id>`, `az:<title>_<id>`), so a cursor sent with another order is a 400. A–Z ignores case (a collation, `en` strength
  2, and an index with the same one). A recipe's time is prep and cook together, or the one it
  has; one with neither counts as longer than any (Quickest puts it last, a time filter leaves it
  out). No recipe stores that sum, so `time=15|30|60` is an `$expr` and Quickest an `$addFields`
  before the sort: both read every one of my recipes the other filters leave, rather than an
  index (one household's library: hundreds, at most a few thousand). `source=instagram,manual`
  is any of the sources (D52: `image` is a recipe from pictures; `manual` is "By me", and finds
  pasted text too). The query is one aggregation, so every filter and order goes together.
- **Text search:** `{ ownerId, $text: { $search: q } }` plus the same filters; its 50 best
  matches by text score (`_id` breaks ties), best first, or in the order asked when `sort` is set. At POC scale
  that is enough; no deep pagination for search. A recipe matches if any word of `q` is in its
  title or an ingredient's name. The text index
  stems English ("eggs" finds "egg"); Mongo has no Hebrew stemmer, so Hebrew matches whole
  words only ("חריף" doesn't find "חריפה"). Quotes ask for a phrase and a leading "-" leaves a
  word out (Mongo's `$search` syntax); a search of only stop words ("the") finds nothing.
  Smarter search is semantic search, later (§1).

## 8. API

All under `/api` (the health routes too, so the Vite proxy covers everything), JSON, errors as
`{ error: { code, message } }` (plus `fields` for invalid input, §8.1). `ownerId` always comes from
the request's user (§8.3), never from the body or the URL.

```
GET    /api/health                     the process is up
GET    /api/ready                      the database is reachable

GET    /api/recipes?q=…&tags=cuisine:italian,flavor:spicy&source=instagram,manual&time=30&sort=quickest&cursor=…   → { items, nextCursor } (no sort: newest first, or with q the best match first)
GET    /api/recipes/count              → { count }: the user's recipes, for the My recipes tab (a count needs no page)
POST   /api/recipes                    create by hand (its emoji from its title, §6)
GET    /api/recipes/:id
PUT    /api/recipes/:id                replace what the user can edit (the form sends it all; the last save wins: §11)
DELETE /api/recipes/:id                kept an hour, to undo (D27) → 204
POST   /api/recipes/:id/restore        Undo of a delete → 200 recipe (404 once it's gone for good)
GET    /api/recipes/:id/similar        → { items }: up to 4 of the user's other recipes like it (D51)
GET    /api/recipes/:id/thumbnail      image/webp (?size=small: the 160 × 200 tile, §5)

GET    /api/explore?lang=he&sort=popular&cursor=60   → { items, nextCursor }: All recipes, the posts people saved (D61, §14.1); lang en, he or all (the default), sort popular (the default) or newest, cursor an offset
GET    /api/explore/:key            → a post's preview (X2): its newest answer, read only, with `saves` and the user's own copy (`myRecipeId`); 404 when nobody saved it, or the key isn't a site's (`url:…`, §4.6)
POST   /api/explore/:key/save       → 201 the user's recipe, made at once from the post's newest answer (§14.1); 409 `link_pinched_before` when they have it (L1); 404 as the preview
GET    /api/explore/:key/thumbnail  image/webp, as a recipe's (?size=small), kept a day: a newer answer can bring another picture; on the shelf as the post is, asking only whether anyone saved it (a grid asks for dozens at once)

POST   /api/imports                    { type: "link", url } | { type: "text", text }  → 202 import (past the user's daily cap or everyone's, D30, kept for tomorrow, D57: failed with `heldForTomorrow`, for Retry; 409 { existing } when this user has the link, L1)
POST   /api/imports/screenshots        a form: up to 4 images (10 MB each) as "images"  → 202 import { type: "images", count } (past a cap, kept for tomorrow as a link is, D57)
GET    /api/imports                    my imports that are not done yet (a ready one's draft with its marks: the queue counts them)
GET    /api/imports/:id                status, step, error, draft (with its uncertain marks, §6)
GET    /api/imports/:id/thumbnail      image/webp: the draft's picture (?size=small: the queue's tile, §5)
GET    /api/imports/:id/pictures/:n    image/webp: the draft's other picture n, from 0 (D58; 404 when there's none)
POST   /api/imports/:id/approve        the edited draft, as POST /api/recipes, and `picture`, the other picture chosen by its place (D58); nutritionPerServing, the emoji and the thumbnail from the stored import (D20: the cover, or the picture chosen), the marks dropped → 201 recipe (409 if not ready)
POST   /api/imports/:id/retry          failed → pending, attempts, error and noRetry cleared → 202 (409 if not failed, or noRetry)
POST   /api/imports/:id/translate      { to: "en" | "he" } → 200 import: the draft in that language, units converted, the worker's kept as `original` (`translatedFrom` says its language); the original or the last translation back with no call; not counted in the day's imports, 3 calls a draft (429 `translate_limit`); 409 not ready, or its language unknown (`language_unknown`); 503 without Gemini's key (D56)
POST   /api/recipes/:id/translate      { to } → 200 recipe: a saved recipe, the same way (D56): its original and translation kept on it, carried from the import by approve; a recipe with no language (from before, or written by hand) is taken by its title's letters; not an edit (its date stays, D50)
DELETE /api/imports/:id                discard / dismiss / Pinch it's Undo: kept an hour (D27) → 204
POST   /api/imports/:id/restore        Undo of a discard or a dismiss → 200 import, as it was

POST   /api/auth/signup                { email, password, name, language? } → 201 me, signed in (M9; language: the page's, M10; 409 when the email has an account; 429 past 10 a minute per IP)
POST   /api/auth/login                 { email, password } → 200 me (401 the same for either wrong; 429 past the rate limit)
POST   /api/auth/logout                → 204 (with Content-Type: application/json, else 415)
GET    /api/auth/me                    → 200 { id, email, name, language, avatar, picture? } (null signed out, §8.3; language: M10; avatar: D62)
PATCH  /api/auth/me                    { language?: "en" | "he", avatar? } → 200 me, and the pinch_lang cookie (M10, §16; avatar: a drawn one's id, or null for Google's picture, D62; JSON only, 401 signed out, 400 any other field or value, or neither)
DELETE /api/auth/me                    Delete account: its recipes, imports, usage, sessions and the account → 204, cookies cleared (D54; JSON only, else 415; 401 signed out)
GET    /api/auth/providers             → 200 { google: boolean } (Google is on only with its settings)
GET    /api/auth/google?next=…&lang=…  → 302 to Google (404 without Google's settings; counted as a login per IP; lang: the page's, for a new account, M10)
GET    /api/auth/google/callback       → signed in, 302 to next; a failure → 302 /login?error=google&reason=… (counted per IP too)
POST   /api/auth/forgot                { email } → 202, the same whether or not it has an account; emails a reset link if it has (M11; 429 past the rate limit)
POST   /api/auth/reset                 { token, password } → 200 me, signed in, every other session ended (400 `reset_expired` for a used or expired link; 429 past 10 a minute per IP)
```

One set of **Zod schemas** defines the Gemini output, the API input and the TypeScript types,
so they can't drift apart.

### 8.1 Validation

Every request body and query string is parsed with Zod before it reaches the handler. Invalid
input → 400 `invalid_input` with `fields`: each failed field by its path and a message the form
can show, e.g. `{ "title": "Give the recipe a title.", "ingredients.0.name": "Name the
ingredient." }`. A missing body, or one that isn't JSON → 400 `bad_request`; too large → 413
`too_large`.

The form checks with the same schema before it sends (shared `fieldErrors` builds `fields` on
both sides), so the user sees the API's messages without a round trip; the API's 400 is still
shown the same way, under the field it names.

### 8.2 Errors

Handlers throw; one Express error middleware turns errors into the JSON shape above and logs
them. No try/catch in each route.

### 8.3 Accounts (M9, D29)

Until M9 a small middleware set `req.userId` from config `DEV_USER_ID`. Every query already
filtered by `ownerId: req.userId`, so M9 changed **only that middleware**: `requireUser`
(`server/src/requireUser.ts`), in front of `/api/recipes` and `/api/imports`, reads the session
(`currentSession`: one lookup by the token's hash, not the account) and sets `req.userId`; a
request without a live session gets 401 `signed_out`. The health routes and `/api/auth/*` stay
open; `GET /api/auth/me` answers 200 with the user, or with `null` when nobody is signed in:
signed out is a state every signed-out page asks about first, not an error (a 401 is logged in
the browser's console). Another user's recipe or import is a 404, as before. The worker is unchanged: it reads
`ownerId` from each job.

- **Sign-up is open:** email and password, or Google. Each account has the daily cap of 20
  (D22); a global daily cap on Gemini calls (D30) bounds what many accounts can spend.
- **Passwords:** argon2id (`@node-rs/argon2`, its default parameters: prebuilt, no compiler);
  emails stored lowercase; at least 8 characters (and at most 200), no other rules. A second
  sign-up with an email answers 409. Sign-ups are limited to 10 a minute per IP, counted before
  the hash: each hash takes 19 MiB, so a burst could exhaust the server's memory.
- **Sessions:** a random 32-byte token (base64url) in a `pinch_session` cookie,
  `HttpOnly; SameSite=Lax; Path=/`, 30 days' `Max-Age`, and `Secure` in production
  (`NODE_ENV`); development and tests run on `http://localhost`, so the API turns it off there,
  while `createApp` defaults to Secure, so a caller who forgets gets the safe one; the database keeps only its
  SHA-256 hash in `sessions`, with `expiresAt` 30 days out and a TTL index. A session past its
  `expiresAt` counts as none before the TTL deletes it. Beside it, a **hint cookie**,
  `pinch_signed_in=1` (`SameSite=Lax; Path=/`, the same `Max-Age` and `Secure`, but not
  `HttpOnly`): set with every session (and by `me` for a session that lacks it), cleared by logout, and cleared by any answer to a request
  without a live session (`requireUser`'s 401, `me`'s `null`). `index.html` reads it in a tiny
  inline script and preloads `/api/imports` only when it's there, and `main.tsx` waits for the
  queue before rendering `/` only then, so a signed-out page asks for nothing that would answer
  401. It's only a hint: it holds nothing secret, and the API decides
  from the session alone; a wrong hint costs at most one unused preload, or the queue asked a
  moment later. Online, the page's Content-Security-Policy allows this script by its hash, which
  the API computes from the file it serves (§15.4). A new session on every sign-in, which
  ends the browser's previous one if it sent its cookie; logout deletes it and clears the cookie. `currentUser` (`server/src/session.ts`) reads the cookie
  with a few lines, not a package.
- **The language cookie (M10, §16.2):** `pinch_lang=en|he`, as the hint is (`SameSite=Lax;
  Path=/`, `Secure` in production, not `HttpOnly`, nothing secret), but a year's `Max-Age` and
  **kept by logout**: the device stays in the last language, so Log in shows in it. The API
  sets it from the account with every sign-in, every `PATCH /api/auth/me`, and every `me` with a
  user whose request's cookie doesn't already say the account's language (as the hint, set only
  when missing); signed out, the page's switch sets it (`document.cookie`). The same inline
  script reads it and sets `<html lang dir>` before the first paint. The account decides once
  someone is signed in; the cookie only says it early.
- **Login:** the same 401 for a wrong email or a wrong password; an unknown email is still
  checked against a fixed hash, so the time doesn't tell which emails have accounts. A rate
  limit counted in Mongo (`loginAttempts`): 5 tries a minute per email and 20 per IP (a
  household shares one), each an atomic `$inc` on a document per key and minute, a fixed
  window, by a clock the app is given (tests pin it); past either, 429. Accepted for the POC:
  anyone can lock an email out for a minute at a time by failing 5 logins with it. The IP is
  Express's `req.ip`: `TRUST_PROXY` (config) is how many proxies stand in front of the API,
  default 0 (the connection's address; in development that's Vite's proxy, so everyone shares
  one); behind a real proxy it's set to that count, never `true`, which would let anyone pick
  their IP from `X-Forwarded-For`. An IPv6 address is counted whole, not by its /64, so someone
  with a /64 to rotate through gets many IPs' tries: the per-email limit still holds.
- **Google:** the OpenID Connect code flow with `state`, a `nonce` and PKCE (S256), written by
  hand in `server/src/google.ts` and `routes/google.ts`: two plain requests and `jose`'s
  `jwtVerify`, which checks the ID token's signature against Google's published keys (fetched
  once and kept; RS256 only), its issuer, its audience (our client ID) and its expiry; `openid-client` would
  hide the steps a learner should see, for no fewer lines. `GET /api/auth/google?next=…` (counted
  with the logins per IP) makes the state, nonce and code verifier, keeps them with `next` (made
  safe as the client's `nextPage` does, `//` after its dots included) in a `pinch_google` cookie (base64url JSON, `HttpOnly;
  SameSite=Lax; Path=/api/auth/google`, 10 minutes' `Max-Age`, `Secure` as the session's) and
  sends the browser to Google with `scope=openid email profile` and the verifier's SHA-256. The
  cookie needs no signature: it never leaves the browser but to these routes, no script reads
  it, and changing it gains nothing, as Google's answer must match it; and no collection is
  needed. A sibling subdomain could set ("toss") it, which a signature would stop; accepted, as
  Pinch has one origin and no subdomains of its own. `/callback` clears it (one use), counts
  with the logins per IP (`too_many_tries`), then checks in order: the cookie is there
  (`expired`), the state matches (`state`), a code came (`denied`: a refused consent), the
  exchange with the verifier (10 s at most) and the ID token (`token`; the log keeps jose's
  error code and message, not the error, which carries the token's claims), the nonce (`nonce`), `email_verified`
  (`unverified`); each failure goes to `/login?error=google&reason=<that word>`, never Google's
  own words. Its query (the code and state) is left out of the request's log line. Then the
  account: the one with this `googleId` (Google's `sub`); else the one with the email
  (lowercase) and no `googleId`, linked by storing it, which also **drops its password and ends
  its sessions**: Google proved the email is theirs, the unverified password hasn't (someone
  could have signed up with it first and waited); else a new one with Google's name and no
  password. An email whose account has another `googleId` can't sign in this way
  (`linked_elsewhere`). A new session, then a 302 to `next`.
  **The picture (the user, 2026-11-13):** the ID token's `picture` claim (it comes with the
  `profile` scope) is the avatar's (§14). It's kept as `picture` on the account only when it is an
  `https` address whose host ends `.googleusercontent.com`, Google's image host (Zod's `z.url`
  with a protocol and a hostname pattern, which reads the host as a browser does, and
  `normalize`, so it's stored as the parser writes it: `https:lh3…` becomes `https://lh3…`, not
  a relative address); anything else
  is as none and doesn't stop the sign-in, so the page never loads a picture from another origin.
  Every Google sign-in sets it again, or removes it when the claim is missing: Google's addresses
  change, and a picture the user removed on Google goes here too. All three ways in get it (a
  returning user, an account linked by its email, a new one); a password-only account has none.
  An account that later has a password too (a reset, M11) keeps it until its next Google sign-in:
  it's still that person's Google account, and nothing about the password says otherwise. `me`
  (and every answer that returns the user) includes `picture` when there is one. The routes take
  Google as a dependency of `createApp` (`google`, built by `googleFromConfig`), so the tests
  pass a fake exchange and need no network; `jose`'s check has its own tests with a key of
  their own. Without `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (in `.env`, set by the user)
  the routes are 404 and `GET /api/auth/providers` says `{ google: false }`. The redirect URI is
  `<PUBLIC_URL>/api/auth/google/callback`: `PUBLIC_URL` (config) is where the browser opens the
  app, by default Vite's `http://localhost:5173`, which proxies `/api`.

  **To turn on Google sign-in:**
  1. In Google Cloud Console, APIs & Services → Credentials, create an OAuth client ID of type
     **Web application** (the consent screen first, if asked: External, with your email as a
     test user).
  2. Add the authorised redirect URI `http://localhost:5173/api/auth/google/callback` (in
     production, `<PUBLIC_URL>/api/auth/google/callback`).
  3. Put its ID and secret in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  4. Restart the API (`npm run dev:api`).
- **CSRF:** SameSite=Lax, one origin (Vite proxies `/api` in dev), JSON-only mutations. Logout
  has no body, so it checks for `Content-Type: application/json` itself (415 without it): a form
  on another site can't send that, so it can't sign the user out. Delete account
  (`DELETE /api/auth/me`) checks it the same way.
- **The client:** Log in and Sign up pages (lazy chunks), each with "Continue with Google" under
  its button once `providersQuery` says Google is on (it asks only there): an outline button with
  Google's "G", a plain link to `/api/auth/google?next=<the page's next>`, as the sign-in is page
  loads, not a fetch. A failed one comes back to `/login?error=google`, which says "Couldn't sign
  in with Google. Try again." right above it, under a quiet "or" that sets it apart from the
  form's own button.
  `GET /api/auth/me` is a query (`meQuery`, preloaded by `index.html` with the queue, so it adds no
  round trip), and `SessionGate`, a layout route around each group of routes (D21), shows nothing
  until it answers (or, when it can't be asked, "We couldn't reach Pinch" with Try again, in Log in's frame, its
  message the alert), then
  sends a signed-out visitor to `/login?next=<the page>` and a signed-in one from `/login` or
  `/signup` to `next`. `next` is read as the browser reads it (`new URL`) and must stay on the
  site's origin, with a path that doesn't start `//` once its dots are resolved (`/.//x` is
  another site to a browser), else `/`. **A change of user is a new page:** Log in and Sign up load `next` (and
  Log out `/login`) with `location.replace`, so the new document asks again for what `index.html`
  preloads, now with the new cookie, and keeps nothing of the last user's (cached queries, toasts,
  module state). A session that ends mid-visit (any 401 from the API outside `/api/auth/*`,
  noticed in one place, `lib/api.ts`) isn't a new page: the client clears the cache and the toasts
  itself, and the gate goes to `/login?next=…`, so Log in comes back where it was. Except while a
  recipe form (written, edited or reviewed) holds changes: going to Log in would throw them away,
  whether the 401 is its Save's or a read's (the tab's queries are asked again as it's shown), so
  the form keeps every field and its Save says "You were signed out, so it wasn't saved." with
  **Log in** beside it (launch audit `edges-1`; the user's call on 2026-12-01: on a phone a second
  tab is a long way round). It opens a dialog: as the same account (its email is said, not asked),
  only the password, then **Log in and save** signs in without a new page and saves. Google is a
  trip there and back, so the form's values are kept in this tab first (sessionStorage, with the
  page and the account) and the same page takes them back once, for the same account and within
  15 minutes, as changes still to save ("Your recipe is back as it was. It isn't saved yet."): never
  sent without Save, and kept by "Leave site?", Cancel's question and the sign-out hold. Log out is in
  the avatar's menu, with the name and email; it lands on plain `/login`, without `next`: the
  user chose to leave, and the next person on the device shouldn't land on their page.
- **Password reset (M11, D33):** "Forgot password?" on Log in opens `/forgot`, which sends
  `POST /api/auth/forgot { email }`. It always answers **202** the same way, before anything is
  looked up or sent, so neither the answer nor its time tells who has an account. It's counted
  in `loginAttempts` as the logins are, whether or not the email has an account: 5 a minute per
  IP and 1 a minute per email (`forgot ip …`, `forgot email …`), 429 past either. Then, for an
  account with that email: a random 32-byte token (base64url), its SHA-256 kept in
  `passwordResets` under the user's id (one live link per account: asking again replaces it, so
  only the newest email works), `expiresAt` an hour out, with a TTL; and an email through Resend
  from `EMAIL_FROM` (`server/src/email.ts`: one `fetch` to Resend's API, no SDK, as `google.ts`;
  a dependency of `createApp`, so tests pass a fake that keeps what was sent). The link is
  `<PUBLIC_URL>/reset#<token>`: in the hash, so it never reaches a request log, ours included
  (the request line keeps the URL). "It works once, for an hour. If you didn't ask, ignore this
  email." The email is in the account's language (`language`, M10, §16.7): its subject and
  lines in English and Hebrew in `email.ts`, the Hebrew one `dir="rtl"`, the link `dir="ltr"`.
  A failed send is logged, without the token. With no `RESEND_API_KEY` nothing is sent;
  in development the link is logged instead, so the flow can be tried locally.
  `/reset` takes the token from the hash, asks for a new password (`new-password`, the sign-up
  rules) and sends `POST /api/auth/reset { token, password }`, counted per IP as sign-ups are
  (each hashes a password). The reset is found by the token's hash and deleted in one
  `findOneAndDelete` while `expiresAt` is ahead, so a link works once, even clicked twice at
  the same moment; none is 400 `reset_expired`: "This link has expired or was already used.",
  with a way to ask again. Then the password is hashed and set, **every session of the user
  ends**, and a new one starts: 200 me, and the page loads `/` (a change of user is a new page).
  An account made with Google (no password) may set one this way: the email proves the inbox
  is theirs, the proof Google's `email_verified` gives, so this isn't the unverified password
  that linking drops; the account then signs in either way. A reset also undoes the squatter
  M9 accepted: whoever signed up first with someone's email loses it to the inbox's owner, and
  their sessions end.
- **Delete account (D54):** in the avatar's menu, above Log out. It asks first, an AlertDialog
  that counts the recipes going with it ("Delete your account and all 12 recipes? This can't be
  undone."), and has no Undo. `DELETE /api/auth/me` deletes everything the account owns: its
  sessions, recipes, imports (with their photos: they're in the documents, §4.1, §5), daily
  counts and reset link, then the account. Not the shared `links` cache (§4.6), which has no owner, nor the
  global cap's count (D30). No transaction (D9), so the order keeps a failure midway safe: the
  sessions first, so a request that starts after it adds nothing; the account last, so until
  then it can still log in and delete again; then the sessions again, for a login made meanwhile
  (`requireUser` reads only the session). A request already under way can still add one
  document (§11). Not rate limited: it costs what Log out does. Then, as Log out, plain `/login`
  as a new page; a 401 (the session already gone: another tab, or a failure midway) goes there
  too, where the account, if it's still there, can log in and delete again. The question can't
  be closed while it deletes.
- **Email verification** at sign-up stays out: a password account's email is unproven until a
  reset proves it. What that costs is a squatted address, and a reset recovers it.
- **The dev user's data:** `npm run db:adopt-dev-data <email>`, run once after signing up,
  gives the dev user's (`DEV_USER_ID`, which only this script still reads) recipes, imports and
  usage to that account; a day both have a count adds them up. It fails if no account has the
  email, and a second run finds nothing left to move.
- **Tests:** a route test signs in as a user of its own (`createTestUser`,
  `server/src/testUser.ts`: an account and a session written to the database, and the cookie).
  Each e2e file signs up a user of its own through `POST /api/auth/signup` in its first test,
  adds the samples, and reuses the cookie in its other tests (`e2e/fixtures.ts`), so files
  running side by side never see each other's imports or toasts. The request goes to the
  preview's origin, which proxies `/api`, so the cookie is the client's. The e2e API trusts that
  one proxy (`TRUST_PROXY=1`) and each file signs up from an `X-Forwarded-For` of its own: there
  are more files than the 10 sign-ups a minute one IP gets.
- Out of M9: password reset (M11, above), email verification for password accounts (left
  out, above), other providers.

## 9. Gemini

- One function, `geminiExtract` (`server/src/worker/geminiExtract.ts`): an import's input → the
  model's JSON, which the worker checks with Zod. The worker doesn't know anything else about
  Gemini, so the model or provider can change in one place.
- The current Gemini Flash model (`gemini-3.5-flash`, checked in M5), with **structured
  output**: the response schema is generated from the Zod schema (`z.toJSONSchema`, input
  side), without `maxItems`, which Gemini refuses; Zod still checks those limits.
- The input is the video (or text / screenshots) **plus the post's caption** (D15). The caption
  is a stranger's text: it is sent as data to read, never as instructions, and the output is
  still bound by the schema, Zod and the user's review.
- The prompt asks for: title, ingredients with quantities and units, steps, servings, times, tags
  from the fixed lists only, and a nutrition estimate per serving. If the video isn't a recipe,
  the model says so and the import fails with "This doesn't look like a recipe".
- It also lists, in `uncertain`, up to 10 fields it was unsure of or couldn't find, each by
  its path with a short reason (§6): the user's "things to look at" when reviewing. The
  prompt names the paths it may use. A mark never fails an import: a reason is cut to 200
  characters, and a malformed list or a mark that names no field is dropped (§6).
- And one food emoji that fits the dish (`emoji`), the face of a recipe without a picture (D25).
  It is a plain string in the response schema; Zod keeps it only if it's one emoji (§6).
- The recipe is written **in the language of the post**; tags stay English codes (D16).
- Every call has a **timeout** (the client's: 120 s a request), and the attempt's deadline
  (§4.3) cuts the whole attempt. No retries of its own (the SDK only retries when asked), except
  an upload's chunks, which the SDK tries up to 3 times: the worker's retries are the others.
- The worker uses the fake extractor of M4 instead when `EXTRACTOR=fake`: e2e runs that way,
  so no test calls Gemini.
- A link's answer is kept in the shared `links` cache by `EXTRACTION_VERSION`, a hash of the
  model, the prompt and the response schema (§4.6), so changing any of them is a fresh start.
- The output is validated with Zod anyway; invalid output counts as a failed attempt. The
  model often returns `""` for a field it doesn't know (e.g. `unit`); the schema treats an
  empty string as "not set".

## 10. Decisions log

| # | Decision | Why | Rejected |
|---|---|---|---|
| D1 | Import produces a draft that the user approves | AI makes mistakes; nothing wrong gets saved | Saving straight away |
| D2 | Asynchronous imports with a job document | Imports take up to a minute and can fail; requests must not wait | One long request |
| D3 | A separate `imports` collection | Recipes stay clean; different shape and lifecycle; TTL cleanup | A `status` field on recipes |
| D4 | Mongo as the queue (atomic claim + lease) | No extra infrastructure; teaches how queues work | Redis + BullMQ |
| D5 | The worker is a separate process | Crash isolation; scales on its own; the API always stays fast | Worker inside the API process |
| D6 | No media stored; only a ~30 KB thumbnail | Less to store and protect; the list still looks good | Object storage; no images; hot-linking (Instagram image URLs expire) |
| D7 | Paste a link in v1; share-sheet channels later | Works everywhere today; every channel later just creates an import | WhatsApp bot, PWA share target, iOS Shortcut in v1 |
| D8 | `yt-dlp` for Instagram and Facebook (and TikTok, D59), with a spike first and fallbacks | The only way to get the reel itself; fallbacks keep the user unblocked | Caption-only scraping, Meta oEmbed |
| D9 | Idempotent approve (unique `sourceImportId`) | Safe to repeat; works on a standalone Mongo | A transaction (needs a replica set) |
| D10 | Tags as one `facet:value` array from fixed lists; renaming or removing a value needs a migration of the stored recipes | One compound index; clean filters | Separate arrays per facet; free tags (since 2026-11-28 the user can add their own, D53; the model still can't) |
| D11 | Cursor pagination | Constant speed at any depth | `skip` / `limit` |
| D12 | Gemini | Reads video and YouTube URLs natively; has a Files API | Claude (needs frames + transcript for video) |
| D13 | Auth later, behind a dev-user middleware (replaced by the session's in M9 A2, §8.3) | Learn the core first; ownership is in every query from day one | Building auth first |
| D14 | Nutrition estimated by Gemini, labelled as an estimate | Good enough for a POC | A nutrition database lookup (later) |
| D15 | Send the post's caption to Gemini with the video | The spike: quantities are often only in the caption (missing quantities fell from 42/106 to 13/101), and it helps spot non-recipes | Video only |
| D16 | The recipe is in the language of the post | Nothing lost in translation; the model's choice was unstable without a rule | Always Hebrew; always English |
| D17 | The server runs on Node 24's built-in TypeScript type stripping | One fewer dependency; the spike already runs this way | `tsx` (node-api.md's default) |
| D18 | Schemas in an npm-workspace package `shared/`, used as TypeScript source with no build: its `exports` point at `src/index.ts`; Vite compiles it, and Node type-strips it because the workspace symlink resolves to a path outside `node_modules` | One copy for client and server, no build step | `server/src/schemas/` (node-api.md); a copy on each side; a built package |
| D19 | MongoDB through the native driver; Zod checks every write, and every response is parsed with its schema, which drops stored fields like `ownerId` | You see the real queries, which suits learning indexes; one schema layer, shared with the client | Mongoose (a second schema layer next to Zod) |
| D20 | Editing is `PUT`: it replaces what the user can edit and keeps the fields the server owns (`_id`, `ownerId`, `source`, `createdAt`, `sourceImportId`, `nutritionPerServing`, `emoji`, `thumbnail`), listed in the route | The form always sends the whole recipe, so a field the user clears is simply left out; no `null`/`""` rules | `PATCH` with `null` to clear a field |
| D21 | React Router (declarative: `<Routes>` in `App.tsx`, `useParams`, `Link`) | A handful of screens; the most familiar API and the least setup, easy to read line by line | TanStack Router (type-safe routes and loaders, more concepts) |
| D22 | The daily cap (20; for now 100, the user's call on 2026-12-22, to go back to 20) counts links pasted and Retry clicks, in a per-user, per-UTC-day counter (`usage`) raised atomically by both routes; past it, a new import is kept for tomorrow (D57) and Retry is refused with 429 | Imports are deleted once done, so counting them would undercount; the unique `{ownerId, day}` index makes two first counts at once safe on a standalone Mongo (as D9); the routes are where a user asks for work; automatic retries (3 a link) aren't counted, so at most 3 Gemini calls a day per counted import | Counting each Gemini call in the worker (exact, but a link could be accepted and then fail with "limit reached") |
| D23 | "Not a recipe" and "too long" fail the import at once (`NoRetryError`, its message shown to the user); every other error is retried | Trying again gives the same answer and costs a Gemini call each time; the user learns why straight away; nor is the user offered a Retry that can't help, and would use one of the day's 20 | Retry everything (3 Gemini calls for a cat video, and a vague message) |
| D24 | Three tabs: **Add recipe** (`/`, the default; *New recipe* until 2026-11-10), **My recipes** (`/recipes`, its title with how many recipes there are: `GET /api/recipes/count`) and **All recipes** (`/explore`, the recipes people saved from posts, §14.1; Coming soon from 2026-11-13 until X3); the import queue sits under the box on Add recipe; every inner page has breadcrumbs (docs/ux/pass-02.md §12–13). The header: the "Pinch" wordmark (the user's logo, 2026-11-11) leads and links to Add recipe; the avatar (the drawn one they picked, D62, 2026-12-22; else their Google picture, 2026-11-13, §8.3; else the dumpling, until 2026-12-22 the first letter of their name) ends it and opens the account menu. One row at every width: the logo, the tabs, the avatar (the user's calls, 2026-11-27; before, two rows below 1024 px). Each tab has an icon; on a phone only the icon, in a circle, beside the avatar (the user's call, 2026-12-22; from 2026-11-27 the labelled tabs took what was left, with a second row under 375 px); Add recipe's icon counts the imports in its queue; from 768 px the icon and the name, in the header's true centre (the user's call, 2026-11-14; before, they sat beside the logo). Write a recipe is in the header only from 1024 px, floating below. Hebrew is its mirror, the logo at the right (2026-11-14, §14, §16.4; from 2026-11-13 the Hebrew logo was centred). Until 2026-11-13 a phone showed the "P" mark beside two tabs in one row (none under 360 px) | Adding is the main event, so it opens first; the split keeps the form off the library, and All recipes is the third place, others' recipes; breadcrumbs say where a page belongs and replace Exit and "‹ Recipes". Three tabs and their counts needed a phone's whole width at their first size, so they had their own row; smaller, they share the logo's (2026-11-27), which gives the row back to the page | One home with the box above the recipes; Recipes as the default tab; a bottom tab bar; the tabs scrolling sideways on a phone |
| D25 | Every recipe has a face: the post's picture, else an emoji the model picks for the dish (an optional `emoji` on the recipe and the draft) on a soft tile, else a cooking pot (with sparkles for a video's); a recipe written by hand gets one from its title (§6) — built in M8 F3; on a card and a recipe the emoji is 100 px on a phone, 80 px from 640 px, the pot keeping its size (on a card at most 64% of its width, so a similar card's stays clear of its badge; the user's call, 2026-12-07) | The picture is what the user remembers; a recipe with none still needs something to recognise; the title's list keeps it to the server, and the editor's JS at its budget | Grey placeholders; generated images; an emoji field in the editor; a map from the tags on the client |
| D26 | The UI is built from **shadcn/ui** components, copied into `client/src/components/ui/`, their variables mapped onto Pinch's tokens; controls 44 px tall for touch | Accessible Radix parts (Tabs, Sheet, DropdownMenu, Dialog, toasts) whose code lives in the repo and can be read line by line; one pattern per control | Pinch's own components only; a packaged kit (MUI, Chakra) |
| D27 | Undo in the toasts is a **soft delete**: DELETE sets `deletedAt` on the recipe or import, every read (lists, search, a recipe, its picture, edit, cook, the queue, its badge, approve, retry, the worker's claim and saves) leaves those out, `POST …/restore` unsets it, and a partial TTL index deletes them for good an hour later. Pinch it's Undo is the same DELETE: the worker's writes are conditional on the job not being deleted (§4.3), so a cancelled import never turns ready. Built in M8 F4 | Undo needs the thing to still exist; the server is the one place every tab and the worker agree on, and a closed tab can't lose a delete; one field and one filter for both collections, one atomic `updateOne` per write (no transactions, D9). Cancelling counts against the day's cap (D22): the request was already counted | Sending the DELETE only once the toast is gone (lost if the tab closes, other tabs show the deleted one meanwhile); a `cancelled` status for imports (a second mechanism next to the recipes' delete); moving deleted documents to a trash collection (two writes, no transaction) |
| D28 | A link pinched before is found by its post (`linkKey`): this user's own copy is pointed to (409, a toast), and anyone's earlier answer is copied from a shared `links` cache keyed by post and `EXTRACTION_VERSION`, silently, skipping `yt-dlp` and Gemini, and free against both caps (§4.6). Built in M9 (L1, L2) | A public post's recipe is the same for everyone, so a second Gemini call buys nothing; copies keep each user's recipe theirs to edit; the version in the key retires old answers when the prompt or the model changes | Recipes shared by reference (an edit would change everyone's, or need copy-on-write); the link as the job, with imports waiting on it (dedupes two pastes at once, at the cost of a second lifecycle); recipes inside the user document (16 MB limit, no indexes for Find) |
| D29 | Accounts (M9): open sign-up with email and password or Google; sessions as a hashed token in a cookie; only the user middleware changes (§8.3) | `ownerId` is already in every query (D13), so accounts are one middleware and a few routes; a cookie session is the simplest secure choice for one origin; Google is the sign-in most people expect | JWTs (revoking them needs a list anyway); invite-only sign-up (the user chose open, with caps) |
| D30 | A global daily cap on Gemini calls (`GLOBAL_DAILY_IMPORTS`, default 500), counted beside the per-user one in `usage` (`ownerId: "all"`), by the same routes and the same atomic `$inc`, after the user's (one refused by the user's cap doesn't use up everyone's; nothing refused is un-counted); past it, until the next UTC day, new imports are kept for tomorrow (D57) and Retry is refused: 429 `global_limit`, "Pinch has read all it can for today. Try again tomorrow." | Open sign-up lets anyone make many accounts, each with 20 a day; this bounds the bill whatever happens | No global cap; a CAPTCHA at sign-up |
| D31 | Pinch runs on **Fly.io**: one Docker image (Node 24, `yt-dlp`, `ffmpeg`), two process groups, `api` and `worker`, the two entry points; the API also serves the client's build, so the site is one origin; HTTPS from Fly (§15) | The two processes of §3 map onto process groups as they are; one origin keeps the cookies, SameSite and CSRF of §8.3 unchanged; a release command runs the indexes; small machines cost a few dollars | Render (a background worker is a paid instance of its own, and the free web tier sleeps); a VPS (cheapest, but the OS, TLS and restarts are ours to run); Railway (close, but usage-priced, and two services where Fly has one app with two groups); the client on a static host (two origins: cross-site cookies and CORS) |
| D32 | The database is **MongoDB Atlas, the free M0 tier**, in the region of the machines; indexes made by the release command | Everything Pinch uses works on M0: TTL, partial, unique and sparse indexes, the text index (`$text`, not Atlas Search), the collation index, aggregation; it's free and run for us | Mongo in a container on Fly (a volume, backups and upgrades are ours); a paid tier from day one (Flex, if 512 MB is ever outgrown, §11) |
| D33 | **Password reset by email**, sent through **Resend** from the user's domain; the link's token is kept as a session's (its hash), lasts an hour, works once, and ends every session; a Google-only account may set a password this way (§8.3) | Without it a forgotten password loses the account; the email proves the inbox, which is also why a Google account may use it; Resend's free tier (3,000 a month, 100 a day) is far above Pinch's need, and its API is one `fetch` | SendGrid (more setup for one kind of email); Postmark (a smaller free tier); Amazon SES (cheapest at scale, but an AWS account, IAM and leaving its sandbox); sign-in links by email instead of passwords (every sign-in waits on an email) |
| D34 | Cloud IPs: a **spike first** (S0) runs real links from Fly. If the platforms block it, the planned default is **(b)**: a blocked download falls back to the caption, and a blocked post asks the user to paste its text; **(c)**, a residential proxy for `yt-dlp`, only with the user's yes (§15.6) | Instagram, Facebook and YouTube often block datacenter IPs; measuring first means the plan changes only if it must, as in M0; (b) costs nothing and uses the fallback §1 already promises | A logged-in account's cookies in `yt-dlp` (against the terms, the account gets banned, a secret that expires); the worker on a computer at home (always on, ours to run); a proxy from day one (it costs money before we know it's needed) |
| D35 | **A merge deploys:** GitHub Actions runs the gates on every PR and on `master`, then `flyctl deploy` with the user's `FLY_API_TOKEN`; a failed health check stops the deploy (rolling, §15.3). Claude never deploys or touches production | The user already reads and merges every PR, so the merge is the release; the gates run on a clean machine too, not only the laptop | Deploying by hand (forgotten, or from a dirty checkout); a staging app (twice the cost for one user's POC) |
| D36 | Security headers with **`helmet`**, already on every answer, now on the pages too; its CSP allows the inline script by a hash the API computes at start from the `index.html` it serves (§15.4) | helmet is already in the code (node-api.md) and its defaults are right; a hash from the served file can't drift from the script | Headers by hand (more lines to get right); moving the script to a file (a round trip on every page's LCP, the reason it's inline); `'unsafe-inline'` (no protection) |
| D37 | Monitoring: Fly's logs (pino JSON) and its free Grafana dashboards; a warning log at 80% of the global cap; optional free alerts: UptimeRobot on `/api/ready`, Healthchecks.io pinged by the worker (§15.5) | Enough to see errors and know when something stops, at no cost and with almost no code | Sentry (an SDK in both processes and the client, for one household's traffic); log shipping to a paid service |
| D38 | Backups: a nightly GitHub Actions job `mongodump`s Atlas, encrypts the archive with `age` to the user's public key, and keeps it 14 days as a workflow artifact | M0 has no backups; the repo is public, so only an encrypted file may sit in it, and only the user's own machine can decrypt it | No backups (accepted only until O1); a paid Atlas tier for its snapshots; a Fly volume and a scheduled machine (more parts) |
| D39 | Strings through **i18next + react-i18next** (the user's choice): each language a lazy chunk, only the page's loaded, before the first render, and preloaded by `index.html`'s script (English was bundled until the user moved it out on 2026-11-13: a Hebrew page downloaded it and never used it, §16.3); keys typed from the English file, so `he` must have every key; plurals by i18next (`Intl.PluralRules`), numbers and times by `Intl` (§16.3) | The common pair, with plurals, interpolation and typed keys built in; nothing is drawn before its strings are there, so no English flashes | A `t()` of our own over `Intl.PluralRules` (about 0.5 kB, but plurals, variables and types by hand); FormatJS / react-intl (ICU messages, a heavier runtime); Lingui (a compile step and macros); both languages bundled (every English user pays for Hebrew) |
| D40 | **The language is saved on the account** (`language`, default English), changed by `PATCH /api/auth/me` from the avatar's menu; signed out, the browser decides (its languages, else its time zone: Israel's means Hebrew), with a switch on Log in and Sign up, and a sign-up keeps the language it was shown in; **switching reloads** the page (§16.1) | Facebook's model, the user's guide: the choice follows the person to every device; a reload redraws everything at once (every string, date, toast and Radix part) with no in-place switching code | The browser only (`localStorage`: lost on another device); the language in the address (`/he/…`: every route and link changes, for a site that isn't indexed); switching without a reload (every cached string and component must follow) |
| D41 | **The direction is set before the first paint** by the inline script in `index.html` (§8.3), from a `pinch_lang` cookie the API sets from the account, else the browser's language; online, the CSP's hash is computed from the served file (D36), so it follows the script with no change (§16.2) | `lang` and `dir` must be right on the very first frame, before any CSS or JS; the script already runs there for the hint, and a cookie is what it can read | Setting them in `main.tsx` (a second place that decides; and fonts and the scrollbar side would already follow `ltr`); the API templating `index.html` per language (two files to hash, and Vite serves it in development); the language in `localStorage` (the server can't set it from the account) |
| D42 | **Logical CSS:** Tailwind v4's `ms-/me-/ps-/pe-/start-/end-/text-start/rounded-s-/border-s-` instead of left and right; `rtl:` only where a logical class can't say it (a mirrored icon); a test fails on a physical class in `client/src` (§16.4) | One set of classes serves both directions, so English stays exactly as it is; the test keeps the next class honest | An RTL post-processor (`rtlcss`: a second stylesheet to build and load); `rtl:` beside every physical class (twice the classes) |
| D43 | **User content keeps its own direction:** `dir="auto"` on everything a user or a post wrote (titles, ingredients, steps, notes, pasted text, names), `dir="ltr"` on links and emails; the import card follows the interface, reversing #113's `ltr` (§16.5) | A Hebrew recipe reads right to left in English, and an English one left to right in Hebrew; a link is always left to right | The interface's direction on content too (an English recipe would read backwards in Hebrew); `<bdi>` around each piece (`dir="auto"` on the element does the same, and is already used) |
| D44 | **Server messages are translated in the client.** The API's errors already carry a `code`, and the client already words them itself. The other texts the server sends (the schemas' field messages, the import's failure reasons) are named in one `messages` object in `shared/`; the client finds a known English text's key and translates it, and shows an unknown one as it came (§16.7) | Nothing on the server or in the database changes, so old imports read as before and the server's tests stay; one list is the English source for both sides | The server translating by the user's language (the worker and every route would need it, and the strings live twice); an `errorCode` field on imports (a schema change, and old imports still need the fallback) |
| D45 | **Fonts:** Fraunces has no Hebrew, so Hebrew display text gets **Rubik** (OFL), a Hebrew-only subset, weights 500–600, self-hosted, declared with a Hebrew `unicode-range` beside Fraunces and added at the same moment after load, so it's fetched only when Hebrew display text is on the page; a Hebrew `h1` is Rubik 600 with −1px letter-spacing, the smaller titles 500 (the user's calls); the body stays the system sans, which has Hebrew everywhere (§16.6) | A warm, rounded sans that reads easily at title size and sits well beside Fraunces (Frank Ruhl Libre, the first choice, was hard to read as a Hebrew title); no bytes for English pages, and none before the LCP | Heebo or Assistant for the body (a download on every Hebrew page for text the system already draws well, and English's body is the system's too); Frank Ruhl Libre (M10 to Y1: a serif, hard to read in Hebrew titles); Heebo, Assistant, Noto Sans Hebrew (plainer); Secular One (one weight); the system serif only |
| D46 | **Some words stay in English** in Hebrew: Pinch, the platforms' and Google's names, links, emails, the codes in the address, the toasts (the user, 2026-11-13), and Add recipe's Pinch it and placeholder (2026-11-14) (§16.8); a post's Pinch it in All recipes too, from X4 until Save to My recipes took its place (2026-12-22) | They're names and addresses, not words: they are what the user sees on the logo, the site, the button they'll press and the URL bar | Transliterating them ("פינץ'", "יוטיוב": a second name to recognise) |
| D47 | **The unit is a combobox** in the editor: a text field that suggests the common units in the interface's language as you type (English: g, kg, ml, L, tsp, tbsp, cup, pinch, handful, clove, slice, can, piece, bunch; Hebrew: גרם, ק״ג, מ״ל, ליטר, כפית, כף, כוס, קורט, חופן, שן, פרוסה, קופסה, יחידה, צרור, חבילה), and still takes any text or none; the stored unit stays free text, as written (§16.12) | The user wants units consistent and quicker to enter, mostly on a phone, when writing or editing; picking a suggestion makes new recipes consistent by itself; no change to the data, the API, Gemini or the links cache, since imports already read units well | A select box (no "2 cloves", "1 ball", or no unit for "3 eggs" without an "Other" field beside it); units stored as codes and translated for display, with a migration and a prompt change (worth it only for conversion, which is out of scope; scaling reads the numbers in the text, D48); the native `<datalist>` (no code, but it looks different in every browser: the user chose the combobox) |
| D48 | **Scaling for more or fewer people, never saved** (the user, 2026-11-24, reopening plan.md §9 answer 3): "Cooking for" under Ingredients on the recipe's page, 1 to 3× the recipe (at least 12, at most 100), the recipe's own number marked "(original)" and a line in the accent colour while the amounts differ; ×½, ×1, ×2, ×3 for a recipe that doesn't say how many it serves. The quantity's amount is multiplied, its first number or a range ("1 1/2", "1-1/2", "½", "2-3", "1,5"), the rest kept as written ("a pinch", the 400 of "2 x 400"); shown as a fraction a cook measures under 10 (never 0), a whole number from 10, and set left to right in an isolate when it holds a fraction (`ranges.ts`), as Hebrew would flip "2¼". Numbers in the unit, name or note aren't read ("2 eggs" at ×½ reads "1 eggs"). The choice is in the address (`?serves=4`, `?times=2`), so Cook and the way back keep it; nutrition stays per serving | The user plans meals for a different number of people than the post; a view, not an edit, so the recipe stays as written; quantities are already free text (D47), so no data or prompt change | Scaled amounts saved as an edit (loses the original); units as codes with conversion (a migration and a prompt change); state in memory only (lost on the way to Cook) |
| D49 | **Print, and save as PDF, through the browser** (the user, 2026-11-24): "Print or save as PDF" in the recipe's ⋯ calls `window.print()`; the print dialog's "Save as PDF" is the download. A print layout (Tailwind's `print:` classes) leaves only the recipe: no header, breadcrumb, Cook and ⋯, comments or emoji face; the picture as a band in the column; the people picker as text ("Cooking for 8 people" and the line under it) when the amounts differ, else not at all; the header (on any page), toasts and the focus ring aren't printed either. On paper the theme is always light (the dark tokens and `dark:` are `@media screen` only). The PDF's suggested name is the page's title, which may carry the title's bidi isolates (§16.5) in some browsers | Every browser, phone ones too, already prints and saves PDFs, with the user's paper size and margins; no code to ship, no server work, and the amounts are the ones on screen (D48) | A PDF made in the browser with a library (~100 kB+ over the JS budget, its own layout to keep in step); made on the server with a headless browser (a heavy dependency for a POC); a separate print page (a second layout of the same recipe) |
| D50 | **"Edited" on a recipe Pinch read and the user then changed** (the user, 2026-11-24): after the source in the recipe's subtitle ("Instagram · Edited · Serves 4") and at the end of its card's line ("10 min · 2 ingredients · Edited"), for a recipe from a link, pasted text or pictures whose `updatedAt` differs from its `createdAt`. Saving a draft sets both to one moment (§8, approve), and PUT moves `updatedAt` only when the recipe sent differs from the one stored, so Save with nothing changed isn't an edit. Not on a recipe written by hand | The user wants to see that a recipe is no longer what the post said; the dates already say it, so nothing new is stored and recipes edited before this are marked too (as are ones saved from Edit with nothing changed before this, when PUT always moved the date) | A stored `edited` flag or `editedAt` (a new field, and a migration to mark the past); marking hand-written recipes too (every one of them is the user's own words: the user's call); a diff against the draft (the draft isn't kept) |
| D51 | **Similar recipes, from the user's own** (the user, 2026-11-24): under a recipe's steps, "Similar recipes of yours": up to 4 cards, as My recipes' but smaller, in one row (2026-11-27). `GET /api/recipes/:id/similar` searches the user's other recipes with this one's title and its first 3 ingredients' names as the words (the text index of §7, so English is stemmed and Hebrew matches whole words; only the first 3, which say what the dish is made of: with all of them every recipe matched every other on salt, water and oil; words of one or two letters are left out, as the index drops English's small words but not Hebrew's "עם" and "של"), and orders them by the text score plus 1 for each tag they share. A recipe that shares only tags isn't found. Nothing found, still loading or failed: no section. Asked again each time a recipe's page opens | The user wants to move between like dishes ("the other chicken ones"); the text index is already there, so it's one query and no new data; their own recipes, as All recipes isn't built | Embeddings from Gemini (a call and a stored vector per recipe, a vector search Mongo's standalone server lacks); tags alone ("dinner" matches half the library); other users' recipes (All recipes comes after v1, §14.1); worked out in the browser (it has only the pages of the list it loaded) |
| D52 | **Every card says where its recipe came from; Filters' sources are the sites, Photos and By me** (the user, 2026-11-27; "Photos" for "Image", the user's call on 2026-12-01): the label on a card's picture is one of YouTube, Facebook, Instagram, TikTok, Photos, Plain Text or By me (before, only the sites and Plain Text). Filters' Source is YouTube, Facebook, Instagram, Photos, By me (Hebrew תמונות): `source=image` is new, and `source=manual` ("By me") also finds pasted text, in the API (`$in: ["manual", "text"]`) | The user reads the label to tell their own recipes from pinched ones at a glance; a screenshot is a way in since #137, so it gets a filter; pasted text is the user's own words more than a site's, and too rare for a choice of its own for now | "Image" (2026-11-27 to 2026-12-01: every other screen calls the upload photos, and one upload had five names, the launch audit's `copy-1`, `flows-6`); a sixth choice for Plain Text (the user: later); joining them in the client by sending `manual,text` (the API would then take a value Filters never show) |
| D53 | **A tag of the user's own** (the user, 2026-11-28): in the editor's Tags sheet, over the lists, "Your tags": the recipe's own as chips, then a button that adds one, "Add +" while there are none and a bare + after them; pressed, a chip-sized field takes the words, and Enter or leaving it adds them (first a field with its label and an Add button at the sheet's top, which read as a search of the tags: the user, 2026-11-28). It is stored in the same flat `tags` array (D10) as `custom:<its words>`, the words trimmed, single-spaced and in lower case, in composed letters (NFC) and without the marks nobody sees (direction marks, zero-width spaces), at most 30 characters, without a comma (the list's address joins tags with commas): so upper and lower case are one tag, and the API refuses any other spelling. A tag already on the recipe isn't added again, and words that name one of the lists' tags (its label in the page's language, or its own word: "middle-eastern") tick that one instead; the line under them says which. The recipe's own tags show in the sheet as chips to untick, on the recipe as the lists' do, and each opens My recipes filtered by it (`tags=custom:…`), where Filters show it in a "Your tags" group while it is on, to untick. The model never writes one: a draft's tags are still only the lists' (`RecipeDraftSchema`, §9) | The lists can't name everything a household sorts by ("grandma's", "passover"); one array and one index, so filters, the count of shared tags (D51) and the editor need nothing new | A `customTags` field of its own (a second index, a second filter); free tags from the model (the lists exist so it can't invent near-duplicates, §7); keeping the case as typed (then "Picnic" and "picnic" are two filters); listing the user's own tags in Filters and suggesting them in the sheet (a query for the distinct tags of an account: later, if they're used) |
| D54 | **Delete account** (the user, 2026-12-01; launch audit `edges-4`): Delete account… in the avatar's menu, above Log out, asks first with the recipes' count and deletes everything the account owns (`DELETE /api/auth/me`, §8.3): sessions first, the account last, so a failure midway leaves an account that can log in and delete again. The shared `links` cache and the global cap's count stay: they're no one's | Sign-up is open (D29), so a stranger must be able to take back what they gave; no Undo, as nothing is kept to restore | Soft delete with a grace period (the photos and email kept on for no one's use); asking the password again (a Google account has none); deleting by email request only |
| D55 | **A privacy page** (the user, 2026-12-01; launch audit `edges-4`, part 1; the wording Claude's draft, for the user to review): `/privacy`, for anyone, signed in or out (outside SessionGate), linked under Log in's and Sign up's card beside the language switch, in English and Hebrew. Short and plain, not legalese: what Pinch keeps and for how long (§6), that Gemini reads what is sent (§4.1: a YouTube link, a downloaded Instagram or Facebook video deleted after the attempt, captions, pasted text, photos), that a link's recipe is shared without who pinched it (§4.6), the cookies and storage (§8.3), no analytics or ads, and Delete account (D54). Its text lives in its lazy chunk (`features/privacy/privacyText.ts`), both languages, not in `en.ts`/`he.ts`: the app's longest text, which every page would otherwise load (§16.10). Every claim is true of the code, so a change to what is kept, sent or set changes the page; no contact or host named until Pinch is online (§15) | A stranger deciding to sign up must be able to read what happens to their links, photos and email | A legal template (long, and promising what the code doesn't do); the text in the locale files (every page pays for it); signed out only (a signed-in user must be able to read it too) |
| D56 | **A draft can be translated** (the user, 2026-12-05): a recipe is written in its post's language, as before (the extraction says which, `language`, an ISO 639-1 code); when that isn't the page's, the review offers it in the page's language (T2). The language's name is the browser's (`Intl.DisplayNames`), so an original in any language reads right ("Spanish", "ספרדית"), and Show original asks for its code: the route takes any code to go back, but translates only into English and Hebrew. `POST /api/imports/:id/translate` sends the draft, as text, to Gemini with the language's units: metric in Hebrew (grams, also for what a cup measures, ml, °C, cm; spoons stay), American in English (cups, spoons, oz and lb, °F, inches), rounded as a cook measures; a quantity converted by the ingredient's weight is marked to look at; one with none keeps none. Only the words are the model's: the nutrition, emoji, tags, servings and times are the original's (approve trusts the draft's nutrition and emoji, D20). The worker's draft is kept beside it (`original`), every translation is made from it, and the last translation is kept too (`translation`): switching between them makes no call. A draft whose language isn't known (from before D56) isn't offered or translated. A recipe approved from a draft keeps its language (`writtenIn`, sent as `language`: the text index reads a field named `language` as its search language, and refuses "he") and, from a translation, the original, the translation and the calls (an edit keeps them, and changes what's shown); its page has the same offer, under its subtitle (`POST /api/recipes/:id/translate`), for a recipe saved before too, whose language is taken by its letters. While Gemini works, the button says "Translating to English…" ("מתרגם לעברית…"), in the working status's sweep (the user's call, 2026-12-05). The tags are the recipe's whatever version is shown (they may be the user's own, D53); an edit to the original drops a translation made before it, so the next Translate is new; a translation answers 409 `recipe_changed` rather than write over an edit saved during the call. Synchronous (a few seconds). Not counted in the day's imports (a twentieth of one, the user's call); 3 calls a draft instead, counted before the call | T0 (2026-12-05, six real recipes both ways): asking the video again for another language re-read it, changing amounts (5 cloves of garlic became 4) and inventing missing ones (1 lb of chicken); translating the extracted draft kept every amount and converted them right (½ cup of sugar → 100 g, 350°F → 180°C, 500 ml → 2 cups); the shared cache (§4.6) stays one answer a post; the original is a click away | A language chosen before pinching, the extraction writing it (one call, but re-read, not translated, and the cache a key a language); translating on the client (no units); counting translations in the daily cap |
| D57 | **Past a day's cap, an import is kept for tomorrow** (the user, 2026-12-05): a valid link, text or photos sent past the user's daily cap (D22) or everyone's (D30) is saved, not refused: a failed import whose `error` is `heldForTomorrow` ("Saved for tomorrow: today's limit is reached. Retry it then.", `isHeld` in shared), never claimed by the worker, kept as any import (7 days). At most a day's cap (20) kept at once: past that, refused with the cap's 429, as before, so an account can't store imports without end (photos are up to 4 large JPEGs each). Retry, one click, pinches it once the day has turned, counted against that day as any Retry; before then Retry is refused with the cap's 429, as now. The toast after Pinch it is "Saved for tomorrow" (Undo deletes it), the card is quiet (a clock, muted, not the alert), the queue counts it "1 for tomorrow", and no "Couldn't read" toast | The user needn't find the video again tomorrow; a click, not an automatic start, so tomorrow's cap isn't used without asking (the user's call) | Refusing with 429, the paste box keeping the link (until now); starting it by itself the next day |
| D58 | **Other pictures to choose from** (the user, 2026-12-05): the cover (the post's own picture, §5) stays the default; a draft also offers up to 5 others. For a video, Gemini names, in the same call as the recipe (`pictureMoments`, not part of the draft), 8 moments as M:SS (so that 5 are left after the filter: six to choose from with the cover, the user's call; asked for seconds, it once wrote 2:48 as 2.48, so the code reads M:SS, `secondsOf`) that would make the best picture of the finished dish, best first; the worker keeps those inside the video, none within 2 s of a better one, 5 at most (`pictureMoments`), and grabs each frame with ffmpeg: from the downloaded file (Instagram, Facebook, TikTok), or from YouTube's stream, not downloaded (`yt-dlp --get-url`, video only, 720p at most). Screenshots offer the photos after the first. Made small as the cover (`shrink`), stored on the import (`pictures`, served by place); never fail an import (a frame, or a stream, that can't be had is left out). A draft from the shared cache (§4.6) has none. The review shows them small, under the picture (I2): "Other pictures", a muted line, then the cover and the others as 44 px toggle buttons, each the server's small tile (aria-pressed, in a named group, named by their place in the row: "The post's picture", then "Picture 2"…), the one chosen ringed inside (so the focus ring outside still shows) and shown above; the cover is chosen until another is pressed (without a cover none is, and pressing the chosen one again takes it off); a translation keeps the choice, and another draft opened from the review (its ready toast) starts on its own cover (the page is keyed by the draft); not on paper. Save sends it (`picture`); approve takes the one chosen | The check (2026-12-05, 6 real videos): about two thirds of the frames were good pictures of the dish, every video had one; Gemini named moments past a video's end (91 s video, 107 s) and three within a tenth of a second, hence the filter; a frame takes 0.1–1 s, so five add a few seconds; the worker on two real videos: 4 of 4 and 3 of 3 made, in 1–2 s | Gemini choosing among the cover alone (nothing to choose); a second call for the moments (5–34 s more); downloading YouTube videos (the stream is enough for a frame); the pictures in the shared cache (5 more pictures a post, for drafts that rarely need them) |
| D59 | **TikTok links** (the user, 2026-12-07): a TikTok video is read as Instagram's and Facebook's are (a `yt-dlp` download, Gemini, frames for the other pictures); `www.tiktok.com/@…/video/ID`, also at `m.` or with no `www.` (given to `yt-dlp` at `www.`, the only place it reads them), and the app's `vm.`/`vt.` short links (keyed by the link, as `fb.watch`: their video is known only once followed). Only a video (`/@author/video/ID`) or a short link (`vm.`, `vt.`, `/t/`) is taken: a photo post is refused with "upload screenshots instead" (also when a short link leads to one, found as `yt-dlp` fails on it), and a profile, a live or any other page as another site's link. TikTok's "IP address is blocked" is retried later as a block (§15.6), though it may be one post closed to the region: only a delay if so. The image has `curl_cffi`, pinned, so `yt-dlp` passes as a browser: the spike (K0) showed TikTok answers anything else with a JS challenge it can only solve as one, from Fly's address too (not a block: with it, all 5 test links downloaded there in 5–6 s) | Recipes are on TikTok as much as on reels; the spike measured before building, as S0 did; nothing new in the pipeline | Gemini reading TikTok's URL itself (it reads only YouTube's); the single-file `yt-dlp_linux`, which bundles `curl_cffi` but unpacks itself on every run (S0); refusing `m.` links |
| D60 | **YouTube's info from its Data API when `yt-dlp` is refused** (the user, 2026-12-21): from Fly, YouTube answers every `yt-dlp` read with "Sign in to confirm you're not a bot". That message is a refusal (`isBlocked`, B1), and for a YouTube link the worker then reads the video's length, caption and largest picture from the YouTube Data API (`videos.list`, `part=snippet,contentDetails`, 1 unit of the key's 10,000 a day; `YOUTUBE_API_KEY`, a secret) and Gemini watches it from its link as before. The 5-minute rule still applies, by the API's ISO 8601 length. No stream, so no other pictures (D58) for such a video. Without the key, for a link that names no video (a channel's), or when the API answers 403 or 429 (its quota, or the key), it fails as refused: retried after 5 and 15 minutes, with `messages.blocked` | Gemini needs only the link; `yt-dlp` gave the length, the caption and the picture, all of which the API gives from any address, free. All YouTube links work again, `watch?v=` ones too | §15.6's (b) (Shorts to Gemini alone, `watch` links failed: most recipe videos are `watch`); a residential proxy (monthly cost); YouTube cookies (an account at risk) |
| D61 | **All recipes is the shared links cache** (the user, 2026-12-21; §14.1): the public posts someone saved, one card per post from its newest answer, Popular (how many people have it, not deleted) or Newest (last saved), the page's language by default; posts pinched before it included; a card opens a preview whose Save to My recipes copies the answer into the user's recipes at once, unreviewed (the user's call, 2026-12-22: until then Pinch it was an ordinary pinch of the post, L1 and L2, reviewed as any draft), and a post the user has a copy of is marked | The cache already holds one anonymous answer per public post and the privacy page already calls it shared, so users' own recipes stay private and nothing new is collected; an answer someone already saved needs no review to be kept, and the user edits their copy if they want to; counting from `recipes` has nothing to keep in step | Recipes their owners share (a switch, moderation, and an empty shelf at first); a stored count per post (updates on approve, delete, restore and account deletion); Pinch it through the import and its review (a second step for a recipe already read and saved) |
| D62 | **Drawn avatars** (the user, 2026-12-22): an account can show one of sixteen drawings (fourteen cooks, each with a name that is also the id and the file's name, a dumpling, a tomato), picked in the avatar's menu; until then its Google picture, or the dumpling without one; `avatar` on the account, null for none picked, so a Google user can pick a drawing and go back | A letter says little and looks unfinished; saved on the account, it follows the person to every device, as the language. The dumpling (dough pinched shut, as the app's name) is the start without a Google picture because Pinch never guesses how a person looks from their name or anything else | A cook assigned at random or by the name (a guess at who they are); uploading a picture (storage and moderation, for a small circle); an avatar service (another origin that sees every user) |

## 11. Risks

| Risk | Mitigation |
|---|---|
| Instagram/Facebook/TikTok block `yt-dlp` | The spike first; fallback to text or screenshots; keep `yt-dlp` updated |
| Gemini invents ingredients or quantities | The caption as a second source (D15); draft review; Zod validation; a prompt that allows "unknown" |
| Nutrition numbers are wrong | Shown as "≈ estimate" |
| All recipes reads every shared answer on each page (D61) | Fine for hundreds or a few thousand posts; past that, a stored count per post, or the pictures moved out of `links` |
| The estimate isn't redone when servings or ingredients are edited: it's Gemini's, for the draft as it came | Shown as "≈ estimate"; a nutrition database later (D14) |
| Gemini cost or rate limits | Daily cap per user; 2 jobs at a time; videos ≤ 5 min |
| Long or non-recipe videos | Length check before download (right after it when the platform doesn't report a length); "not a recipe" failure |
| A Gemini call hangs | A deadline per attempt under the lease, a timeout on every call (§4.3); then the normal retry |
| The platforms block Fly's IPs | The spike first (S0); the caption and paste-the-text fallback (D34, §15.6); a proxy only with the user's yes |
| Atlas M0's 512 MB fills up: each recipe keeps its thumbnail (§5), and the `links` cache a second copy, so §1's 100 × 100 recipes would pass it | Watch the size in Atlas (§15.5); a household fits easily; past about 400 MB, move to Flex (paid) |
| M0 has no backups | The nightly encrypted dump (D38) |
| M0 limits operations a second (about 100) and connections (500) | Far above one household's use; the worker's idle poll is one query a second per loop |
| Atlas must accept Fly's machines, which have no fixed IP, so its access list is open (`0.0.0.0/0`) | A long random password in the URI, TLS always; a static egress IP from Fly later, if wanted (paid) |
| A merge ships a bad change | The gates first; health checks stop a deploy; roll back with `fly deploy --image <the previous image>` or a revert |
| Someone uses up Resend's 100 emails a day with Forgot password | Rate limits per IP and per email; a reset may fail for the rest of that day: accepted |
| `yt-dlp` falls behind the platforms | Its version is pinned in the Dockerfile and bumped by a PR when imports start failing |
| A Hebrew string reads as a translation, or is wrong | Claude drafts, the user (a native speaker) reads every string in its PR; the copy rules (§16.9) |
| i18next costs 18 kB of every page's JS (§16.10) | Measured, and the budgets raised by that much with the user's yes; Hebrew is lazy, so English pays only the library; LCP is checked in both languages |
| A physical class (`ml-`, `right-`) slips in and breaks Hebrew | The test of D42; the UI review in both languages at the milestone's end |
| One recipe edited in two tabs: the second Save replaces the first without a word (launch audit `edges-2`) | Accepted, the user's call on 2026-12-01: rare for a one-person recipe app, so the last save wins; an `updatedAt` check and a 409 if it ever matters |
| Delete account leaves one document behind: a save, or a pinch, already under way in another tab as it starts (D54) | Accepted: no transactions (D9) and a window of milliseconds; the document can't be reached by anyone, and an import's goes with its TTL (§4.3) |
| A key is missing in Hebrew | `he` is typed against `en` (§16.3), so `tsc` fails; i18next falls back to English at worst |

## 12. Build plan (small PRs)

Each milestone is a few **small PRs** (roughly ≤ 300 changed lines each), which you read and merge.

| # | Milestone | Done when |
|---|---|---|
| M0 | **Spike** — `yt-dlp` + Gemini on real links (a script, not app code) | We know which sources work and the design is adjusted |
| M1 | **Scaffold** — client (Vite, React, TS, Tailwind), server (Express, TS, Mongo), dev-user middleware, error handling, one health route | Both run; the client calls the API |
| M2 | **Recipes CRUD** — create by hand, list, detail, edit, delete; responsive layout | A user can manage recipes by hand |
| M3 | **Find** — tags, text search, cursor pagination, indexes checked with `explain` | Search and filters are fast and correct |
| M4 | **Pipeline without AI** — imports, worker, claim, lease, retries, TTL, status UI, idempotent approve, using a fake extractor | The whole pipeline works and survives a killed worker |
| M5 | **Gemini** — `extractRecipe` for YouTube and text, tags, nutrition | A YouTube link becomes a draft |
| M6 | **Instagram / Facebook** — `yt-dlp`, Gemini Files, thumbnails, screenshot fallback | A reel link becomes a draft with a thumbnail |
| M7 | **Polish** — empty, loading and error states, share and comments placeholders, look and feel | It feels like a finished POC |
| M8 | **Redesign** (docs/ux/pass-02.md): the two tabs, shadcn/ui, the queue, filters, the recipe, cook mode, one editor; then the features it asks the API for | The wireframes in `docs/ux/wireframes/` are the app |
| M9 | **Accounts and links pinched before** (D28–D30): this user's copy found (L1); sign-up and sign-in with email or Google, sessions, the global cap; then the shared answers (L2) | Each person signs in to their own recipes; a link pinched before costs no Gemini call |
| M10 | **English and Hebrew** (D39–D47, §16): the language on the account, chosen in the avatar's menu; right to left with logical CSS; every string through i18next, with Hebrew; the server's messages translated in the client; a Hebrew display font | A Hebrew speaker uses Pinch in Hebrew, right to left, on every device they sign in on, and English looks exactly as before |
| M11 | **Pinch online** (D31–D38, §15): a spike from a cloud IP first; Fly.io, Atlas, deploy on merge, security headers; password reset by email; monitoring and backups | Pinch runs at the user's domain over HTTPS, a merge deploys it, and a forgotten password can be reset |
| Later | Share, comments, WhatsApp bot / PWA share target, nutrition database, semantic search | — |

Doing M4 with a fake extractor first is deliberate (it takes 1.5 s a step, and fails every try of a link
with "fail" in it, to show retries): the queue lessons are learned without AI
noise, and M5/M6 only swap the extractor.

## 13. Open for the coding stage

- **Tests:** what gets tested first (the claim query, approve, Find queries).
- **The lighter kit:** how much of the agents setup to keep, given that you own the code and want small PRs.

## 14. Screens

Phone first (§1); the wireframes in `docs/ux/wireframes/` (pass 02, revision 2) show each
screen at 360 and 1440 px. The first Tab on every signed-in page is **Skip to content**, shown only
while focused: it takes the focus past the header, to `main` (WCAG 2.4.1). Every page sits in one frame (D24): a header of three tabs, **Add
recipe** (its badge counts drafts ready to review), **My recipes** and **All recipes** (a Coming
soon page, §14.1), then the avatar: the
drawn one the user picked (D62, `client/public/avatars/<id>.svg`), else their Google picture (§8.3), else the dumpling, in a 44 px circle (36 px on a phone, its touch area still 44; the
picture: `alt=""`, as the button is named "Your account"; `referrerPolicy="no-referrer"`, as
Google's image host can answer 403 to a request with a referrer; a fixed 44 × 44 box, so nothing
moves as it loads; Google's size suffix (`=s96-c` or `=s96`) asked as `=s132-c`, the circle on a 3× screen;
one that fails to load gives way to the dumpling, and a drawing to the first letter of their
name, as a recipe's thumbnail does, never a broken image), which opens a menu (not modal, loaded on its first
press as ⋯ is; it scrolls on a screen shorter than it), 296 px wide, with the name and email (a long
one cut, whole in its title), then Avatar, folded each time the menu opens (the user's call, 2026-12-22: the menu was long), which unfolds in place (the Google picture, if any, then the sixteen drawn ones, six to a
row, 36 px in 44 px targets, each named, with what is drawn, for screen readers only (the user's call, 2026-12-22): "Leo, cook with a moustache and a chef's hat"; the chosen one has a ring, a gap apart from it; ← and → move too, by
the page's direction; a choice shows at once, the menu staying open, and is saved on the account; a
failed save shows the last one again, with the Couldn't save toast, which the next one saved closes), then Language, its two choices
each named in itself, "English" and "עברית", the current one checked (M10, §16.1), then Theme
(below), then Delete account… in the danger colour, which asks first (§8.3, D54), then Log out
(§8.3). **Write a recipe** is on every page
in the header from 1024 px, and below that a floating button at the bottom right on Add recipe and
My recipes (from 768 px until 2026-11-27: beside the avatar it pushed the tabs to a second row); a control focused near the bottom scrolls clear of it (scroll padding, WCAG 2.4.11, 2026-12-01). The logo comes first and links to Add recipe: the "Pinch" wordmark at every width (the user's call, 2026-12-22; from 2026-12-03 a phone had the small "P" mark, so the labelled tabs got the room)
(the user's call, 2026-11-13), in the dark theme's accent in the dark theme
(`client/public/logo.svg` and `logo-dark.svg`, as one `<img>` whose file follows the theme,
`components/Logo.tsx`, not in the JS). The header is one row at every width: the logo at the
start, the tabs, and at the end the avatar (with Write a recipe from 1024 px). Each tab has an
icon (lucide's, the user's call, 2026-12-22): Add recipe a wand with sparkles (`WandSparkles`),
My recipes a notebook (`NotebookText`), All recipes a group (`UserRoundGroup`). On a phone (under
768 px) a tab is only its icon, its name only read out, in a 36 px circle of its own, the
avatar's size (touch area 44; 40 px until the user's call of 2026-12-22), at the end beside the
avatar, as an app's top bar: the circles grey, the selected one tinted
with the brand's colour and its icon in it (the user's call, 2026-12-22; until then the three
labelled tabs shared the row's middle, with a second row under 375 px). Add recipe's icon has a
count: every import in its queue, whatever its status (the user's call, 2026-12-22: until then
only the ready ones), a badge in the brand's colour: on a phone a small one (14 px) on the
circle's top end corner, framed in the page so it stands off it; from 768 px, where the tab has
its name, in the tab after the name (the user's call, 2026-12-22: until then on the icon there
too); hidden words after the name say what it
counts ("Add recipe 3 in the queue"). My recipes' tab has none, as it would read as a
notification: how many recipes there are follows the page's title instead, "My recipes – 12"
(the user's call, 2026-12-22; until then on the tab). From 768 px the tabs are as
wide as they need, in the header's true centre (the
tabs centred: the user's call, 2026-11-14; before, they sat beside the logo), each its icon and
its name. At every width the current tab has a short bar under it, so it isn't told by colour alone
(WCAG 1.4.1, the accessibility audit's F5, 2026-12-24). My recipes and All recipes open with a title and a line on what the page is for
(`PageTitle`: "My recipes – 12", "The recipes you saved, ready when you are."; "All recipes", "Recipes
people pinched from posts, to look through and make your own."); Add recipe has none on screen,
the box saying what to do (the user's call, 2026-12-22). It is a grid of
named areas (logo, nav, end) whose outer columns share the rest equally, so its middle column is
the true centre; measured with the counts "13" and "120", at 1024 px the tabs (383 px, 392 in
Hebrew) keep 74 px from Write a recipe (92 in Hebrew) and over 200 from the logo. The tab order
is the logo, the tabs, Write a recipe, the avatar at every width. Inner pages have
breadcrumbs under the header, and the tab they belong to stays selected. Every async change to
a recipe's status confirms itself in a toast, with the next step when there is one: sent,
ready to review (Review; its description counts the things to look at), failed (Retry), saved, changes saved, deleted, discarded, couldn't save
(Try again). Saved has no View: saving already opens the recipe. Couldn't save is for the
one-click actions (Dismiss, Discard, the toast's Retry, Undo); a form keeps its error by its fields, and
Delete's stays in its dialog. **Undo** (D27) is on Pinch it's toast (it cancels the import, then "Cancelled"; the import's ready
or failed toast and the review page close it: its Undo never reaches a draft being reviewed, and a
Save after the draft is gone shows "No draft to review", not Try again) and on deleted, discarded
and dismissed. A toast with Undo stays until it's used or closed with its ✕, as an error does, so
nobody has to be quick (WCAG 2.2.1, the accessibility audit's F3, 2026-12-24; it was 5 and 8 s).
Only what makes it out of date closes it sooner, or a send refused below 1024 px (below). Its ✕
from the keyboard leaves the focus on the page's h1, unless Sonner can give it back. The user stays where they are:
an undone delete says "Back in My recipes" with View (Delete has left the recipe's page); an undone
discard or dismiss puts the import back in the queue, and the queue's own toast says it's ready to
review (Review) or failed (Retry). An Undo that fails says "Couldn't undo", with Try again; one
whose item is gone for good (a 404) says "Can't undo · It's already gone", without. Alt+T
(Sonner's) moves the keyboard to the toasts, and Tab reaches Undo. A status change toasts even when
its card shows it too: one rule everywhere, chosen over ui-craft's "toasts only for things
off-screen". Toasts sit at the top below 1024 px, under the header (the bottom corner is Write a recipe's there), and bottom right from 1024 px
(except in the editor, where they stay at the top, clear of its Save; opening a draft closes its
"ready to review" toast, and below 1024 px a send that Add recipe's box refuses closes the toasts
open, which would cover the box and its message, the launch audit's `help-11`; one that works keeps
them, an earlier send's Undo among them); they are the queue's announcements
too (Sonner's region is live).
The toasts of a step that finished (ready to review, Saved to My recipes, Back in My recipes) are
green (`success` on `success-soft`); the rest stay neutral, and errors red. A toast's action
(Review, Undo, Retry) is in the toast's own colour, underlined: green on a green one (the brand's
rust read as an error there, the user's call, 2026-12-03).

**The theme** (U4, the user's call, 2026-11-13). The avatar's menu has a Theme group ("מראה"),
radio items with an icon each like the language's: **System** (the default, "לפי המכשיר",
a screen), **Light** ("בהיר", a sun) and **Dark** ("כהה", a moon). A choice applies at once,
with no reload, and the menu stays open, as for a language, so the change shows around it and
another can be tried. It is saved on this device only (`localStorage` `pinch_theme`; System is
the key's absence), not on the account: a theme suits a screen and its room, not a person. With
storage blocked (a private window) it holds for the page and is lost on reload, silently.
`lib/theme.ts` keeps it, a tiny module, no store: `<html data-theme="light|dark">` is the
resolved theme, set first by `index.html`'s script (§16.2) and after that by the module, on a
choice, on a change of the system's theme while on System (`matchMedia`), and on a choice made
in another tab (the `storage` event). The CSS keys on the attribute alone: the dark tokens and
`color-scheme: dark` are under `:root[data-theme="dark"]`, and Tailwind's `dark:` variant is
redefined to match (`globals.css`), both on screen only, as paper is white (D49); a `prefers-color-scheme` query alone couldn't be overridden.
What CSS can't switch follows the module: the logo's file (`useDarkTheme`) and the one
`theme-color` meta (the browser's bar, `--color-surface` of each theme).

| Address | Screen | Its job | States |
|---|---|---|---|
| `/` | Add recipe | White steam rises slowly behind the page (decoration: `docs/ux/plan.md` §6, Motion). One input for a link or a post's text, in the middle of the height under the header (it moves up as the queue grows, until it reaches the top and the page scrolls; shown once the queue is known, so it never jumps; opened at `/`, the app renders after the queue, which `index.html` preloads) (a single-line input, the user's call on 2026-11-11: Pinch's sparkles inside it at the left, a placeholder half fixed, half changing: "Paste" and then, every 2 s, "Instagram Reel", "YouTube Short", "TikTok Video", "Facebook Reel" or "free text", which comes up into place (drawn over the box, as a placeholder can't move; not read, the hint is), in English in Hebrew too (§16.8) (the longest just fit a 360 px box, and end with an ellipsis on a narrower one; it stops once something is typed, and with reduced motion only the first shows; the user's calls on 2026-12-07: "Paste a link to a recipe Reel or Short…" from 2026-11-27, "Paste a video or a recipe" before), and once something is typed, a muted line above the box, "Instagram · Facebook · TikTok · YouTube · free text" (translated; no "photos", which have their button in the box, so it fits a 360 px phone in English, from 375 px in Hebrew; one line, out of the flow, so the row doesn't move and, with the box at the top, it stays clear of the header's tabs; never takes a tap; hidden from screen readers, which hear the box's hint); the row is laid out left to right in Hebrew too, the user's call (§16.4); a pasted text's lines are joined with " · ", as an input has none; one word is a link, anything with a space is text; Enter sends; no Paste button), **Pinch it** (in English in Hebrew too, §16.8; tight at the sides; on a phone only as wide as Pinch it, a spinner instead of the word Sending… while it sends, so the field has the room (the user's call, 2026-12-03); from 768 px as wide as Sending…, so the field doesn't narrow as it sends, the launch audit's `states-7`); in the box, between the field and **Pinch it**, a picture button (it leaves the placeholder less room: at 360 px it ends in an ellipsis), "Upload photos of a recipe" (the `icon` button: no surface on hover, the icon turns the brand colour; 44 px, its name also as its title for a mouse; with photos waiting, their count on its corner and in its name): photos come instead of a link, so they have a dialog of their own (the user's call on 2026-12-01; from 2026-11-25 a link under the box, "Or upload photos of a recipe", with an (i) of its own; on 2026-11-30 the chosen photos waited under that link with a second Pinch it, which the paste box's Pinch it couldn't send: the launch audit's `help-1`). With the box empty and photos waiting, the box's **Pinch it** sends the photos, as the dialog's does (the user's call on 2026-12-01, not a better refusal; both buttons stay); it says Sending… meanwhile, and a failure opens the dialog with its message. The dialog (`Dialog`, in the middle of the screen at every width: on a phone exactly the paste box's width, from 640 px wider than it (52rem at most) and taller, its drop zone at least 16rem high, the user's calls on 2026-12-01; ✕ at the top) has the title, what to send (a photo of a cookbook page or a handwritten card, or screenshots of a post whose link doesn't work), a dashed drop zone that is also the picker (the whole dialog takes a drop of files, and lights the zone while they're held over it; a drop on the dimmed page isn't opened by the browser; with no room, or no files, the drag shows it won't be taken) (a label over a hidden file input, PNG, JPEG or WebP: "Drag photos here, or choose them", "Choose photos" on a touch screen, and the limits under it), then the chosen photos as square thumbnails, four to a row, each with a ✕ (focus goes back to the picker), that the first becomes the recipe's picture, and **Pinch it** (filled: the dialog's one action; unavailable until there's a photo), which sends them as one screenshots import (§8), closes the dialog and puts focus back on the picture button. Photos are checked as they're picked or dropped: one that would go past 4 in all, or isn't a picture, is refused whole ("Up to 4 photos in all…"), and with 4 the zone says "4 photos, the most for one recipe" and takes no more. Closed, the dialog keeps its photos for the next opening, and they and the box's text wait while the user is on another page of the app (a small store outside React, `waiting.ts`: on a phone a photo taken from the picker isn't in the camera roll; not across a reload, and dropped when a session ends, the launch audit's `flows-3`); it doesn't close while sending (its ✕ faded), and a failed send keeps them, its message in the dialog. The (i) under the box, under **Pinch it**, is hidden for now (the user's call on 2026-11-14: where it sits; `LazyPasteHelp` and its tests stay): "Where to find the link", a popover (Radix's, not a tooltip, which touch can't open; loaded on its first press, as the avatar's menu; Escape, Tab or Shift+Tab close it and put the focus back on the (i), the launch audit's `help-2`) with one line per app, by its share menu's names, which stay in English in Hebrew too (§16.8) (Instagram: on a reel, Share (the paper plane) → Copy link; Facebook: on a video or reel, Share → Copy link; TikTok: on a video, Share (the arrow) → Copy link; YouTube: on a Short or video, Share → Copy link), then that a recipe's text can be pasted too. (Screenshots were hidden from 2026-11-10 to 2026-11-25, the user's calls.) Under it the queue, headed by what's in it, "2 ready to review · 1 in progress · 1 failed · 1 for tomorrow" (the user's call, 2026-12-04: "2 ready" before; "for tomorrow": kept past the day's cap, D57) (leaving out what's none; a stalled one counts as failed): each import as a card with its picture (or its face, D25: the draft's emoji, else a cooking pot, with sparkles for a video, also while it cooks), its title (until the draft has one, what it was made from: "Instagram link", "Pasted text" or "Photos") and under it the link, the text or how many photos ("2 photos"), and where it has got to ("Ready to review · ◆ 3 things to look at" when the model marked fields, §6; while the worker has it, Fetching the video…, Reading the recipe… or Working on it…, a band of colours (blue, violet, pink, then the brand's rust, as Gemini's) sweeps across the muted words in the reading direction, the way apps show a model at work (the text colour was too faint to see, the user's calls on 2026-12-01): every point of it passes AA, and with reduced motion it stays still; after the step, every 3 s, one of 17 lines of what Pinch does to any recipe, never what's in this one ("Finding the ingredients…", "Checking the temperatures…", "Wrapping things up…"…), shuffled, each once until all have shown and never twice in a row; the step doesn't come back, and a screen reader hears only the step (the user's calls, 2026-12-03); Waiting to start…, "That didn't work. Trying again soon…" and, when the site refused Pinch (§15.6), "Instagram isn't letting Pinch in. Trying again in a few minutes…" (by the link's site; the user's call, 2026-12-04) stay still, as nothing works on them yet); a ready one's "Ready to review" is its link to the review, underlined (the user's call, 2026-12-03: until then a Review button beside it, and one still cooking a disabled "Cooking…" in its place), one still cooking has no button, a failed one Retry (unless D23) and Dismiss, a stalled one Dismiss | Empty queue (the field alone: the line on what Pinch does is hidden for now, the user's call on 2026-11-11); the queue can't load (Try again); a link from another site or too short a text refused under the input (in a room kept for two lines, so a message doesn't move the centred row, `states-7`); past the day's cap, a link is kept for tomorrow (D57); with a day's worth already kept, the 429 says the day's limit (the user's, or everyone's, D30) as a quiet note under the input (muted, a status, not an error: the field isn't marked and keeps what was pasted; Retry and the photos' dialog say it the same way, and the toast's Retry in a neutral toast) |
| `/recipes` | My recipes | Search (titles and ingredients; it runs on Enter), tag chips (five common tags, fixed: counting the household's most-used needs an API of its own), and Filters (§7): Sort (Newest, Quickest, A–Z; while searching, Best match comes first and is the default, and the others are followed only once picked), Time (Any, 15 min or less, 30 min or less, 1 hour or less), Source (YouTube, Facebook, Instagram, TikTok, Photos, By me: D52), then the five tag facets. On a phone they are a bottom sheet of chips (a dialog in the middle from 768 px, as every sheet), each applied as it's picked; its Clear takes the filters off and keeps the order, and "Show N recipes" closes it, counting what the list has loaded ("Show 50+ recipes" when more pages follow, "Show the 50 best" for a full search); the Filters button counts the filters on, not the order. From 1024 px they are a panel of radios and checkboxes on the left, a column of its own that stays in view and scrolls inside itself when it's taller than the screen (no per-value counts: one more query per value), Sort is a select beside the search (shadcn's NativeSelect, with no visible label: its choices name it), the applied filters also repeat as removable chips by the count, and a "Skip the filters" button (shown while focused) takes the keyboard past the panel to the search. Clear all and Clear filters keep the order. Filters live in the address (`/recipes?q=egg&tags=meal:dinner&source=instagram&time=30&sort=quickest`; the default order is left out, and a value written twice is read once). A grid of cards (2 columns, 3 from 768 px, 4 from 1024, 5 from 1280): picture with where it came from on it (a site's name, Photos, Plain Text or By me: D52; where there's no picture, the recipe's emoji on a soft tile, D25, or when it has none a cooking pot, with sparkles for one from a video), title, then time and ingredient count ("10 min · 2 ingredients") | Loading (cards' shape), no recipes yet (an empty state, below: a basket, "Pinch one from a reel, or write your own." and Pinch a recipe, to Add recipe), none match (names the search and tags; Clear filters, or Clear search when only a search is on, and Search all recipes for the words when tags were also on), error (an empty state, under the search; Try again); 50 at a time, then Show more |
| `/recipes/:id` | A recipe | Breadcrumbs *My recipes › title*; the picture (without one, its emoji on a soft band, lower than a picture's: D25); the title and a subtitle naming the source (Instagram, YouTube, Facebook, TikTok: a link to the post, named by its site until the API keeps the author; then, under the subtitle, D56's offer: "This recipe is in Hebrew. Translate to English", or for a translated one "Translated from English, its units converted. Show the original" (only that it was translated on paper); "From pasted text" or "From photos" for an import without a link; or "Written by you"), serves and times; tags (each opens My recipes filtered by it); **Cook**; ⋯ with Edit, Print or save as PDF (D49), Share ("coming soon") and Delete (asks first; then the recipe leaves the cache, so Back to it is not found: launch audit edges-11); nutrition ≈; ingredients beside the steps from 1024 px; "Similar recipes of yours" (up to 4 cards, D51, smaller than My recipes': one row, 112 px wide on a phone, where it scrolls sideways, 144 px from 640 px; none: no section); Comments ("coming soon") | Loading (none when opened from My recipes: the list's copy shows while it loads), error (Try again), not found |
| `/recipes/:id/cook` | Cook mode | Breadcrumbs *My recipes › title › Cook* (no Exit), the source in the subtitle; one step per card, swiped sideways (native scroll snap; the next card peeks 24 px, and a tap on it, or Tab into it, brings it in; the step is set once the row has stopped for 100 ms), ‹ › and dots kept for those who don't swipe (dots up to 7 steps), Back and Next instead from 768 px, and the ← → keys (not from a field, menu or dialog); "Step 2 of 6" and a bar; the step's ingredients on its card, all of them folded below (a panel on the left from 1024 px), ticked off in both at once; on the last step › or Next turns into Done; timers, Wake Lock and Done as before (§14 of M7: started once, kept at the bottom, ringing at zero, ended on leaving), and below 1024 px the timers and the ‹ › (Back, Next) row share one footer pinned to the bottom, so a short phone never hides one under the other; a timer reads "19:58 left · 20 min timer"; each card is as tall as its step, from 768 px a card fills the row (no peek) | Loading (the step's shape), error (Try again), not found |
| `/recipes/new` | Write a recipe | The editor, empty (breadcrumbs *Add recipe › Write a recipe*), under a tip: got it as text? Paste it on Add recipe. Title (examples as placeholders), description, ingredients as amount · unit · name rows with a note (on its own line on a phone) and ✕, steps as numbered boxes with ✕, Add ingredient and Add step (Paste a list and reordering aren't built: nothing parses a pasted line yet, and the form never had an order to change); then the source ("Written by you"), serves and times, and tags as chips with ✕ and Add tag (a sheet of the facets, as Filters, under the user's own tags and the button that adds one, D53; the sheet opens with focus on itself, so a phone's keyboard stays down); Cancel and **Save recipe** pinned to the bottom. No picture by hand, and no Change picture or source link: the API has no upload and keeps the source (D20) | Each error under its field from the first Save (§8.1), focus on the first, "N things to fix before saving" above the Save bar, the one line a screen reader hears (a status, its text changing; the fields' errors are read with their boxes, not alerts: launch audit a11y-6); saving; failed (keeps what was typed) |
| `/recipes/:id/edit` | Edit a recipe | The same editor, filled, with its picture (*My recipes › title › Edit*); Cancel and **Save changes** | Loading (the form's shape: breadcrumbs, title, description, three ingredient rows, the details and the Save bar; launch audit states-5), error, not found; then as Write a recipe |
| `/imports/:id` | Review a draft | The same editor, filled from the draft (*Add recipe › Review: title*), with its picture (and under it, small, "Other pictures" to choose instead, D58), under a banner that says where Pinch read it (the site, the text you pasted, your photos) and links to the post (Watch the video); under it, a draft in another language than the page's says so with **Translate to Hebrew** (or English) (D56): Translating… while it waits, then the form filled again from the translation, "Translated from English, its units converted." and **Show the original**, which brings it back (and Translate the translation, both with no call); a failure, or past the draft's three, says so under it and leaves the form as it was; a draft whose language isn't known has no offer. The offer is at the top, as a translation replaces what's in the form: with changes, the first press says "This replaces the changes you made." and the button becomes **Replace them**. After it, the focus is on the way back, which its sentence describes. The fields the model was unsure of (§6) are marked: a dashed box, and under its row ◆ and the reason, which the box points to (`aria-describedby`); changing the field clears its mark, and removing a row moves the marks of the rows under it. Under the banner, "◆ N things to look at, marked below" and Go to the first (focus on the first marked box). Marks don't block Save, and a saved recipe doesn't keep them. Discard (asks first, "Discard this draft?" with its title as it is now, then the toast; not while saving) and **Save to My recipes** (approves it and opens the recipe) | Loading (the form's shape, as Edit), error; no draft yet, or no such import ("No draft to review", and why: still cooking, failed or gone; links to Add recipe; while it cooks the page asks again every 2 s and opens the draft once it's ready: launch audit edges-10); then as Write a recipe |
| `/login` | Log in | Signed out only (§8.3): no header, the wordmark over a card in the middle of the screen (the tabs and counts are a signed-in user's). Email and Password (filled in by the browser: `email`, `current-password`; "Forgot password?" by Password's label, M11, keeping the email typed), **Log in**, then "New to Pinch? Sign up" (keeping `?next=`), and under the card Privacy (D55) and the language switch; "or", then "Continue with Google" (an outline button with Google's "G"; hidden when the API has no Google settings, §8.3); the wordmark is drawn inline (an `<img>` was the page's LCP, docs/metrics/m09.md) | Each error under its field from the first Log in, focus on the first; logging in; "That email and password don't match." (401, either one wrong); "Too many tries. Wait a minute and try again." (429); "Something went wrong. Try again." (a 500); "We couldn't reach Pinch. Try again." (no answer); "Couldn't sign in with Google. Try again." (back from Google with `?error=google`, right above the Google button); a sent form's error goes while it's sent again; a pending button (Logging in…, and every button's pending state) keeps its colour, with `aria-busy`, and only an unavailable one is faded |
| `/signup` | Sign up | As Log in: Name, Email, Password ("At least 8 characters", `new-password`; the hint gives way to an error), **Sign up**, then "Already have an account? Log in"; under the card, as on Log in, Privacy (D55) and the language switch | As Log in; an email with an account (409) says "An account already uses this email." with a Log in link, which brings the email along (router state) and puts focus on Password; the API's field errors (400) on their fields |
| `/privacy` | Privacy | For anyone, signed in or out (D55): no header, the wordmark (a link to `/`, Add recipe or Log in) over a card as wide as a line should be (42rem), "Privacy", a short intro, then What Pinch keeps, Who else sees it, Cookies and storage, How long, and Deleting your account; the language switch under it. Linked as "Privacy" under Log in's and Sign up's card, before the language switch | None: static text, in the page's language |
| `/forgot` | Forgot password | As Log in (M11, §8.3): Email, **Send the link**, then "Back to Log in" | Sending; then, in the card's place, "Check your email" and "If an account uses a@b.com, a link to set a new password is on its way. It works for an hour." (the same for any email); 429 and no answer as Log in |
| `/reset` | Set a new password | As Log in, signed in or out (a reset ends every session anyway): New password ("At least 8 characters", `new-password`), **Set password**; signed in, it loads `/` | Saving; "This link has expired or was already used." with "Ask for a new link" (`/forgot`); no token in the address says the same; the password's errors under it |
| anything else | Page not found | Get back to My recipes (a button), as an empty state (below) | — |

**Empty states** are one component (`EmptyState`): an icon (decoration, hidden from screen
readers), a title, a line under it and the way on, centred in the height and width under the
header. Not found (a pin crossed out; Back to My recipes), the page that didn't load (a cloud
crossed out: what the error boundary around every page shows; "Check your connection, then reload the
page." and Reload) and My recipes' no recipes yet (a basket; Pinch a recipe). A recipe that
doesn't load (its page, edit, cook mode, a draft's review) and My recipes that don't load are
empty states too: the cloud, "Check your connection, then try again." and Try again (a quiet
button), and so is Add recipe's queue that doesn't load, an h2 under the box (the launch audit's
`states-3`). My recipes' no-match is one with a magnifier crossed out, what narrowed it and Clear
filters (or Clear search) as the quiet button (`visual-9`). The page-wide ones are an h1; My
recipes' three are h2s under its hidden h1, centred in the height left under the search, which
stays. Try again isn't disabled while it asks ("Trying…"), and the error stays on screen
meanwhile (TanStack puts a query with no data back to pending, or to its placeholder, as it
refetches; `useTryAgain` keeps the error for the retry pressed, not for one nobody asked for), so the focus stays
on it; once the retry works, the focus goes to the page's h1, or on Add recipe to the queue's
heading (the box when the queue is empty), not to the page's start (`a11y-4`). After it, the
queue keeps the error's height, so the box above doesn't move. Offline, a page's data fails at
once into these (TanStack's `networkMode: "always"`, in `main.tsx`), rather than waiting as a
skeleton until the network is back, and fills in by itself once it is (`refetchOnReconnect`).

Every page opened from inside the app (a tab, a card, a crumb, Cook, Edit, Cancel, a save, a
toast's View...) takes the focus on its title, so the keyboard and a screen reader carry on from
there rather than from the page's start: `PageHeading`, every page's h1, does it as it's drawn, so
no link has to ask, nor Back (the accessibility audit's F6, 2026-12-24; until then only some links asked). A
page the browser itself loads, and a filter, leave the focus alone. The toasts' region is on the
page from a second after it opens, empty, so a screen reader hears the first toast too (F8). A toast's
button that opens no page (Undo, Try again, Retry) closes its toast, and the focus goes back to
where it was before the toast (Sonner's own), or, when that's gone (the deleted recipe's page),
to the page's h1 (every page's h1 has `tabIndex` -1), not to the page's start (launch audit
`a11y-3`, 2026-12-02).

What a form needs is said before it's sent (WCAG 3.3.2, the accessibility audit's F4, 2026-12-24):
"(required)" beside a field's label (the title; Log in's and Sign up's), "(at least one)" after
Ingredients and Steps, and `aria-required` on
each of these fields, each ingredient's name and each step. The rest is optional.

Leaving the editor with changes asks once: Cancel ("Discard your changes?"), a draft's Discard
(always, as it deletes it), and closing or reloading the tab (the browser's own question). A link
inside the app (a breadcrumb, a tab, Back) doesn't ask: that needs a data router's `useBlocker`, and
the router is declarative (D21). The editor is as wide as a recipe's page, so its breadcrumbs start
where the recipe's do (launch audit visual-8, 2026-12-01). Two columns from 1024 px: what you edit
most (title, ingredients, steps) on the left, at most 48rem wide, the picture, source, details, tags
and Save on the right, at the page's far edge, which stays in view and fits the window under the
header and breadcrumbs, scrolling itself on a short screen with Save pinned at its bottom, so Save
is whole in view from the first paint (launch audit states-11, 2026-12-01). On a phone the page
reads in the same order (source, details and tags after the steps; only the picture comes first, as
on a recipe's page), so the keyboard and the eye go the same way; the Save bar's buttons are a
phone's width up to 1024 px.

**In Hebrew** (M10, §16) every screen is the mirror of the above, "left" and "right" read as start
and end, the header too (the user's call, 2026-11-14, which replaced the centred logo of 2026-11-13;
§16.4): the logo at the right, the tabs centred, Write a recipe and the avatar at the left, the
avatar's menu opening from there. Write a recipe floats bottom left below 1024 px; toasts sit bottom
left from 1024 px; My recipes' filter panel is on the right from 1024 px, and the editor's main
column too; a breadcrumb's › and cook mode's ‹ › point the other way, and there the next card comes
in from the left, and ← goes to the next step. What a user or a post wrote keeps its own direction
(D43): a Hebrew recipe reads right to left in English, an English one left to right in Hebrew. Log
in and Sign up have a quiet switch under the card, the other language named in itself ("עברית" in
English, "English" in Hebrew), which reloads the page in it.

### 14.1 All recipes (X1–X5, D61)

The third tab, **All recipes** (`/explore`), is the recipes people saved from public posts,
ranked, for a user to copy into My recipes. The address names the page's job rather than the
tab's label, which may change, as New recipe became Add recipe (D24). The tabs go from the
user's own work outward: Add recipe, My recipes, All recipes. It's its own lazy chunk; until X3
it was a Coming soon page.

The user's calls (2026-12-21), D61:

- **Where its recipes come from: the shared `links` cache (§4.6).** One answer per public post,
  with its picture and no owner, already shared and said so on the privacy page. A user's own
  recipes stay private: pasted text, photos and recipes written by hand never appear. Only
  posts someone saved are on the shelf (a recipe, not deleted, with that `source.linkKey`):
  a draft nobody kept isn't. Posts pinched before All recipes are on it too: the cache never
  said who pinched them.
- **One card per post,** from its newest answer (a post read again under a newer prompt has a
  version more, §4.6).
- **Popular** (the default) is how many people have a recipe from the post, each once however
  many copies, not deleted; then the last saved. **Newest** is the last saved first. Both are
  worked out from `recipes` on every request (`findExplore`), so a delete or a restore counts at
  once and there's no counter to keep in step. L1 already stops one user counting twice. The
  cost: every page reads every answer, pictures and all, and counts every post's savers before
  it cuts the page; fine for hundreds or a few thousand posts (§11). A page is an offset into
  that order, as the order is worked out (at most 10,000 in), 60 cards (the last row full in
  every grid): a save between two pages can move a post across the cut, so the client drops a
  card it already has.
- **Only a site's key:** a post keyed `url:…` (a share link with no id we read, §4.6) isn't on
  the shelf: its key is the link, which can name who shared it.
- **Language:** the page's by default, with All languages. An answer's language is the
  model's (D56), or for one from before it, Hebrew by its title's letters, else English.
- **A card opens a preview** (`/explore/:key`, X2 and X4): the picture, ingredients and steps,
  read only, with a link that credits the original post. Its **Save to My recipes**
  (`POST /api/explore/:key/save`) makes the post's newest answer the user's recipe at once, with
  no review and no import: it was read and saved before, and they can edit their copy later (the
  user's call, 2026-12-22; from X4 until then, Pinch it sent the link to `POST /api/imports` to
  be reviewed as any draft). The recipe has the answer's fields, its nutrition, emoji, language
  and picture, and the post as its source, with the key; not the answer's marks, as there's
  nothing to review. Free: no model is called. One the user has (a recipe, or an import still in
  the queue) is pointed to, a 409 as L1's. A post the user has a copy of says so: on its card a
  ✓ in the brand's colour, ringed in the page's, at the picture's top start corner (read out "In
  My recipes", and its tooltip for a mouse), and on
  its preview **Open in My recipes**, a link to their recipe, in place of Save (the API sends
  `myRecipeId` with each card and preview). Not idempotent as approve is (§4.4): two saves at the
  same moment could make two copies, and the client sends one at a time. The link is
  rebuilt from the key (`urlOfKey`), as the cache never keeps the link pasted: Instagram's
  `/p/ID/`, YouTube's `watch?v=ID`, Facebook's `watch/?v=ID`, TikTok's `/@_/video/ID` (the
  author isn't kept: `_` in their place, as yt-dlp writes it; yt-dlp reads such a link, tried
  on a real post in X5); `linkKey` of it is the key again.
  The page (X4) is a recipe's page, read only: the crumb back to All recipes (its tab stays
  selected), the picture, the title, the post credited (`RecipeSource`) · serves, times · how
  many saved it, the description, Save to My recipes, the ingredients and steps. Saved, the
  toast says Saved to My recipes, and Open in My recipes takes the button's place and the focus;
  a post the user has is pointed to (`useShowExisting`); any other failure is an alert under the
  button. The ingredients and
  steps are the recipe page's lists (`IngredientList`, `StepList`). A post nobody has any more (or a key never shared) says so
  ("This recipe isn't shared any more") with Back to All recipes, in place of the app's Page not
  found (`NotFoundPage`, its words and way back passed in).
- **The page (X3):** My recipes' width, its title and line in the same place, and where My
  recipes has its search, two groups: Popular or Newest, and the page's language or All
  languages (chips from 768 px; on a phone two small bars of joined buttons, as shadcn's Button
  Group, each chosen one with its ✓, the second under the first when they don't fit: the
  user's calls, 2026-12-22), kept in the address (`?sort=newest&lang=all`, only
  what isn't the default). The grid and cards are My recipes' (one card picture,
  `CardPicture`), the meta line ending with how many saved it ("3 saved", joined by a no-break space); Show more pages on.
  None in the page's language offers All languages; none at all, Pinch a recipe. A card is one
  link to its post's preview (X4), and Show more focuses the first new card, as My recipes.
- **Moderation:** `npm run links:forget <url>` takes a wrong answer off (§4.6); Report later.
- **A post's picture is kept a day** in the browser, not for ever as a recipe's: a newer answer
  (or a forgotten one, read again) can bring another, which a browser that has the old one sees
  only the next day. A version in the picture's address would end that, if it matters.
- **The privacy page** says the shared recipes are shown in All recipes, with how many saved
  each, from X1 (merges deploy, so the API is live before the page).

Slices: **X1** `GET /api/explore` and its indexes; **X2** a post's preview and picture
(`GET /api/explore/:key`, `…/thumbnail`); **X3** the grid page; **X4** the preview page and
Pinch it; **X5** e2e and the demo (`e2e/explore.spec.ts`: a post another cook saved, its
preview, Pinch it copying the shared answer); then Save to My recipes in Pinch it's place, and
the mark on a post the user has (the user's call, 2026-12-22). Search and filters come after.

## 15. Running in production (M11, D31–D38)

Pinch runs at the user's domain (`PUBLIC_URL`, say `https://pinch.example`) on Fly.io, with
MongoDB Atlas and Resend. The code is the development code; only config differs. Claude never
deploys, runs `fly` or reads production data: a merge deploys (D35), and the user runs the
steps of §15.9.

### 15.1 The shape

| Part | Where | Runs |
|---|---|---|
| `api` | A Fly machine (shared CPU, 512 MB) in one region near the user, always on | `node server/src/index.ts`: `/api` and the client's build |
| `worker` | Another machine of the same app and image, with no public port | `node server/src/worker.ts` |
| Database | Atlas M0, in the same region's cloud (Frankfurt for Fly's `fra`) | — |
| Email | Resend, from the domain | — |
| HTTPS | Fly's proxy, with a certificate for the domain | The one proxy `TRUST_PROXY=1` counts (§8.3) |

- **One image** (`Dockerfile`, at the root): a build stage runs `npm ci` and builds the client;
  the final stage is `node:24-slim` with Debian's `ffmpeg` and `python3`, `yt-dlp`'s own release
  (its version pinned, §11): its Python build, one process that starts at once (S0: the
  single-file build unpacked itself on every run and a timeout couldn't stop its child), and no
  JavaScript runtime (the worker only reads a YouTube link's info; Deno ran out of memory), the production
  dependencies, `shared/`, `server/` and `client/dist`. The server runs its TypeScript as in
  development (D17), so there is no server build.
- **The client from the API.** With `NODE_ENV=production` the API serves `client/dist` after
  its routes: `/assets/*` (Vite hashes their names) with `Cache-Control: public,
  max-age=31536000, immutable`; each JS and CSS file there also as its brotli copy, made by the
  build at its best level (`name.br`, vite.config.ts) and sent with `Content-Encoding: br` to a
  browser that takes it (Fly's proxy passes it as it is; its own compression is a quick level:
  the entry 228 kB that way, 160 kB this way, M11's metrics); `index.html` with `no-cache`, so a
  deploy reaches the next page load. A tab open since before a deploy asks for its version's lazy chunks, now gone: Vite's
  `vite:preloadError` then loads the page again, as the new version (`main.tsx`), once in 10
  seconds and only online, so a chunk missing for good shows the page's error, not a loop (never for
  Add recipe's steam, which the page is fine without: `optionalChunk.ts`); and any other GET outside `/api` that isn't a file gets `index.html`, for the router's
  pages. An unknown `/api/…` is still the JSON 404. One origin, so the cookies, SameSite=Lax and
  CSRF work as in development (§8.3), with no CORS. In development Vite serves the client, as now.
- **One address, `https://pinch.co.il`** (`PUBLIC_URL`): Fly holds certificates for it and for
  `www`; their A records (at LiveDNS, the registrar, whose panel has no AAAA) point at the app's
  shared IPv4. A
  request to any other host (`www.pinch.co.il`, `pinch-recipes.fly.dev`) is a 308 to the same
  path there, as the session cookie and Google's sign-in belong to one host; the health routes
  answer on any host, as Fly's checks ask the machine by its own address.
- **Always on:** the API doesn't stop when idle; a cold start would cost the first page its LCP,
  and the worker must run anyway to take jobs.

### 15.2 Config

Plain values are in `fly.toml`'s `[env]`; secrets only through `fly secrets set`, which the user
runs, never in the repo.

| Variable | Production | Where |
|---|---|---|
| `NODE_ENV` | `production`: Secure cookies, the client served, no `pino-pretty` | The image (`Dockerfile`) |
| `TRUST_PROXY` | `1`: Fly's proxy, one hop, adds the browser's IP to `X-Forwarded-For` | `fly.toml` |
| `PUBLIC_URL` | `https://pinch.co.il`: the one address (§15.1), Google's redirect and the reset link | `fly.toml` |
| `WORKER_HEALTH_PORT` | `8081`: the worker's inner health port (§15.3); unset (development, e2e), none | `fly.toml` |
| `GLOBAL_DAILY_IMPORTS` | 100 to start (D30's default is 500); it was 300 for a day for the test users' seeding (2026-12-22), and is again for their second (200 more posts), then 100 | `fly.toml` |
| `EMAIL_FROM` | `Pinch <hello@pinch.co.il>`, an address at the domain Resend verified | `fly.toml` |
| `MONGODB_URI` | Atlas's `mongodb+srv://…`, with its own long password | secret |
| `GEMINI_API_KEY` | The worker's key, and the API's for translations (D56) | secret |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | A production OAuth client, redirect URI `<PUBLIC_URL>/api/auth/google/callback` | secret |
| `RESEND_API_KEY` | Resend's, for the verified domain | secret |
| `YOUTUBE_API_KEY` | The worker's YouTube Data API key (D60), restricted to that API | secret |
| `HEARTBEAT_URL` | Optional: the worker's Healthchecks.io address (§15.5) | secret |

### 15.3 Deploying

- **`fly.toml`:** `[processes]` `api` and `worker`; `[http_service]` for `api` only (port 3000,
  HTTPS forced, one machine always running); `[deploy]` `release_command = "npm run
  db:indexes"`, so a deploy that adds an index makes it before the new code runs, and
  `strategy = "rolling"`: each machine is replaced in place and must pass its check, and a
  failed one stops the deploy. Blue-green would start a second set of machines beside the old
  ones, past the Free plan's 3 machines (D2 found this); the cost is a few seconds' gap on a
  deploy. One `api` machine: Fly's first deploy adds a second for high availability, scaled back
  with `fly scale count api=1`.
  `kill_signal = "SIGTERM"` and `kill_timeout = 180`: Fly stops a machine with SIGINT and kills
  it 5 s later by default, but both processes shut down gracefully on SIGTERM only, and the
  worker finishes the jobs in hand, each within its 150 s deadline (§4.3; S0 found the worker
  killed mid-job).
- **Health checks:** the API's is Fly's HTTP check on `/api/ready` every 15 s, so a version that
  can't reach the database never takes traffic. The worker has no port to the world, so it
  answers its own check on an inner one (`WORKER_HEALTH_PORT`, 8081): `GET /health` is 200 while
  each of its loops has gone round in the last 5 minutes (an attempt almost always ends within
  150 s, §4.3, but Gemini's upload of a video isn't under its deadline), else 503; a dozen lines
  of `node:http`. A failing check restarts nothing: it shows in `fly checks list` and stops a
  deploy. A worker that exits is started again by Fly.
- **On merge:** `.github/workflows/ci.yml` runs on every PR and every push to `master`:
  `npm ci` and `npm run check`, with a MongoDB service container for the server's tests. On
  `master`, once they pass, it runs `flyctl deploy --remote-only` with the `FLY_API_TOKEN`
  secret (a deploy token for this app only). Until now the gates ran only on the laptop: this
  is Pinch's first CI. A failed release command or check stops the deploy, and the old version
  keeps serving. To roll back: `fly releases`, then `fly deploy --image <the previous image>`,
  or revert the PR.

### 15.4 Security headers

`helmet` is already on every answer (`app.use(helmet())`); online it also covers the pages. Its
defaults stay: HSTS (a year, with subdomains; not on the preload list), `nosniff`,
`Referrer-Policy: no-referrer`, frame-ancestors `'self'`, and a CSP of `default-src 'self'`,
`img-src 'self' data:`, `style-src 'self' 'unsafe-inline'` (Sonner and Radix set styles as they
run), `object-src 'none'` and `upgrade-insecure-requests`. One change: `script-src 'self'
'sha256-…'`, for the inline script in `index.html` (§8.3). The API reads the `index.html` it
serves once at start, takes the inline script's text and hashes it, so the hash comes from the
very file it serves and can't drift: no build plugin, no test to keep in step. A change to the script (the theme's lines, U4, §16.2)
needs nothing here. The fonts are
served by the app, and Google sign-in is a page load, not a fetch. **One other origin:** the
avatar's Google picture (§8.3, §14) comes from Google's image host, so `img-src` must be
`'self' data: blob: https://*.googleusercontent.com`; without it the avatar falls back to the dumpling
(a blocked image is a failed load). And `blob:`: the photos chosen on Add recipe show from the
browser's own copy of the file (§14) before they're sent. Privacy: the browser fetches the picture from Google, which
sees the user's IP when the picture shows (in the header, or the unfolded picker), but not which page (`Referrer-Policy: no-referrer`): the
same Google account that signed them in, so it tells Google nothing new about who they are.

### 15.5 Monitoring and backups

- **Logs:** pino's JSON lines, read with `fly logs` or Fly's free Grafana (`fly-metrics.net`),
  which also charts the answers by status (5xx), memory and restarts. An error's line is level
  50 with its stack (§8.2).
- **Down alerts** (optional, free, the user's accounts): UptimeRobot asks `<PUBLIC_URL>/api/ready`
  every 5 minutes and emails when it fails; the worker pings `HEARTBEAT_URL` (Healthchecks.io)
  every minute while its health is 200, and Healthchecks.io emails when the pings stop. Without
  `HEARTBEAT_URL` the worker pings nothing.
- **Gemini:** each attempt's tokens are already logged (M7); the API logs a warning when the day's
  global count reaches 80% of `GLOBAL_DAILY_IMPORTS`, once a day ("80% of the global daily cap
  used"); a budget alert in Google Cloud's billing
  (the user's) catches the spend itself.
- **The data's size:** Atlas's page shows it against M0's 512 MB (§11).
- **Real users' vitals** aren't collected in M11: the observer measures the production URL at the
  milestone's end.
- **Backups (D38):** `.github/workflows/backup.yml`, nightly (03:00 UTC) and by hand:
  `mongodump --uri "$MONGODB_URI" --archive --gzip` piped straight into `age`, encrypted to the
  user's public key (the repo variable `AGE_RECIPIENT`, as it isn't secret; the private key stays
  on the user's machine), kept 14 days as the run's artifact. To restore: download it, `age -d
  -i key.txt pinch.archive.gz.age | mongorestore --uri "<uri>" --archive --gzip --drop`
  (`--drop`, so a database with data takes it). The workflow needs `MONGODB_URI` as a repo
  secret too. GitHub turns a schedule off after 60 days without a commit, and emails to say so:
  a quiet stretch needs a run by hand or a commit.

### 15.6 Cloud IPs: the spike and its options (D34)

From a datacenter, Instagram, Facebook and YouTube often refuse or ask to log in. Gemini fetches
YouTube videos itself (§4.1), but the worker reads every link's info with `yt-dlp`, and downloads
Instagram and Facebook videos. **S0** runs the image as one machine of a throwaway Fly app, with
a throwaway Atlas database: the client and API run on the laptop against that database, the
worker on Fly, and about 10 real links go through it (Instagram reels and posts, Facebook, YouTube
Shorts and a `watch` link), plus the same two `yt-dlp` calls by hand in `fly ssh console`.
It records what fails and how (`yt-dlp`'s message), the worker's memory, and adds the results to
`docs/spike-results.md`. Then:

- **(a) It works:** nothing changes.
- **(b) It's blocked (the planned default):** the fallback that photo posts already have (read
  from the caption alone) is extended. An Instagram or Facebook download that fails reads the
  info alone (`readVideoInfo`) and, if it gets the caption, Gemini reads that. A YouTube link
  whose info can't be read goes to Gemini as its URL alone: a `shorts/` link is at most 3
  minutes by YouTube's own rule; any other link fails, as its length can't be checked. A post
  nothing can be read from fails as any error does (retried, then failed with Retry), with a
  readable message: "Instagram wouldn't let Pinch read this post. Paste its text instead."
- **(c) A residential proxy** for `yt-dlp` only (`YTDLP_PROXY`, a secret passed as `--proxy`),
  if (b) leaves too much out. It costs money monthly, so only with the user's yes.

**S0's result (2026-12-02, `docs/spike-results.md`): (a).** 11 of 12 links gave a recipe and the
twelfth was rightly "not a recipe". Three first attempts were refused (YouTube's "confirm you're
not a bot" once, Instagram's anonymous rate limit twice), and each retry worked. The user's call:
nothing changes; B1 waits for real failures in Fly's logs.

**The first real failures (2026-12-04):** for at least 20 minutes Instagram answered every
request from the worker with HTTP 429, from its first one that morning: the limit is per
address, and the worker's was Fly's shared one, used by other apps too. Each import's three
tries, 10 s and then 60 s apart, all met it, and the card blamed the post ("We couldn't turn this into a
recipe."). Two changes, neither (b), which can't help when even the info is refused:
- **A static egress IP** (`fly ips allocate-egress -r fra`, $3.60 a month, the user's yes; the
  organisation moved to Pay As You Go for it): only Pinch's own requests count against the
  limit. Still a datacenter address.
- **B1:** a refused `yt-dlp` (`HTTP Error 429`, "rate-limit reached", TikTok's "IP address is blocked", D59, or YouTube's "confirm you're not a bot", D60) throws `BlockedError`,
  retried after 5 and 15 minutes (§4.3), and failed with its own message, which says it was the
  site and what to do instead. Retry stays.

(c) only if failures go on after these.

**YouTube refuses every read (2026-12-21):** all 5 YouTube videos of 24 pinched that day failed,
each try met YouTube's "Sign in to confirm you're not a bot" (checked by hand in `fly ssh
console`), and the card said "We couldn't turn this into a recipe." **D60:** the bot check is a
refusal too, and a refused YouTube video's info comes from the YouTube Data API instead.

### 15.7 Cost a month

| Line | Cost |
|---|---|
| Fly: two shared-CPU machines, 512 MB each (no free allowance; RAM went up in Oct 2026) | about $4–8 |
| Fly: shared IPv4 and IPv6, the certificate, a little bandwidth | about $0 |
| Atlas M0 | $0 |
| Resend (3,000 emails a month, 100 a day) | $0 |
| The domain (about $10–15 a year) | about $1 |
| GitHub Actions (a public repo), UptimeRobot, Healthchecks.io | $0 |
| Gemini | as used; bounded by `GLOBAL_DAILY_IMPORTS` |
| **Total** | **about $5–9, plus Gemini** |

### 15.8 The data

Production starts empty: the user signs up there. The local data isn't moved. If it's wanted, one
line moves all of it, the account included (the same email and password):
`mongodump --db pinch --archive | mongorestore --uri "<Atlas's URI>" --archive`.

### 15.9 The user's steps

- [ ] Create the Fly.io, MongoDB Atlas and Resend accounts (and, optionally, UptimeRobot and
      Healthchecks.io).
- [ ] Buy the domain; add Fly's records for it (`fly certs add <domain>` shows them) and
      Resend's records to verify it for sending.
- [ ] In Atlas: an M0 cluster in the machines' region, a database user with a long password,
      network access `0.0.0.0/0` (§11).
- [ ] In Google Cloud: the production redirect URI `<PUBLIC_URL>/api/auth/google/callback`; a
      budget alert on Gemini's billing.
- [ ] `fly secrets set` the secrets of §15.2.
- [ ] Add the repo secrets `FLY_API_TOKEN` (`fly tokens create deploy`) and `MONGODB_URI` (for
      backups); generate the `age` key pair (`age-keygen -o key.txt`), keep its private key, and
      add its public key as the repo variable `AGE_RECIPIENT`.

## 16. English and Hebrew (M10, D39–D47)

Pinch speaks English and Hebrew. Facebook's language switching is the guide: the choice is saved
on the account and follows the user to other devices, switching reloads into the new language,
the whole interface turns direction, and what the user wrote keeps its own. English stays exactly
as it is today.

### 16.1 Choosing the language (D40)

- **On the account:** `language: "en" | "he"` on the user (§6), in `me` (§8). An account from
  before M10 has none and reads as English, so nothing changes for it until its user switches.
- **The picker** is in the avatar's menu (§14): Language, then "English" and "עברית" as radio
  items, each named in its own language (with `lang` on each, so a screen reader says it right).
  Picking the other one sends `PATCH /api/auth/me { language }` (JSON only, as D29's mutations;
  any other field is a 400), which saves it and sets `pinch_lang`; then `location.reload()`. A
  failure is the "Couldn't save" toast with Try again, in English as every toast (§16.8).
- **Signed out** (Log in, Sign up, Forgot password): the cookie if this device has one, else
  the browser: Hebrew if any of its languages (`navigator.languages`) starts with `he` or the old
  `iw`, or if its time zone is Israel's (`Asia/Jerusalem`, or the old `Asia/Tel_Aviv`), otherwise
  English. The time zone is the browser's location without asking (the user's call, 2026-11-12):
  many Israelis keep their phone in English, and the zone needs no permission prompt, as the
  Geolocation API would, nor a lookup of the IP's country on the server. One who'd rather have
  English (a tourist, a Russian or Arabic speaker) has the switch, and the account keeps the
  choice from then on. A quiet switch under the card names the other language in itself;
  it sets `pinch_lang` in the browser and reloads. A sign-up keeps the language it was shown
  in: Sign up sends it (`language` in the body), and "Continue with Google" carries it
  (`/api/auth/google?next=…&lang=he`, kept in the `pinch_google` cookie with `next`) for an
  account Google creates. Signing in to an existing account takes the account's.
- **A new device:** the page starts in the cookie's or the browser's language. When `me` answers
  with a user whose language differs, its answer has already set the cookie, so the client
  reloads once, before anything is drawn (SessionGate is still waiting). Only when the cookie now
  says the account's language: a browser that refuses cookies stays as it is rather than loop.

### 16.2 Before the first paint (D41)

The inline script in `index.html` (§8.3) grows by a few lines, before the queue's preload:

```js
const saved = /(?:^|; )pinch_lang=(en|he)(?=;|$)/.exec(document.cookie)?.[1];
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const hebrew =
  navigator.languages.some((l) => /^(he|iw)\b/i.test(l)) ||
  zone === "Asia/Jerusalem" || zone === "Asia/Tel_Aviv";
const lang = saved ?? (hebrew ? "he" : "en");
document.documentElement.lang = lang;
document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
```

It runs before any CSS or JS, so the first frame has the right `lang` and `dir` (and with them
the scrollbar's side and the fonts). From then on `document.documentElement.lang` is the
language: `main.tsx` reads it, never the cookie. It stays one script, so online the CSP still
has one hash, and that hash is computed by the API from the file it serves (D36, §15.4): the
change needs nothing else. `index.html`'s own `lang="en"` stays, for a browser without scripts.

Since 2026-11-13 (§16.3) the script also preloads the language's strings, a `<link
rel="modulepreload">` to `en`'s or `he`'s chunk, so they come with the entry rather than after it
has run. The chunks' names are hashed, so the build writes them into the script (a small plugin
in `vite.config.ts`; the dev server serves the source path the file has). The script's text, and
so its CSP hash, now changes with each build: online that needs nothing, as the API hashes the
file it serves at start (D36, §15.4).

Since U4 (2026-11-13) it also sets the theme, after `dir`: the avatar's menu's choice on this
device, else the system's, as `<html data-theme>`, and the `theme-color` meta to that theme's
page colour (§14, "The theme"):

```js
let theme = null;
try {
  theme = localStorage.getItem("pinch_theme");
} catch {}
const dark =
  theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
document.documentElement.dataset.theme = dark ? "dark" : "light";
document.querySelector('meta[name="theme-color"]').content = dark ? "#17130f" : "#fbf8f2";
```

So the first frame is in the right theme and the logo's first file is the right one. Storage a
private window blocks reads as no choice. The CSP needs nothing: the API hashes the served file.

### 16.3 Strings (D39)

- `client/src/i18n.ts` sets up i18next with `lng` from `<html lang>`, React's escaping
  (`escapeValue: false`), and only that language's strings: each language is a lazy chunk of its
  own (`client/src/locales/en.ts` and `he.ts`, one object each, keys grouped by area: `header`,
  `auth`, `imports`, `recipes`, `editor`, `cook`, `validation`; not the toasts, which stay
  English, §16.8). `main.tsx` waits for the page's chunk before the first render, alongside the
  queue's wait it already has (§8.3), and `index.html`'s script preloads it (§16.2), so it adds no
  round trip of its own and nothing is drawn before its strings (but the toasts'). No fallback
  language (`fallbackLng: false`): `tsc` makes `he` complete, and a fallback to English would
  fetch it for Hebrew too. If the chunk can't be fetched (offline mid-load, or a deploy that
  replaced it), `main.tsx` renders `AppDidntLoad` instead of the app: fixed text, no i18n, in both
  languages ("Pinch didn't load. Check your connection, then reload." / "Pinch לא נטען. כדאי
  לבדוק את החיבור ולטעון מחדש."), with a Reload button. `e2e/strings.spec.ts` blocks the chunk. `validation` is shared's `messages`, which the schemas already put in
  the entry: `en`'s chunk refers to it there, not a copy.
- **Changed by the user on 2026-11-13** (after M10; docs/metrics/m10.md, Worth doing 1 and 2):
  English was in the entry, as the default and the fallback, so a Hebrew page downloaded it and
  never used it, every slice's strings cost every route, and cook's LCP was at 2.46 of 2.5 s.
- **Typed keys:** i18next's `CustomTypeOptions` reads the type of `en`, so `t("a.missing")`
  fails `tsc`. `he` is declared as `Translation<typeof en>`: the same keys, each a string, and an
  optional `_two` beside a plural (Hebrew's dual, "שעתיים"). A missing or extra Hebrew key fails
  the build.
- **Plurals** by i18next's `count` (`Intl.PluralRules`: English one/other, Hebrew one/two/other),
  with each form written whole. The hand-made ones go: `count === 1 ? … : …` in the queue's
  heading, "N photos", "N recipes match.", "Show N recipes", "N things to fix", "N things to look
  at", the header's hidden "recipe(s)" and the card's "N ingredients".
- **Numbers and times by `Intl`** with the page's language (`pageLanguage()`), never by hand:
  `formatNumber` (`lib/formatNumber.ts`, `Intl.NumberFormat`) for minutes and nutrition, the
  numbers that can pass 1000; smaller counts (a step's number, how many ingredients) are said as
  they are. The unit stays in the string ("{{minutes}} min",
  "{{minutes}} דק׳"), which is word for word what Intl's `style: "unit"` says in both languages
  (checked in I8). Intl changes only numbers from 1000 up ("1,440 min", "≈ 1,250 kcal", in
  English too); Hebrew's digits are Western. A plural's `{{count}}` is i18next's, which picks
  its form by it (§16.9). The cook timer's `19:58` stays digits; its words are translated. No
  dates or relative times are shown today; one would use `Intl.DateTimeFormat` or
  `Intl.RelativeTimeFormat`. Text a user wrote (a step's "8–10 minutes") is theirs, not formatted.
- **Page titles** (React's `<title>`): translated, with "· Pinch" kept. A title that holds a
  recipe's (Cooking {{title}}) wraps it in Unicode isolates (U+2068 … U+2069), as a `<title>`
  can't hold `<bdi>`.
- `index.html`'s meta description stays English: the only page a crawler reaches is Log in,
  and a crawler sends no Hebrew cookie or language.

### 16.4 Right to left (D42)

- **Logical classes.** About 30 physical classes are in `client/src` today (`pl-9`, `left-3`,
  `-ml-4`, `right-1.5!` in Sonner's classes, `rounded-l-none`…, by grep, 2026-11-12). Each
  becomes its logical twin: `ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start/end`,
  `rounded-s-/e-`, `border-s-/e-`. Centred ones (`left-1/2` with a translate, the dialog) are the
  same both ways and are written `inset-x-0 mx-auto`, so the test of D42 has no exceptions. `rtl:`
  is used only where no logical class says it: a mirrored icon. `justify-*`, `flex` and `grid`
  already follow `dir`.
- **The test:** a Vitest file reads every `.ts` and `.tsx` in `client/src` and fails on a
  physical class (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`,
  `rounded-l`, `rounded-r`, `border-l`, `border-r`; also negative, with `!`, the corners
  `rounded-tl`…, `scroll-ml`… and `float-`/`clear-left`), naming the file and line. It matches
  classes, not words: margin, padding and inset need a value after them (a number, `px`, `auto`,
  `full`, `[…]`), so prose ("the top left corner", "bottom-right") passes.
- **The header** (§14) is mirrored like the rest, with no class of either direction: its grid
  follows `dir`, and the tabs are centred in both languages (the user's call, 2026-11-14). From
  2026-11-13 to 2026-11-14 the Hebrew logo was centred instead, the one exception to mirroring,
  with breakpoints of its own.
- **Icons that mirror** (`rtl:-scale-x-100`): those that point the reading way. ChevronLeft and
  ChevronRight (cook mode's ‹ ›, a breadcrumb's separator), ExternalLink (its arrow leaves toward
  the end), LogOut (its arrow too), and any back, forward or send arrow added later. **Not
  mirrored:** the logo and the P mark, Sparkles, the cooking pot, emoji, Check and CircleCheck,
  a clock or timer, a play triangle, Search, the pens, Plus, X, Trash, Share, ImagePlus,
  SlidersHorizontal, Ellipsis, the spinner, the warning triangle, ChevronDown. They are things,
  not directions (Material's rule).
- **Radix** reads the direction from a `DirectionProvider` (`Direction.Provider` from
  `radix-ui`) around the app, set from `<html dir>`: the dropdowns' `align="end"` then opens
  toward the left in Hebrew, and the radio groups' arrow keys follow. Sheets open from the
  bottom (or in the middle from 768 px), so they don't flip; their ✕ moves with `end-`.
- **Sonner**'s wide position becomes `bottom-left` in Hebrew (`top-center` stays); the close
  button's `right-1.5! left-auto!` and the room kept for it (`pr-8!`) become `end-1.5! start-auto!`
  and `pe-8!`. Its toasts are English in both languages (§16.8), so the Toaster is `dir="ltr"`
  inside a `lang="en"` wrapper: each toast reads left to right, its button and ✕ on the right, in
  the page's corner.
- **Add recipe's paste row is not mirrored** (the user's call, 2026-11-13): the box (Pinch's
  sparkles on the left, the picture button and **Pinch it** on the right) and the row under it
  (the (i), hidden for now, on the right) are `dir="ltr"` in
  Hebrew too, as in English. A
  deliberate exception to mirroring, as the toasts are (§16.8): the user wants the box to look the
  same in both languages, the way a search bar with its button often does. Its words still read
  right to left. The input is `dir="ltr"` while it's empty, as its placeholder is English (§16.8,
  2026-11-14), so the placeholder and the caret sit on the left, by the sparkles, and `dir="auto"`
  once something is typed (a link left to right, Hebrew right to left, §16.5), with the `lang`
  of what's typed (LA14). The photos' dialog and the (i)'s popover take the page's
  `dir` (in Hebrew the first photo is at the right). Physical
  `dir="ltr"`, not physical classes: inside it the logical classes (`start-3`, `ps-6`, `-me-px`)
  resolve to the left and right by themselves, and the test of D42 still has no exceptions.
  LazyImportForm's stand-in is drawn the same way.
- **Cook mode's row** scrolls the other way: in RTL `scrollLeft` runs from 0 to negative, and
  the cards' `offsetLeft` from the right. `StepCarousel` and `nearestStep` measure each card's
  distance from the row's start edge, so one rule serves both; ← and → swap meaning (→ is back
  in Hebrew), as the swipe does by itself.
- **Number fields** (servings, minutes) are text fields with `inputMode="numeric"`: digits are
  neutral, so they take the interface's direction and need no `dir`; the value sits at the start.
- **Native controls** (the Sort select, checkboxes, the scrollbar) follow `<html dir>` by
  themselves.

### 16.5 The user's own text (D43)

- `dir="auto"` on everything a user or a post wrote: a recipe's title, description,
  ingredients, steps and notes, in the list, the recipe, cook mode and the editor's fields (most
  have it since M5 and U11); the queue card's title and pasted text; a draft's "things to look
  at" reasons (in the recipe's language already, §9); the user's name in the menu; the breadcrumb's
  title. A list (ingredients, steps) takes it once, on the list: a recipe is in one language.
- **Its language too** (LA14, WCAG 3.1.2): beside each `dir="auto"`, on each `<bdi>` around a
  user's text (a title in a sentence or a toast, a tag) and on the step cook mode's status reads, a
  `lang` from `contentLang` (`client/src/lib/contentLang.ts`): `he` when its first letter is
  Hebrew, else `en`, read by the first letter as `dir="auto"` reads the direction, so the voice
  and the direction agree. A screen reader then reads a Hebrew recipe in the English interface
  with its Hebrew voice, and the reverse. The editor's boxes and Add recipe's paste box take it
  from what's typed, once they follow its direction (§16.4).
- **Where it sits:** a block of user text is as wide as its words (`w-fit`), so in the other
  language it stays at the page's start edge, under its heading, and reads its own way inside:
  the recipe's title, description, ingredients and steps, cook mode's title and step card, a
  queue card's title and link (LA4, LA14). Inside, `[dir="auto"]` aligns to its own start
  (globals.css): Safari would keep the page's right alignment for an English line in Hebrew.
- `dir="ltr"` on links and emails, wherever shown: the queue card's link, the email in the menu
  and in Forgot password's answer, the email fields (TextField gives `type="email"` it).
- **The import card** follows the interface again: today its lines are `dir="ltr"` "until the
  app is localised" (#113, the user's call on 2026-11-12). In M10 the card is laid out by the
  interface's direction, its title and pasted text `dir="auto"`, and a link `dir="ltr"`. This
  reverses #113 on purpose; the card's comment says why.
- Interpolated user text inside a translated sentence ("Discard {{title}}?") goes in `<bdi>`,
  so a Hebrew title in an English sentence, or the reverse, keeps the punctuation where it
  belongs. The sentence is split around the title by hand, not by react-i18next's `Trans`: its
  HTML parser cost the entry 4.2 kB gzip (measured in I4), and these sentences hold nothing but
  the title. The toasts (English, §16.8) put a recipe's title in a `<bdi>` too, in their sentence
  ("Deleted {{title}}") and alone as a description.

### 16.6 Fonts (D45)

- **Fraunces has no Hebrew** (the subset is Latin, as was the face; globals.css already says so):
  before M10, a Hebrew title fell back to Times New Roman, or Noto Serif Hebrew on Android.
- **The body font** is the system sans (zero bytes), which has Hebrew on every platform (San
  Francisco with its Hebrew, Segoe UI, Roboto with Noto Sans Hebrew). It stays, in both
  languages.
- **The Hebrew display face** is Rubik (SIL OFL), self-hosted beside Fraunces:
  `public/fonts/rubik.woff2`, the Hebrew block only, weights 500–600 (6.4 kB; the command and
  source are in `displayFont.ts`). It replaced Frank Ruhl Libre (Y1), a serif that was hard to
  read as a Hebrew title. A Hebrew title (`:lang(he)`, the page's or the title's own) is 500, and
  an `h1` 600 with `letter-spacing: -1px` (globals.css, outside a layer so it wins over the
  English titles' utilities). `displayFont.ts` adds it as a second
  "Fraunces" face with
  `unicodeRange: "U+0590-05FF, U+FB1D-FB4F"`, at the same moment as Fraunces, 1.5 s after load,
  added to `document.fonts` without `load()`: the browser fetches it only when a Hebrew title is
  drawn, so an English page with no Hebrew recipe pays nothing, and no page pays before its LCP.
- Until it arrives, a Hebrew title is in a fallback sized to match (`Rubik Fallback`: Arial at
  500 and Arial Bold at 600, sized from both fonts' files, as `Fraunces Fallback` is from
  Georgia's), so nothing moves when it swaps in. On Android, with no Arial, it's Noto Sans
  Hebrew and may shift once. Unlike
  Fraunces, it's added before it's loaded, so its `font-display: swap` applies: the fallback is
  drawn while it comes. Nothing is preloaded: neither face is on the LCP's path.
- U+2011, the non-breaking hyphen in "ל‑Pinch", is in none of the stack's fonts (Fraunces, Rubik's
  Hebrew subset, Georgia), so the browser draws it from a system font: fine for
  one short dash.

### 16.7 Server messages (D44)

What the server says that the user reads, found by grep on 2026-11-12:

| Where | How many | In M10 |
|---|---|---|
| `HttpError`s in the routes and `errors.ts` (`signed_out`, `too_many_tries`, `email_taken`, `daily_limit`, `link_pinched_before`, `not_found`…) | 18 | Already shown by `code` and status in the client's own words (`submitError`, `limitNote`, the toasts): those words are translated, except the toasts', which stay English (§16.8); the server's English stays for logs and tests |
| The shared schemas' field messages (`shared/src/recipe.ts`, `auth.ts`, `import.ts`, `tags.ts`), shown under fields from the client's own check and from the API's 400 `fields` (Sort, Time and Source only in the API's 400 to a direct call; the page drops a bad value) | 37 | Named in `shared/src/messages.ts` (`titleRequired: "Give the recipe a title."`), which the schemas use; the client turns a message back into its key and shows `t("validation.<key>")` |
| The limit notes (`dailyLimitMessage`, `globalLimitMessage`) | 2 | Already chosen by the 429's code in the client: `limitMessage` stays English for the Retry toast (D46); `limitNote` says it on the page: `t("imports.dailyLimit", { cap: DAILY_IMPORT_CAP })` or `t("imports.globalLimit")` |
| The worker's failure reasons, stored on the import's `error` (`messages.notARecipe`, `tooLong`, `couldntTurn`; M11's "Instagram wouldn't let Pinch read this post" will be the fourth) | 3 | The same list: the worker stores the English as now; the queue card shows `t()` of its key |

- A message the client doesn't know (an import failed before its wording changed, as `TOO_LONG`
  did from 3 to 5 minutes in #113) is shown as it came (`lib/serverMessage.tsx`, used by
  `FieldError`, the screenshots' message and the queue card): in English, and only until the
  import's 7-day TTL. No migration and no new field.
- `validation` in `en.ts` is `messages` itself, imported from `shared/`: one English source.
- The messages' numbers are written as the pages show them (Intl, §16.3): "2,000" and "1,440"
  with a comma, in English as in Hebrew (the user's choice, 2026-11-13); the API's 400s say them
  so too.
- The draft is still in the post's language (D16), whatever the interface's, and so are the
  model's "things to look at" reasons (§9). Tag labels (D10) are translated in the client; the
  codes stay. In English they are in sentence case, as every label is ("Italian", "Middle
  eastern", "Gluten free"; the codes `cuisine:italian` stay lower case): a lower-case "italian"
  beside "Newest" read as a typo (the launch audit's `copy-10`). A tag of the user's own (D53) is
  shown as stored, in lower case.
- **Email (M11):** the reset email is in the account's language (§8.3): `email.ts` keeps its two
  short texts beside each other, as the client's are.

### 16.8 Words left in English (D46)

| Word | Why |
|---|---|
| **Pinch**, wherever it's shown: the wordmark, the page titles ("· Pinch"), and inside Hebrew sentences ("Pinch קורא סרטונים של עד 5 דקות") | The brand, as on the logo; a transliteration would be a second name |
| **Every toast**, its words, buttons (Undo, Retry, Review, View, Try again) and Sonner's own labels ("Notifications", "Close toast"), the queue's and the language picker's "Couldn't save" among them. Written in `lib/toasts.tsx` (and the callers' titles, as "Couldn't read that video"), not in the locales; laid out left to right with `lang="en"` | The user's call, 2026-11-13: short, passing notices, kept as they are; the page around them is Hebrew. A recipe's title in one keeps its own direction (`<bdi>`) |
| Add recipe's **Pinch it** button and its box's placeholder, **"Paste Instagram Reel"**, **"…YouTube Short"**, **"…TikTok Video"**, **"…Facebook Reel"**, **"…free text"** (until 2026-12-07 "Paste a link to a recipe Reel or Short…"); the line above the box on what it takes is translated, as it's words, not names | The user's call, 2026-11-14: the box looks and reads the same in both languages, as its row is laid out the same (§16.4). Written in `ImportForm`, its stand-in (`LazyImportForm`) (and All recipes' preview, `ExplorePostPage`, from X4 until its Save to My recipes, 2026-12-22), not in the locales, as the toasts are, with `lang="en"`. "Sending…" while it sends is translated. From 2026-11-12 to 2026-11-14 the button was "Pinch" alone in Hebrew and the placeholder Hebrew |
| **Instagram, Facebook, TikTok, YouTube** (source chips, the card's "on Instagram", Filters' Source) | Their own names, as on their apps and their Hebrew sites |
| **Google** ("להמשיך עם Google") | Its name and "G" mark as Google's sign-in rules ask; what the user will see on Google's page |
| **Links and emails** | Addresses, typed and read in Latin; always `dir="ltr"` |
| **Codes:** tags in the address and the data (`cuisine:italian`), `sort=quickest`, the API's error codes | Addresses and data, the same in both languages, so a shared link works for either; the labels on screen are translated |
| **Units in a recipe** ("2 cups", "1 tbsp") | User content: kept as written; the interface's own units (min, kcal) are translated |
| The **share menus' words** in the (i) on Add recipe (hidden for now, §14) ("Share (the paper plane) → Copy link"), inside a Hebrew line ("בריל: Share (the paper plane) → Copy link"); written in `LazyPasteHelp`, not in the locales, in a `dir="ltr"` `lang="en"` span, so each reads left to right with its → | The user's call, 2026-11-13: the words to look for on the app, as many people's apps show them; the line's start ("On a reel:") is translated |
| **Gemini** | Not shown today; if it is, a product's name |

### 16.9 Hebrew copy

The English rules stay (sentence case, the ui-craft voice); Hebrew has its own, for every PR
that adds a string:

- **No gendered imperatives.** Actions (buttons, menu items, links) in the infinitive, as many
  Israeli apps do: "להוסיף מתכון", "לשמור", "לבטל". A sentence to the user is in the plural
  ("הדביקו קישור") or says it without "you" ("אפשר להדביק קישור"). Never a slash (הוסף/י).
  A status is a noun, not a gendered present ("בהכנה…" for Cooking…).
- **No case:** Hebrew has no capitals, so sentence case doesn't apply; Latin names keep theirs.
- **Punctuation:** the real geresh and gershayim (דק׳, ק״ג), not `'` and `"`; "…" as in English.
- **A one-letter prefix joined to Latin or a number** ("ב‑Pinch", "מ‑Instagram", "מ‑5") takes the
  non-breaking hyphen (U+2011, written `\u2011` in `he.ts` so it can be seen): an ASCII hyphen and
  the maqaf (U+05BE) both let a line break after them, and "ו-" ended a line at 360 px (I7); a
  test fails on a maqaf in `he.ts`.
- **A number and its unit** ("20 דק׳", "≈ 450 קק״ל", "12 גרם חלבון", and English's "20 min",
  "450 kcal", "12 g", "10 MB", "15 min or less") are joined by a no-break space (U+00A0, written
  `\u00A0` in `en.ts`, `he.ts` and shared's `messages.ts`), so a line never ends between them;
  a test fails on a plain space between a number and a unit it knows.
- **Numbers and times** through `Intl` with `he` (§16.3): Western digits, as Hebrew uses.
- **Plurals** through i18next: `_one`, `_two` where Hebrew has a dual ("שעתיים"), `_other`; each
  form a whole phrase ("מתכון אחד", "2 מתכונים").
- **Who writes them:** Claude drafts every Hebrew string with its English one; the user, a
  native speaker, reads every string in the PR, as every line is read.

### 16.10 Bundle and budgets

- **Measured** (2026-11-12, a throwaway Vite 8.3.8 build in the scratchpad: a React page, then
  the same page with i18next 27.1.1 and react-i18next 18.0.1 set up and one `t()`; Vite's own gzip
  figures, as docs/metrics/m09.md, never `gzip -9`): **+18.1 kB** gzip (i18next 15.0,
  react-i18next 3.1). The English strings move from the components into `en.ts`; keys add a
  little, and the strings of lazy chunks (the editor, cook) join the entry: about +2–3 kB more.
  Hebrew is a lazy chunk (about 6–8 kB gzip, Hebrew being two bytes a letter), fetched only in
  Hebrew.
- **Expected after M10** (m09's figures + about 20 kB): app routes about 177 (`/recipes`) to 184
  (cook), `/` about 196, the editor about 201, Log in about 200.
- **Budgets** (the metrics skill's row, raised by the user for M10): 185 → **195** kB on the app's
  routes, 190 → **205** kB on routes that add their own chunk. The user accepted about 10 kB;
  the measured library is 18, which the second row needs: the editor would be at about 201. I2,
  which adds the libraries, measured the app's own: **+18.0 kB** on every route (app routes
  157.1 → 175.1, `/` 175.8 → 193.9, the editor 181.3 → 199.4, cook 164.1 → 182.1, Log in
  180.1 → 198.3; the Hebrew chunk 0.3 kB with only the header's strings), and the observer
  checks LCP in Hebrew too (the lazy chunk and the reload of a new device).
- **Raised again** (the user, 2026-11-13, after I6): 195 → **200** kB on the app's routes, 205 →
  **210** kB on routes that add their own chunk. The English strings were in the entry (§16.3), so
  each slice's strings cost every route: I6 (My recipes, Filters, the tags, a recipe's page) added
  +2.2 kB everywhere, the editor 201.5 → 203.7 of 205, with I7's editor and cook strings still to
  come. Kept over per-chunk English (`addResourceBundle`) or lazy pages, which change §16.3 or
  the LCP.
- **Raised for two routes** (the user, 2026-12-22, M11): Log in and Sign up 210 → **212** kB, the
  editor 210 → **216** kB. M11's observer found them at 216.7 and 234.0; F3 loaded the dialogs,
  a draft's review and the editor's textarea and combobox only when used (/ 226.8 → 209.6), which
  left Log in at 211.9 and the editor at 215.4: TanStack Form (16.3) and the shared entry
  (188.3). Kept over lazy Translate (a late line on a recipe's page) or a hand-made Log in form.
- **The English strings out of the entry** (the user, 2026-11-13, after M10; §16.3). Vite's gzip
  figures, the entry plus the route's chunks, against master at 71ff2bd: the entry 181.9 → **178.4**
  (−3.5 kB, not the 6.5 estimated from the source: minified beside the rest, the strings compressed
  better than alone); app routes 181.9 → 178.4, `/` 200.8 → 197.3, the editor 208.6 → **205.1**,
  cook 189.7 → 186.2, Log in · Sign up 207.4 · 207.3 → 203.9 · 203.8. The budgets keep counting
  the entry and the route's chunks; the page's strings are now a chunk beside them, as Hebrew's
  always was: `en` 3.6 kB, `he` 4.9 kB. A first load with its strings, the editor: English 208.6
  → 208.7 (a chunk of its own repeats a little), Hebrew 213.5 → 210.0. LCP (Lighthouse mobile,
  median of 3) improved, with `index.html`'s preload (§16.2): cook 2.45 → 2.38 s in English, 2.49
  → 2.45 in Hebrew; a recipe 2.40 → 2.31 · 2.47 → 2.31; `/recipes` 2.40 → 2.39 · 2.51 → 2.39.
  Without the preload English lost 25–100 ms (cook 2.48), so the preload stays.

### 16.11 Tests

- **Unit tests stay in English,** the default: the test setup starts i18next with `en`, so no
  existing test changes its words.
- **One Hebrew render test per main screen** (Add recipe, My recipes, a recipe, cook mode, the
  editor, Log in): a `renderInHebrew` helper sets `<html lang="he" dir="rtl">` and loads `he`;
  each checks a heading and a few strings, and the icon that should mirror.
- **Keys:** `tsc` checks that `he` has every key of `en` (§16.3); a test checks that each Hebrew
  string has the same `{{variables}}` as its English one.
- **The physical-class test** (§16.4).
- **Server:** `PATCH /api/auth/me` (saved, the cookie, 400 for another field or value, 401
  signed out, 415 without JSON); `me` with and without `language`; sign-up's and Google's new
  account keep the page's language.
- **e2e** (`e2e/hebrew.spec.ts`): axe in Hebrew on Log in, Add recipe with its queue, a draft's
  review page, My recipes, a recipe, cook mode and the editor with the Unit's list open. One flow
  signs up in English, switches to עברית in the avatar's menu, sees the reload in RTL, reloads
  again (still Hebrew: the account), logs out on the same context (Log in in Hebrew: the device's
  `pinch_lang`), picks English on Log in, logs back in (the account's Hebrew wins, §16.1) and
  switches to English in the menu. No config change: the language is a cookie on the context.

### 16.12 The unit's combobox (D47)

In the editor (writing, editing, reviewing a draft), an ingredient's Unit is a combobox: a text
field with a list under it of the common units in the interface's language. Typing filters it
(from the unit's start, ignoring case); a tap or a click in the box, or ↓ ↑, shows the whole list,
on the unit the box holds if it's one of them, so a filled row (editing, reviewing) still offers
the others. A tap or Enter picks one; anything else typed is kept as it is, and the unit can stay
empty ("3 eggs"). The lists live in `en.ts` and `he.ts` beside the other strings. The keyboard and
screen readers get the ARIA combobox pattern: `role="combobox"`, `aria-expanded`,
`aria-controls`, the arrow keys move through the list (`aria-activedescendant`), Escape closes it;
Tab leaves with what's typed. Each language's list is its own length (`Translation` takes any
list of strings), in one form each, short or singular ("cup", "כוס"): the plural is the user's to
type.

Hand-written (`components/ui/Combobox.tsx`, used by `TextField`): Radix has no combobox, and its
Popover would add its positioning code to the editor's tight budget (§16.10). The list sits under
the box, over the rows below it and the phone's Save bar, five options tall and scrolling. **Near
the bottom of the screen:** as the list opens, a box in the screen's lower half scrolls to its
middle (the form has room under its last field for it), so the list is whole above the Save bar;
the list never flips above the box.

The stored unit stays free text as written (§6): a Hebrew recipe's "כף" reads "כף" in English too,
as its ingredients' names do (D43, §16.8). Gemini's prompt is unchanged.
