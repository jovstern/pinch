import request from "supertest";
import { expect, test, vi } from "vitest";
import { pino } from "pino";
import { healthServer, heartbeat, STUCK_MS } from "./health.ts";

const now = 10 * STUCK_MS;

test("/health is 200 while every loop has come round lately", async () => {
  const server = healthServer(
    () => [now - 1000, now - STUCK_MS + 1000],
    () => now,
  );
  const response = await request(server).get("/health");
  expect(response.status).toBe(200);
});

test("/health is 503 once a loop hasn't come round in 5 minutes", async () => {
  const server = healthServer(
    () => [now - 1000, now - STUCK_MS],
    () => now,
  );
  const response = await request(server).get("/health");
  expect(response.status).toBe(503);
});

test("any other address is a 404", async () => {
  const server = healthServer(
    () => [now],
    () => now,
  );
  const response = await request(server).get("/");
  expect(response.status).toBe(404);
});

// The heartbeat (design §15.5).
const silent = pino({ level: "silent" });

test("a beat pings the heartbeat's address while the worker is healthy", async () => {
  const ping = vi.fn(() => Promise.resolve());
  await heartbeat("https://hc-ping.com/abc", () => true, silent, ping)();
  expect(ping).toHaveBeenCalledWith("https://hc-ping.com/abc");
});

test("a stuck worker doesn't ping, so the heartbeat goes quiet", async () => {
  const ping = vi.fn(() => Promise.resolve());
  await heartbeat("https://hc-ping.com/abc", () => false, silent, ping)();
  expect(ping).not.toHaveBeenCalled();
});

test("a ping that fails is logged, and the worker carries on", async () => {
  const lines: string[] = [];
  const logger = pino({ level: "warn" }, { write: (line: string) => lines.push(line) });
  const ping = () => Promise.reject(new Error("offline"));
  await heartbeat("https://hc-ping.com/abc", () => true, logger, ping)();
  expect(lines.join("")).toContain("heartbeat ping failed");
});
