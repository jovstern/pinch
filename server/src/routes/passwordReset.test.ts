import { MeSchema } from "@pinch/shared";
import { ObjectId } from "mongodb";
import { pino } from "pino";
import request from "supertest";
import { beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { createIndexes } from "../db/indexes.ts";
import { FORGOT_PER_IP, loginAttemptsCollection } from "../db/loginAttempts.ts";
import { passwordResetsCollection } from "../db/passwordResets.ts";
import { hashToken, sessionsCollection } from "../db/sessions.ts";
import { usersCollection } from "../db/users.ts";
import type { Email } from "../email.ts";
import { createTestDb } from "../testDb.ts";
import { createTestUser } from "../testUser.ts";

// Password reset (design §8.3, D33). The fake keeps what was sent, so a test reads the link from
// the email as the user would.
const db = createTestDb();
await createIndexes(db);
const sent: Email[] = [];
const app = createApp({
  logger: pino({ level: "silent" }),
  db,
  secureCookies: false,
  // Pinned mid-minute, so a run can't split its tries over two counts; in the future, so the TTL
  // index can't delete a count during a test.
  now: () => new Date("2099-01-01T10:05:30Z"),
  sendEmail: (email) => {
    sent.push(email);
    return Promise.resolve();
  },
  publicUrl: "https://pinch.example",
});

beforeEach(async () => {
  sent.length = 0;
  await loginAttemptsCollection(db).deleteMany({});
});

// An account made by Google sign-in: createTestUser's has no password.
async function account(language?: "he") {
  const { userId, cookie } = await createTestUser(db);
  if (language) await usersCollection(db).updateOne({ _id: userId }, { $set: { language } });
  return { userId, cookie, email: `${userId.toHexString()}@example.com` };
}

// Asks for a link and waits for its email, sent after the 202; the token from its link.
async function forgot(address: string) {
  const before = sent.length;
  const response = await request(app).post("/api/auth/forgot").send({ email: address });
  expect(response.status).toBe(202);
  await vi.waitFor(() => {
    expect(sent.length).toBe(before + 1);
  });
  const email = sent.at(-1);
  const token = /\/reset#([\w-]+)/.exec(email?.text ?? "")?.[1] ?? "";
  return { email, token };
}

test("forgot emails the account a link to /reset with the token in the hash, in English", async () => {
  const { email: address } = await account();

  const { email, token } = await forgot(address.toUpperCase());

  // To the account's address, as stored: lowercase.
  expect(email?.to).toBe(address);
  expect(email?.subject).toBe("Set a new password for Pinch");
  expect(email?.text).toContain(`https://pinch.example/reset#${token}`);
  expect(email?.text).toContain("It works once, for an hour.");
  // Only the token's hash is kept, an hour out.
  const reset = await passwordResetsCollection(db).findOne({ tokenHash: hashToken(token) });
  expect(reset?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
});

test("the email is in the account's language, the Hebrew right to left", async () => {
  const { email: address } = await account("he");

  const { email } = await forgot(address);

  expect(email?.subject).toBe("הגדרת סיסמה חדשה ל-Pinch");
  expect(email?.html).toContain('dir="rtl"');
});

test("forgot answers an email without an account the same 202, and sends nothing to it", async () => {
  const { email: address } = await account();

  const unknown = await request(app).post("/api/auth/forgot").send({ email: "nobody@example.com" });
  expect(unknown.status).toBe(202);
  expect(unknown.text).toBe("");
  await forgot(address);
  expect(sent.map((each) => each.to)).toEqual([address]);
});

test("asking again replaces the link: only the newest works", async () => {
  const { email: address } = await account();
  const first = await forgot(address);
  await loginAttemptsCollection(db).deleteMany({});
  const second = await forgot(address);

  const old = await request(app)
    .post("/api/auth/reset")
    .send({ token: first.token, password: "a new password" });
  expect(old.status).toBe(400);
  const response = await request(app)
    .post("/api/auth/reset")
    .send({ token: second.token, password: "a new password" });
  expect(response.status).toBe(200);
});

test("reset sets the password, ends every session, signs in and works once", async () => {
  const { userId, cookie, email: address } = await account();
  const { token } = await forgot(address);

  const response = await request(app)
    .post("/api/auth/reset")
    .send({ token, password: "a new password" });
  expect(response.status).toBe(200);
  expect(MeSchema.parse(response.body).id).toBe(userId.toHexString());
  // The old session is gone; the new one is the only one.
  const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
  expect(me.body).toBeNull();
  expect(await sessionsCollection(db).countDocuments({ userId })).toBe(1);
  // A Google account now signs in with a password too.
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: address, password: "a new password" });
  expect(login.status).toBe(200);

  const again = await request(app)
    .post("/api/auth/reset")
    .send({ token, password: "another password" });
  expect(again.status).toBe(400);
  expect(again.body).toMatchObject({ error: { code: "reset_expired" } });
});

test("an expired link answers 400 reset_expired, before the TTL index deletes it", async () => {
  const { userId } = await account();
  await passwordResetsCollection(db).insertOne({
    _id: userId,
    tokenHash: hashToken("expired"),
    createdAt: new Date(Date.now() - 2 * 60 * 60_000),
    expiresAt: new Date(Date.now() - 60 * 60_000),
  });

  const response = await request(app)
    .post("/api/auth/reset")
    .send({ token: "expired", password: "a new password" });
  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({ error: { code: "reset_expired" } });
});

test("reset with a short password answers 400 naming it, and keeps the link", async () => {
  const { email: address } = await account();
  const { token } = await forgot(address);

  const response = await request(app).post("/api/auth/reset").send({ token, password: "short" });
  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({
    error: { fields: { password: "Use at least 8 characters." } },
  });
  expect(await passwordResetsCollection(db).countDocuments({ tokenHash: hashToken(token) })).toBe(
    1,
  );
});

test("forgot answers 429 past one a minute per email, and past the tries from one address", async () => {
  const { email: address } = await account();
  await forgot(address);

  const again = await request(app).post("/api/auth/forgot").send({ email: address });
  expect(again.status).toBe(429);

  await loginAttemptsCollection(db).deleteMany({});
  for (let i = 0; i < FORGOT_PER_IP; i += 1) {
    await request(app)
      .post("/api/auth/forgot")
      .send({ email: `someone${String(i)}@example.com` });
  }
  const past = await request(app).post("/api/auth/forgot").send({ email: "another@example.com" });
  expect(past.status).toBe(429);
});

test("reset of a deleted account's link answers 400", async () => {
  const userId = new ObjectId();
  await passwordResetsCollection(db).insertOne({
    _id: userId,
    tokenHash: hashToken("orphan"),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
  });

  const response = await request(app)
    .post("/api/auth/reset")
    .send({ token: "orphan", password: "a new password" });
  expect(response.status).toBe(400);
});
