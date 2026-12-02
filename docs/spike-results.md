# M11 cloud spike results (S0)

Run on 2026-12-02 with the worker on Fly (`fra`, one `shared-cpu-1x` machine, 512 MB) from the
production `Dockerfile`, the database on Atlas M0 (Frankfurt, a `pinch-spike` database), and the
API on the laptop against it. yt-dlp 2026.10.26, Gemini as in development, no cookies. The same
12 links as M0 (below). The design changes are in `docs/system-design.md` (§15.1, §15.3, §15.6).

## The clean run (the final image)

| # | Platform | Outcome | Title | Ingredients | Steps | Attempts | Took s |
|---|---|---|---|---|---|---|---|
| 1 | YouTube | recipe | סיר אורז עם גזר, חומוס ופרגיות | 13 | 11 | 1 | 18 |
| 2 | YouTube | recipe | מוצרלה מטוגנת פריכה | 5 | 4 | 1 | 12 |
| 3 | YouTube | recipe | סופריט-אורז פרגיות | 10 | 9 | 1 | 33 |
| 4 | YouTube | recipe | אורז אפונה וחזה עוף בסיר אחד | 11 | 6 | 2 | 52 |
| 5 | YouTube | recipe | עוגת החלומות | 19 | 10 | 1 | 37 |
| 6 | YouTube | recipe | מילפיי תפוחים מקורמלים | 5 | 9 | 1 | 51 |
| 7 | Instagram | not a recipe (as in M0) | — | | | 1 | 76 |
| 8 | Instagram | recipe | כרוב ממולא מפורק בתנור | 13 | 4 | 2 | 110 |
| 9 | Instagram | recipe | פרגיות וניוקי בסיר אחד | 13 | 6 | 2 | 139 |
| 10 | Facebook | recipe | עוף בריבת בצל | 9 | 9 | 1 | 128 |
| 11 | Facebook | recipe | אצבעות דג מן הצומח על סלט פומלה תאילנדי | 11 | 4 | 1 | 155 |
| 12 | Facebook | recipe | לחם חמאת שקדים | 6 | 5 | 1 | 168 |

All 12 were sent at once, so "Took" includes the wait in the queue (two at a time).

## Findings

- **The platforms answer a cloud IP, with short blocks.** By hand (`fly ssh console`), yt-dlp
  read a Short, a `watch` link, an Instagram post and a Facebook reel. In the clean run three
  first attempts were refused and their retry, about a minute later, worked:
  - YouTube, once: "Sign in to confirm you're not a bot".
  - Instagram, twice: "redirected to the login page. You have exceeded the rate-limit for
    accessing posts anonymously", after about 30 Instagram requests from that IP that day.
- **The user's choice: (a), nothing changes** (§15.6). The retries handle a short block; the
  fallback (b), B1, is built only if Fly's logs show real failures once Pinch is live.
- **yt-dlp's single-file build (`yt-dlp_linux`) doesn't fit.** It unpacks itself on every run
  (3 s of a shared CPU: a YouTube read took 15 s, 4 s on the laptop, so two at once passed the
  30 s timeout), and it runs as a launcher and a child: a timeout killed the launcher, the child
  kept the output open, and the attempt ran 615 s instead of its 150 s deadline. Its Python
  build, run by Debian's `python3`, is one process: 1 s to start, 8 s for a YouTube read, and a
  2 s timeout ends it in 2 s.
- **No JavaScript runtime for yt-dlp.** With Deno (its default for YouTube's player), Deno was
  killed for memory on 512 MB with two jobs at once, and it solved nothing ("n challenge
  solving failed"). Without one, yt-dlp warns and still reads a YouTube link's length and
  caption, all the worker asks of YouTube (Gemini fetches the video itself, §4.1).
- **Memory:** 512 MB is enough. Idle, about 330 MB of 472 MB was free; the least during the
  clean run, two jobs at once with downloads, was 269 MB.
- **Fly stops a machine with SIGINT;** the API and the worker wait for SIGTERM, so the worker
  died mid-job. `fly.toml` sets `kill_signal = "SIGTERM"` (D2, §15.3).
- **A card is needed:** without one, Fly's trial stops a machine after 5 minutes.
- **The image:** 259 MB.

# M0 spike results

Run on 2026-10-31 with `spike/` (yt-dlp 2026.10.26, `gemini-3.5-flash`), no cookies.
The design changes these findings caused are in `docs/system-design.md` (§1, §3, §4.1, §4.3,
§4.5, §9, §11, D15, D16).

## What we ran

12 real links chosen by the user: 6 YouTube Shorts, 3 Instagram posts, 3 Facebook reels.
That is fewer than the plan in §4.5 (10 / 5 / 3 / 3), and **no stories**. Stories stay
unsupported from a link (§1), so the screenshot fallback is still their only way in.

The links were run three times:

1. **Video only:** Instagram failed, because it doesn't report a length.
2. **Video only, length measured after the download:** 12/12 gave a recipe.
3. **Video plus the post's caption:** 10/12 gave a recipe; one was correctly "not a recipe"
   and one failed with a Gemini network error.

## Final run (video + caption)

| # | Platform | Video s | Caption chars | Outcome | Title | Ingredients | Steps | Took s |
|---|---|---|---|---|---|---|---|---|
| 1 | YouTube | 144 | 1164 | recipe | One-Pot Chicken Thighs with Rice, Chickpeas, and Carrots | 13 | 11 | 13 |
| 2 | YouTube | 26 | 0 | recipe | Deep-Fried Mozzarella Block | 5 | 5 | 12 |
| 3 | YouTube | 179 | 1021 | recipe | One-Pot Chicken Thigh, Potato, and Rice Sofrito | 10 | 10 | 17 |
| 4 | YouTube | 146 | 899 | failed: `fetch failed` | — | | | 1649 |
| 5 | YouTube | 69 | 2104 | recipe | Chocolate Lotus Crunch Dream Cake | 19 | 12 | 17 |
| 6 | YouTube | 85 | 1899 | recipe | מילפיי תפוחים מקורמלים | 4 | 8 | 16 |
| 7 | Instagram | 13 | 270 | not a recipe | עוגת שוקולד דיאטתית במיקרו | 0 | 0 | 23 |
| 8 | Instagram | 35 | 762 | recipe | Deconstructed Stuffed Cabbage Bake | 13 | 6 | 34 |
| 9 | Instagram | 36 | 1025 | recipe | פרגיות וניוקי בסיר אחד | 13 | 6 | 33 |
| 10 | Facebook | 170 | 1065 | recipe | Chicken in Caramelized Onion Jam | 8 | 11 | 63 |
| 11 | Facebook | 28 | 311 | recipe | Thai Pomelo Salad with Plant-Based Fish Fingers | 11 | 5 | 26 |
| 12 | Facebook | 71 | 410 | recipe | לחם חמאת שקדים | 5 | 5 | 27 |

## Findings

1. **`yt-dlp` read all three platforms without cookies** (public posts): it read the info for
   all 12 links and downloaded all 6 Instagram and Facebook videos. We never needed
   `YTDLP_BROWSER`.
2. **Instagram doesn't report a video length** (`duration` is `NA`). The length can only be
   checked after the download, with `ffprobe`. The videos were small: 13–36 s and 3–11 MB.
   So "Video s" in the table comes from `ffprobe` for Instagram and from `yt-dlp` for the rest.
3. **The caption often holds the real recipe.** Gemini only sees what it's sent, and in the
   first runs it never saw the caption. On the 10 links that were recipes in both runs,
   ingredients without a quantity went from **42 of 106** (video only) to **13 of 101**
   (video + caption).
   - The cake (#5) went from 17 missing to 0, and the almond bread (#12) from 9 to 1; their
     quantities are written in the caption, not said in the video.
   - #11 stayed at 10/11 missing: its caption is an advert with no recipe.
   - Not all of the drop is the caption. #2 has no caption and still improved (5 → 1), and #6
     returned different ingredients (1/6 → 0/4). That is run-to-run variance (finding 9), so
     part of the drop is noise; most of it is #5 and #12, where the caption is the source.
   - yt-dlp reads the caption for YouTube too, so every platform gets it the same way.
4. **The caption also helps spot non-recipes.** #7 is a product promo ("comment below to get
   the recipe"). From the video alone Gemini made up a three-ingredient recipe; with the
   caption it said "not a recipe".
5. **A Gemini call can hang.** #4 waited 27 minutes and then failed with `fetch failed`. It
   had worked in both earlier runs. A job must never outlive its 3-minute lease (§4.3), so
   each attempt gets a deadline under the lease and every external call a timeout inside it.
   After that, the normal retry handles it.
6. **Language is unstable.** The same Hebrew reel came back with an English title in one run
   and a Hebrew title in the next. **Decision (D16): the draft is written in the language of
   the post.** The M5 prompt will say so; the spike's prompt didn't, which is why the language
   changed between runs. Tags stay English codes.
7. **Small output quirks for the Zod schema (M5):**
   - `unit` is often `""` instead of missing, so empty strings are turned into "not set".
   - `meal` sometimes has two values (lunch and dinner). That is fine: tags are an array.
8. **Time:** YouTube 12–17 s, Instagram 23–34 s, Facebook 26–63 s (when Gemini doesn't hang).
   Most of it is Gemini, plus the upload for Instagram and Facebook. This is inside the
   typical < 60 s target except for the longest Facebook reel.
9. **Run-to-run variance** is noticeable: titles, step counts and tags change between runs of
   the same link. That is what the draft review (D1) is for.
10. **Nutrition** came back for every recipe. When a caption states it (#12: 80 kcal per
    slice), Gemini used it.

## Not tested

Stories, private posts, carousels with several videos, videos over 3 minutes, and a
non-recipe video that has no caption. The worker's error paths cover them (length check,
`--playlist-items 1`, "not a recipe"); we will see them for real in M6.
