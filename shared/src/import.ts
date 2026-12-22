import { z } from "zod";
import { messages } from "./messages.ts";
import { RecipeDraftSchema, ThumbnailSchema } from "./recipe.ts";

export const PlatformSchema = z.enum(["instagram", "facebook", "youtube", "tiktok", "text"]);
export type Platform = z.infer<typeof PlatformSchema>;

// How far a processing import has got, to show progress (design §4.2).
export const ImportStepSchema = z.enum(["fetching", "analyzing"]);
export type ImportStep = z.infer<typeof ImportStepSchema>;

// Imports (links or texts) a user may send (or retry) a day: each costs Gemini calls (design §1).
// The API answers 429 with this message past it, and the client shows it.
// Temporarily 100 (the user's call, 2026-12-22); it was 20 and goes back to it.
export const DAILY_IMPORT_CAP = 100;
export const dailyLimitMessage = `You've pinched ${String(DAILY_IMPORT_CAP)} recipes today. Try again tomorrow.`;
// Past the global cap (design D30): everyone's imports, together, for the day.
export const globalLimitMessage = "Pinch has read all it can for today. Try again tomorrow.";

// Screenshots of a post, sent when neither its link nor its text will do (design §1): a few
// pictures of the recipe, sent as a form (POST /api/imports/screenshots), not JSON.
export const MAX_SCREENSHOTS = 4;

// The most other pictures a draft offers to choose from (design D58): a video's frames, or the
// photos after the first.
export const MAX_PICTURES = 5;
export const MAX_SCREENSHOT_BYTES = 10_000_000;
export const SCREENSHOT_TYPES = ["image/png", "image/jpeg", "image/webp"];

// The body of POST /api/imports (design §4.1, §8): a link to a post on one of the platforms, by
// its host ("www." and "m." are the same site; TikTok's app shares vm. and vt. short links), or
// the post's text, pasted when its link can't be read (§1). The type says which, so each field has its own message. Screenshots have their
// own route: they're sent as a form.
export const ImportInputSchema = z.discriminatedUnion(
  "type",
  [
    z.object({
      type: z.literal("link"),
      url: z
        .string(messages.link)
        .trim()
        // An empty box is one word, so a link: but it may have been for either.
        .min(1, messages.linkOrText)
        .max(2000, messages.linkTooLong)
        .pipe(
          z.url({
            protocol: /^https?$/,
            hostname:
              /^((www\.|m\.)?(instagram\.com|facebook\.com|youtube\.com|tiktok\.com)|youtu\.be|fb\.watch|v[mt]\.tiktok\.com)$/,
            error: messages.link,
          }),
        )
        .superRefine((url, context) => {
          const message = tiktokRefusal(url);
          if (message) context.addIssue({ code: "custom", message });
        }),
    }),
    z.object({
      type: z.literal("text"),
      text: z.string(messages.text).trim().min(20, messages.text).max(10_000, messages.textTooLong),
    }),
  ],
  { error: messages.linkOrTextType },
);

// On TikTok's site, only what yt-dlp reads (D59): a video, /@author/video/ID, or a short link
// at /t/. A photo post (a slideshow) has its own message; a profile, a live or anything else is
// refused as another site's link is. The short-link hosts (vm., vt.) are all short links.
function tiktokRefusal(url: string) {
  const path = /^https?:\/\/(?:www\.|m\.)?tiktok\.com(\/[^?#]*)/i.exec(url)?.[1];
  if (path === undefined) return undefined;
  if (/^\/@[^/]+\/photo\//.test(path)) return messages.tiktokPhoto;
  return /^\/(@[^/]+\/video\/\d+|t\/\w+)\/?$/.test(path) ? undefined : messages.link;
}

// An import as the API sends it (design §4.2, §6). The worker's own fields (the lease, when to
// try next, when it expires) stay on the server.
export const ImportSchema = z.object({
  id: z.string(),
  status: z.enum(["pending", "processing", "ready", "failed"]),
  step: ImportStepSchema.optional(),
  // As it was sent, and a link's platform. http(s) only, as a recipe's source: the client
  // renders it as a link.
  input: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("link"),
      url: z.url({ protocol: /^https?$/ }),
      platform: PlatformSchema,
    }),
    z.object({ type: z.literal("text"), text: z.string() }),
    // How many; the images themselves stay on the server.
    z.object({ type: z.literal("images"), count: z.int() }),
  ]),
  attempts: z.int(),
  // No worker has taken it, long after it was due: none is running (design §4.3). The client
  // then stops saying it's being worked on.
  stalled: z.boolean(),
  // Why it failed, in words the user can read.
  error: z.string().optional(),
  // On a failed one: true when no retry can fix it (not a recipe, too long: design D23), so
  // Retry isn't offered.
  noRetry: z.boolean().optional(),
  // The recipe the worker made, for the user to review (design D1).
  draft: RecipeDraftSchema.optional(),
  // Set when the draft is a translation (POST /api/imports/:id/translate, design D56): the
  // language of the draft as it was made, which translating back to restores.
  translatedFrom: z.string().optional(),
  // The draft's picture, served by GET /api/imports/:id/thumbnail (design §5).
  thumbnail: ThumbnailSchema.optional(),
  // Other pictures to choose from instead (design D58), each served by
  // GET /api/imports/:id/pictures/:n; approve takes the one chosen.
  pictures: z.array(ThumbnailSchema).optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

// An import sent past the day's cap (design D57): kept, failed with this message, so Retry
// pinches it once the day has turned. Not something that went wrong: the client says it quietly.
export function isHeld(job: Pick<Import, "status" | "error">) {
  return job.status === "failed" && job.error === messages.heldForTomorrow;
}

// POST /api/imports/:id/translate (design D56): a language's code. Into one of the app's
// languages (LanguageSchema), or back to the original's, which may be any (Show original).
export const TranslateInputSchema = z.strictObject({ to: z.string().regex(/^[a-z]{2}$/) });

// GET /api/imports: my imports, newest first. Done ones are deleted, so the list stays short.
export const ImportListSchema = z.object({ items: z.array(ImportSchema) });

// A 429 past the global cap (design D30), by its code: the client then says globalLimitMessage
// rather than the user's own daily one.
export const GlobalLimitSchema = z.object({ error: z.object({ code: z.literal("global_limit") }) });

// POST /api/imports's 409 (design §4.6, D28): this user has pinched this link before. The error
// as any other's, and what they already have: a recipe, or an import still in the queue. A ready
// one has its draft's title and how many things it asks to look at, as the queue's toast says.
// The client shows it as a toast.
export const DuplicateLinkSchema = z.object({
  error: z.object({ code: z.literal("link_pinched_before"), message: z.string() }),
  existing: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("recipe"), id: z.string(), title: z.string() }),
    z.object({
      kind: z.literal("import"),
      id: z.string(),
      status: z.enum(["pending", "processing", "ready"]),
      title: z.string().optional(),
      lookAt: z.int().optional(),
    }),
  ]),
});

export type ImportInput = z.infer<typeof ImportInputSchema>;
export type Import = z.infer<typeof ImportSchema>;
export type ImportList = z.infer<typeof ImportListSchema>;
export type DuplicateLink = z.infer<typeof DuplicateLinkSchema>;
