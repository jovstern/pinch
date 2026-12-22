# pinch

**Pinch** — pinch a recipe from a reel, cook it later. The user pastes an Instagram, Facebook or
YouTube link; a worker turns it into a draft recipe with Gemini; the user reviews and saves it.

A **learning project** (system design) and a POC: it should look finished and be friendly to
use, and the code must be simple enough for the user to read every line.

- **The design:** `docs/system-design.md` — requirements, architecture, data model, API,
  decisions (D1–D14) and the build plan (§12). It is the spec: code follows it, and a change to
  the design is made there in the same PR.
- **Progress:** `docs/progress.md` — milestones split into small PR slices, ticked as they merge.

## Stack

npm workspaces: `client/` (React + Vite + TypeScript + Tailwind, TanStack Query), `server/`
(Express + TypeScript, two entry points: the API and the import worker), `shared/` (Zod schemas
and types used by both). MongoDB through the native driver + Zod. Gemini for extraction,
`yt-dlp` and `ffmpeg` for Instagram/Facebook. Node 24.

## Commands

- `npm run dev` — the client (Vite) on http://localhost:5173; it proxies `/api` to the API.
- `npm run dev:api` — the API on http://localhost:3000 (restarts on change, readable logs).
- `npm run dev:worker` — the import worker (restarts on change, readable logs); it takes jobs
  from the `imports` collection, so it needs no port. It calls Gemini (`GEMINI_API_KEY` in
  `.env`); `EXTRACTOR=fake` runs it with the fake extractor instead.
- `npm run check` — every gate: Prettier, then per workspace ESLint, Vitest and the types
  (shared: lint + `tsc`; client: `tsc -b` + `vite build`; server: `tsc`).
- `npm run format` — Prettier writes.
- `npm run e2e` — Playwright: starts its own API (port 3110, a `pinch-test-<uuid>` database)
  and the client's production build (port 4173), runs `e2e/`, records a video of each test.
  Its worker uses the fake extractor.

- `npm run db:indexes` — creates the indexes (`server/src/db/indexes.ts`) in the app's
  database; run it once, and again when an index is added.
- `npm run db:seed <email>` — adds the sample recipes (`server/src/db/seed.ts`) for that
  account (sign up first) in the app's database; safe to run again.
- `npm run db:adopt-dev-data <email>` — once, after signing up: the pre-accounts dev user's
  recipes, imports and counts become that account's; safe to run again.
- `npm run links:forget <url>` — removes a post's shared answer (the `links` cache, design
  §4.6) at every version from the app's database, so the next pinch reads it again.

## How work happens

- **`/next-pr`** builds the next small PR (≤ ~300 lines): Claude writes it, an Opus reviewer
  checks it, the user reads every line and merges. One PR open at a time. **The user merges
  every PR; Claude waits for "merged".**
- **Simplicity and consistency above all.** The most obvious code that works; one pattern per
  problem across the repo; comments explain *why* and point to the design doc.
- No planning ceremony: the design doc is the plan. No Superpowers flow, no worktrees.
- Every agent runs on Opus (`opus`), except design work: the `designer` agent and
  `/design-studio` run on Fable.
- End of each milestone: `designer` (review mode: `docs/ux/m<NN>.md`), `ui-reviewer` (if UI
  changed), `observer`, `npm run e2e` and a demo GIF (`pr-demo`) in that milestone's last PR.
- **UX:** `docs/ux/plan.md` holds the personas and the proposals (`U1`, `U2`, ...) with their
  status. `/design-studio` (started only by the user) runs a full design pass; the `designer`
  agent reviews each milestone and builds only proposals the user approved, through `/next-pr`.

## This machine

- MongoDB at `mongodb://localhost:27017` (Homebrew service, standalone — no transactions;
  see D9). `yt-dlp` and `ffmpeg` installed.
- Secrets live only in `.env*` (git-ignored). Never read, print or commit them; ask the user to
  set them (for example `GEMINI_API_KEY`).
- Tests use their own database (`pinch-test-<random>`) and drop it.
- `gh` is logged in as `jovstern`.

## Hard rules

- Follow `.claude/skills/stack-conventions/` (`react-vite.md`, `node-api.md`, `mongodb.md`,
  `styling.md`), `ui-craft` and `quality-gates`.
- Never push to `master` or merge a PR. Never bypass a hook or check; never skip or delete a
  failing test.
- Ask before changing lint, TypeScript or test configuration.
