import { brotliCompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { MongoClient } from "mongodb";
import { pino } from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "./app.ts";
import { errorHandler } from "./errors.ts";
import { createTestDb } from "./testDb.ts";

const logger = pino({ level: "silent" });

const db = createTestDb();
const app = createApp({ logger, db });

test("GET /api/health answers 200 with status ok", async () => {
  const response = await request(app).get("/api/health");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /api/ready answers 200 when the database is reachable", async () => {
  const response = await request(app).get("/api/ready");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /api/ready answers 503 when the database can't be reached", async () => {
  // Nothing listens on port 1, and a short timeout keeps the test fast.
  const unreachable = new MongoClient("mongodb://localhost:1", { serverSelectionTimeoutMS: 200 });
  const appWithoutDb = createApp({
    logger,
    db: unreachable.db("pinch-test-unreachable"),
  });

  const response = await request(appWithoutDb).get("/api/ready");
  await unreachable.close();
  expect(response.status).toBe(503);
  expect(response.body).toEqual({
    error: { code: "db_unreachable", message: "The database can't be reached." },
  });
});

test("an unknown route answers 404 in the API error shape", async () => {
  const response = await request(app).get("/api/nope");
  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "not_found", message: "There is nothing here." },
  });
});

test("an unexpected error answers 500 without its details", async () => {
  // createApp has no route that throws, so this mounts errorHandler behind one.
  const appThatThrows = express();
  appThatThrows.use(pinoHttp({ logger }));
  appThatThrows.get("/boom", () => {
    throw new Error("database password is hunter2");
  });
  appThatThrows.use(errorHandler);

  const response = await request(appThatThrows).get("/boom");
  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    error: { code: "internal", message: "Something went wrong." },
  });
});

test("a request's log line has its method, path and status, not its headers", async () => {
  const lines: string[] = [];
  const recorded = pino({ level: "info" }, { write: (line: string) => lines.push(line) });
  const appWithLog = createApp({ logger: recorded, db });

  await request(appWithLog).get("/api/health").set("Cookie", "session=secret");

  const line = JSON.parse(lines.find((text) => text.includes("request completed")) ?? "{}") as {
    req?: unknown;
    res?: unknown;
  };
  expect(line.req).toMatchObject({ method: "GET", url: "/api/health" });
  expect(line.res).toEqual({ statusCode: 200 });
  expect(line).toHaveProperty("responseTime");
  expect(lines.join("")).not.toContain("secret");
});

// The client's build, served in production (design §15.1): a folder shaped like client/dist.
const clientDir = mkdtempSync(join(tmpdir(), "pinch-client-"));
mkdirSync(join(clientDir, "assets"));
writeFileSync(
  join(clientDir, "index.html"),
  "<!doctype html><script>document.documentElement.lang = 'en';</script><title>Pinch</title>",
);
writeFileSync(join(clientDir, "assets", "index-abc123.js"), "console.log('pinch')");
// Its brotli copy, as the build keeps one (vite.config.ts).
const brotli = brotliCompressSync("console.log('pinch')");
writeFileSync(join(clientDir, "assets", "index-abc123.js.br"), brotli);
writeFileSync(join(clientDir, "robots.txt"), "User-agent: *");
const appWithClient = createApp({ logger, db, clientDir });

test("with the client's build, a page's address answers index.html, not cached", async () => {
  for (const path of ["/", "/recipes/abc", "/privacy"]) {
    const response = await request(appWithClient).get(path);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/html/);
    expect(response.headers["cache-control"]).toBe("no-cache");
    expect(response.text).toContain("<title>Pinch</title>");
  }
});

test("with the client's build, its hashed assets are cached for a year", async () => {
  const response = await request(appWithClient).get("/assets/index-abc123.js");
  expect(response.status).toBe(200);
  expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
});

test("with the client's build, a browser that takes brotli gets the asset's brotli copy", async () => {
  const response = await request(appWithClient)
    .get("/assets/index-abc123.js")
    .set("Accept-Encoding", "gzip, br");

  expect(response.headers["content-encoding"]).toBe("br");
  expect(response.headers["content-type"]).toMatch(/javascript/);
  expect(response.headers["content-length"]).toBe(String(brotli.length));
  expect(response.headers.vary).toBe("Accept-Encoding");
});

test("with the client's build, a browser that doesn't take brotli gets the asset as it is", async () => {
  const response = await request(appWithClient)
    .get("/assets/index-abc123.js")
    .set("Accept-Encoding", "gzip");

  expect(response.headers["content-encoding"]).toBeUndefined();
  expect(response.text).toBe("console.log('pinch')");
});

test("with the client's build, a chunk gone since a deploy is a 404, not the page", async () => {
  const response = await request(appWithClient).get("/assets/RecipeMenu-old.js");
  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "not_found", message: "There is nothing here." },
  });
});

test("with the client's build, its other files are served as they are", async () => {
  const response = await request(appWithClient).get("/robots.txt");
  expect(response.status).toBe(200);
  expect(response.text).toBe("User-agent: *");
});

test("with the client's build, an unknown /api route is still the JSON 404", async () => {
  const response = await request(appWithClient).get("/api/nope");
  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "not_found", message: "There is nothing here." },
  });
});

test("without the client's build, a page's address is the JSON 404", async () => {
  const response = await request(app).get("/recipes/abc");
  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "not_found", message: "There is nothing here." },
  });
});

test("with the client's build, the CSP allows index.html's inline script by its hash", async () => {
  const response = await request(appWithClient).get("/");
  const hash = createHash("sha256")
    .update("document.documentElement.lang = 'en';")
    .digest("base64");
  expect(response.headers["content-security-policy"]).toContain(
    `script-src 'self' 'sha256-${hash}'`,
  );
});

test("the CSP allows the avatar's Google picture and the chosen photos' blob: copies", async () => {
  const response = await request(app).get("/api/health");
  expect(response.headers["content-security-policy"]).toContain(
    "img-src 'self' data: blob: https://*.googleusercontent.com",
  );
});

test("with a canonical host, another host is sent there, path, query and method kept", async () => {
  const appOnDomain = createApp({ logger, db, canonicalHost: "pinch.co.il" });

  const page = await request(appOnDomain).get("/recipes?q=soup").set("host", "www.pinch.co.il");
  expect(page.status).toBe(308);
  expect(page.headers.location).toBe("https://pinch.co.il/recipes?q=soup");

  const post = await request(appOnDomain)
    .post("/api/auth/login")
    .set("host", "pinch-recipes.fly.dev");
  expect(post.status).toBe(308);
  expect(post.headers.location).toBe("https://pinch.co.il/api/auth/login");
});

test("with a canonical host, that host and the health routes are answered as they are", async () => {
  const appOnDomain = createApp({ logger, db, canonicalHost: "pinch.co.il" });

  expect((await request(appOnDomain).get("/api/nope").set("host", "pinch.co.il")).status).toBe(404);
  // Fly's checks ask the machine by its own address.
  expect(
    (await request(appOnDomain).get("/api/health").set("host", "172.19.0.2:3000")).status,
  ).toBe(200);
  expect((await request(appOnDomain).get("/api/ready").set("host", "172.19.0.2:3000")).status).toBe(
    200,
  );
});
