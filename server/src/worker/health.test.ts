import request from "supertest";
import { expect, test } from "vitest";
import { healthServer, STUCK_MS } from "./health.ts";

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
