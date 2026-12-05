import { once } from "node:events";
import { join } from "node:path";
import { pino } from "pino";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { connectToMongo } from "./db/client.ts";
import { sendEmailFromConfig } from "./email.ts";
import { EXTRACTION } from "./extraction.ts";
import { googleFromConfig } from "./google.ts";
import { translateFromConfig } from "./translate.ts";

const config = loadConfig(process.env);
const logger = pino({ level: config.LOG_LEVEL });
const client = await connectToMongo(config.MONGODB_URI);
const app = createApp({
  logger,
  db: client.db(config.DB_NAME),
  secureCookies: config.NODE_ENV === "production",
  trustProxy: config.TRUST_PROXY,
  globalDailyImports: config.GLOBAL_DAILY_IMPORTS,
  // The worker's version, from the same EXTRACTOR (both read .env).
  extractionVersion: EXTRACTION[config.EXTRACTOR].version,
  google: googleFromConfig(config),
  // In production the API serves the client's build too, one origin (design §15.1).
  clientDir:
    config.NODE_ENV === "production" ? join(import.meta.dirname, "../../client/dist") : undefined,
  // In production, one address: PUBLIC_URL's (design §15.1).
  canonicalHost: config.NODE_ENV === "production" ? new URL(config.PUBLIC_URL).host : undefined,
  // The password reset's email: Resend, with its key (design §8.3).
  sendEmail: sendEmailFromConfig(config, logger),
  publicUrl: config.PUBLIC_URL,
  // A draft into another language (design D56): Gemini, or the fake with EXTRACTOR=fake.
  translate: translateFromConfig(config),
});

const server = app.listen(config.PORT, (error) => {
  if (error) throw error;
  logger.info({ port: config.PORT }, "API listening");
});

// The module waits here for the life of the process. On SIGTERM, shut down gracefully: stop
// taking new requests, let the ones in flight finish, then close the database connection.
await once(process, "SIGTERM");
logger.info("SIGTERM: shutting down");
await new Promise((resolve) => server.close(resolve));
await client.close();
