import { ObjectId } from "mongodb";
import { z } from "zod";

// The environment is parsed once at startup, so a bad value stops the app before it serves
// anything (node-api.md).
const ConfigSchema = z.object({
  // "production" makes the session cookie Secure (design §8.3); development and tests run on
  // http://localhost, where a browser wouldn't send it back.
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // How many proxies stand in front of the API, so req.ip (the rate limits' IP) is the browser's,
  // read from X-Forwarded-For; 0, none, trusts no header (design §8.3). A count, never "true":
  // trusting every hop would let anyone pick their IP.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  PORT: z.coerce.number().int().positive().default(3000),
  // The worker's health check's inner port (design §15.3), set in fly.toml. Unset (development,
  // e2e), there's none: two workers on one laptop would want the same port.
  WORKER_HEALTH_PORT: z.coerce.number().int().positive().optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  MONGODB_URI: z.string().default("mongodb://localhost:27017"),
  DB_NAME: z.string().default("pinch"),
  // Everyone's imports a day, together (design D30): each costs Gemini calls, and open sign-up
  // lets anyone make many accounts, each with DAILY_IMPORT_CAP a day. This bounds the bill.
  GLOBAL_DAILY_IMPORTS: z.coerce.number().int().min(1).default(500),
  // The user every request acted as before accounts (design §8.3): only db:adopt-dev-data reads
  // it now, to give that user's data to an account. Not a secret, so it has a default.
  DEV_USER_ID: z
    .string()
    .refine((id) => ObjectId.isValid(id), "must be a 24-character hex ObjectId")
    .default("000000000000000000000001"),
  // The worker's: Gemini turns links into drafts (design §9); e2e uses the fake, which needs no
  // key and costs nothing. The key is a secret, so it has no default: it's in .env.
  EXTRACTOR: z.enum(["gemini", "fake"]).default("gemini"),
  GEMINI_API_KEY: z.string().optional(),
  // The YouTube Data API's, for a YouTube video's length, caption and picture when YouTube
  // refuses yt-dlp (D60). A secret, so no default; without it such a video fails as refused.
  YOUTUBE_API_KEY: z.string().min(1).optional(),
  // The worker's heartbeat (design §15.5): Healthchecks.io's address, pinged every minute while
  // the worker is healthy; it emails when the pings stop. Unset (development, e2e): no pings.
  HEARTBEAT_URL: z.httpUrl().optional(),
  // Google sign-in (design §8.3): off unless both are set, in .env, by the user. Secrets, so no
  // defaults.
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  // The address the browser opens the app at: Google sends the user back to
  // <PUBLIC_URL>/api/auth/google/callback. In development that's Vite's, which proxies /api.
  PUBLIC_URL: z.url().default("http://localhost:5173"),
  // The password reset's email (design §8.3, D33): Resend's key, a secret, so no default; without
  // it nothing is sent. The sender is an address at the domain Resend has verified.
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().default("Pinch <hello@pinch.co.il>"),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  return ConfigSchema.parse(env);
}
