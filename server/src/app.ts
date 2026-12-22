import type { Health, Providers } from "@pinch/shared";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import express from "express";
import helmet from "helmet";
import type { Db } from "mongodb";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";
import { errorHandler, HttpError, notFound } from "./errors.ts";
import type { SendEmail } from "./email.ts";
import { EXTRACTION } from "./extraction.ts";
import type { Google } from "./google.ts";
import type { Translate } from "./translate.ts";
import { authRouter } from "./routes/auth.ts";
import { exploreRouter } from "./routes/explore.ts";
import { googleRouter } from "./routes/google.ts";
import { importsRouter } from "./routes/imports.ts";
import { recipesRouter } from "./routes/recipes.ts";
import { requireUser } from "./requireUser.ts";

// secureCookies: the session cookie is Secure unless the caller says it runs on http (development
// and tests); a caller who forgets gets the safe one. trustProxy: how many proxies stand in front
// of the API, so req.ip is the browser's address (TRUST_PROXY in config). now: the clock of the
// rate limit (design §8.3) and the daily caps (D22, D30). globalDailyImports: everyone's imports a
// day (GLOBAL_DAILY_IMPORTS in config, D30). extractionVersion: the worker's, so a link in the
// shared cache is known to be free (EXTRACTION, design §4.6). google: Google sign-in, when configured
// (googleFromConfig; tests pass a fake exchange). clientDir: the client's build, which the API
// serves in production (design §15.1); without it (development and tests) Vite serves the client.
// canonicalHost: the one host the app answers on (PUBLIC_URL's, in production); any other is
// sent there. sendEmail: the password reset's (sendEmailFromConfig; tests pass a fake that keeps
// what was sent), none when it can't be sent; publicUrl: where its link goes (PUBLIC_URL).
// translate: a draft into another language (translateFromConfig, D56), none without Gemini's key.
type AppDeps = {
  logger: Logger;
  db: Db;
  secureCookies?: boolean;
  trustProxy?: number;
  now?: () => Date;
  globalDailyImports?: number;
  extractionVersion?: string;
  google?: Google;
  clientDir?: string;
  canonicalHost?: string;
  sendEmail?: SendEmail;
  publicUrl?: string;
  translate?: Translate;
};

// Builds the app without listening, so tests can call it with Supertest (node-api.md).
export function createApp({
  logger,
  db,
  secureCookies = true,
  trustProxy = 0,
  now = () => new Date(),
  globalDailyImports = 500,
  extractionVersion = EXTRACTION.gemini.version,
  google,
  clientDir,
  canonicalHost,
  sendEmail,
  publicUrl = "http://localhost:5173",
  translate,
}: AppDeps) {
  const app = express();
  app.set("trust proxy", trustProxy);
  // helmet's defaults (design §15.4), with two changes for the client's page. img-src: the
  // avatar's Google picture, and blob: for the photos chosen on Add recipe before they're sent.
  // script-src: index.html's inline script, by its hash, when the API serves the page.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          imgSrc: ["'self'", "data:", "blob:", "https://*.googleusercontent.com"],
          scriptSrc: ["'self'", ...(clientDir ? [inlineScriptHash(clientDir)] : [])],
        },
      },
    }),
  );
  // One log line per request, with a request id, method, URL, status and duration. The URL
  // with its query: a search's words are kept, they're not secret. Not the headers (pino-http's
  // default): cookies and tokens would be written down once auth comes (§8.3), and they made
  // each line about 1.7 kB. The serializers get pino's own request and response (pino-http
  // wraps them), so url is express's originalUrl; pino doesn't type them, hence the shapes here.
  // A 5xx's line is an error, as the handler's own line about it.
  app.use(
    pinoHttp({
      logger,
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          // Not Google sign-in's query: its callback's code and state are secrets (§8.3).
          url: req.url.startsWith("/api/auth/google/") ? req.url.split("?")[0] : req.url,
        }),
        res: (res: { statusCode: number | null }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? "error" : "info"),
    }),
  );
  // One address (design §15.1): www and the *.fly.dev name go to the domain, with the path, as a
  // session cookie and Google's sign-in belong to one host. 308 keeps the method. Not the health
  // routes: Fly's checks don't ask by the domain.
  if (canonicalHost) {
    app.use((req, res, next) => {
      if (
        req.get("host") === canonicalHost ||
        req.path === "/api/health" ||
        req.path === "/api/ready"
      ) {
        next();
        return;
      }
      res.redirect(308, `https://${canonicalHost}${req.originalUrl}`);
    });
  }
  // JSON bodies only, up to express's default 100 kB: far more than any recipe needs.
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" } satisfies Health);
  });

  app.get("/api/ready", async (req, res) => {
    // The one route that catches: it turns a driver error into a known 503 (design §8.2).
    try {
      await db.command({ ping: 1 });
    } catch (error) {
      req.log.warn({ err: error }, "database ping failed");
      // 503, not 500: the API itself is fine, it just can't serve until Mongo is back.
      throw new HttpError(503, "db_unreachable", "The database can't be reached.");
    }
    res.json({ status: "ok" } satisfies Health);
  });

  // Which ways to sign in the Log in page offers (§8.3). Without Google's settings, its routes
  // aren't mounted: 404.
  app.get("/api/auth/providers", (_req, res) => {
    res.json({ google: google !== undefined } satisfies Providers);
  });
  if (google) app.use("/api/auth/google", googleRouter(db, { google, secureCookies, now }));
  app.use("/api/auth", authRouter(db, { secureCookies, now, sendEmail, publicUrl }));
  // Health and auth above are open; a user's recipes and imports need a session (§8.3).
  app.use("/api/recipes", requireUser(db, secureCookies), recipesRouter(db, { translate }));
  app.use("/api/explore", requireUser(db, secureCookies), exploreRouter(db));
  app.use(
    "/api/imports",
    requireUser(db, secureCookies),
    importsRouter(db, { globalCap: globalDailyImports, extractionVersion, now, translate }),
  );

  // An unknown /api/… is the JSON 404, never the client's page.
  app.use("/api", notFound);
  if (clientDir) serveClient(app, clientDir);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// The client's build, after the API's routes (design §15.1). Vite hashes the names in /assets, so
// a file there never changes: cached for a year. A name that isn't there (a chunk of the version
// before a deploy) is a 404, not the page, so the client's vite:preloadError loads the page again
// (main.tsx). The other files (favicon.svg, robots.txt, the fonts) are served as they are. Any
// other GET is index.html, for the router's pages, no-cache, so a deploy reaches the next load.
// The hash of index.html's inline script (the language, theme and preloads), read once at start
// from the very file the API serves, so it can't drift from it: no build step keeps it in step.
function inlineScriptHash(clientDir: string) {
  const html = readFileSync(join(clientDir, "index.html"), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (script === undefined) throw new Error("index.html has no inline script to hash");
  return `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
}

function serveClient(app: express.Express, clientDir: string) {
  const assets = join(clientDir, "assets");
  // The build keeps each JS and CSS file compressed beside itself (name.br, vite.config.ts):
  // listed once at start, as the files never change while the API runs.
  const compressed = new Set(
    readdirSync(assets)
      .filter((name) => name.endsWith(".br"))
      .map((name) => name.slice(0, -".br".length)),
  );
  app.use(
    "/assets",
    // A browser that takes brotli is sent that file. Vary: a cache keeps the two apart.
    (req, res, next) => {
      res.vary("Accept-Encoding");
      if (compressed.has(req.path.slice(1)) && req.acceptsEncodings("br") === "br") {
        req.url = `${req.path}.br`;
      }
      next();
    },
    express.static(assets, {
      immutable: true,
      maxAge: "1y",
      index: false,
      // Only once a file is sent (not on the 404 below): a .br is the original's type, encoded.
      // Fly's proxy passes an answer already compressed as it is.
      setHeaders: (res, path) => {
        if (path.endsWith(".br")) {
          res.type(extname(path.slice(0, -".br".length))).set("Content-Encoding", "br");
        }
      },
    }),
    notFound,
  );
  app.use(express.static(clientDir, { index: false }));
  app.get("/{*page}", (_req, res) => {
    res.set("Cache-Control", "no-cache").sendFile(join(clientDir, "index.html"));
  });
}
