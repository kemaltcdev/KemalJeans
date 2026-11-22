import { createHash } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { adminSessions, adminUsers } from "../db/schema";
import { resetDb, testDb } from "../test/db";
import { adminCookie } from "./cookie";
import { attemptLogin, INVALID_LOGIN, LOCKED_LOGIN } from "./login";
import { hashPassword } from "./password";
import { createSession, revokeAllSessions, validateSessionToken } from "./session";

const db = testDb();
const EMAIL = "vlasnik@kemal.test";
const PASSWORD = "tacna-lozinka-123";
const meta = { ip: "10.0.0.1", userAgent: "test" };
const t0 = new Date("2026-11-21T10:00:00Z");
const plus = (ms: number) => new Date(t0.getTime() + ms);
const MIN = 60_000;
const HOUR = 60 * MIN;

let userId = "";

beforeEach(async () => {
  await resetDb(db);
  const [u] = await db.insert(adminUsers).values({ email: EMAIL, name: "Vlasnik", passwordHash: await hashPassword(PASSWORD) }).returning();
  userId = u.id;
});

const login = (password: string, at = t0, ip = meta.ip, email = EMAIL) => attemptLogin(db, { email, password, ip, userAgent: "test" }, at);

test("correct login returns a token and stores only its hash", async () => {
  const r = await login(PASSWORD);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const [s] = await db.select().from(adminSessions);
  expect(s.tokenHash).toBe(createHash("sha256").update(r.token).digest("hex"));
  expect(s.tokenHash).not.toContain(r.token);
});

test("e-mail is matched case-insensitively", async () => {
  expect((await login(PASSWORD, t0, meta.ip, "  VLASNIK@kemal.test ")).ok).toBe(true);
});

test("wrong password and unknown e-mail give the same message", async () => {
  expect(await login("pogresna-lozinka")).toEqual({ ok: false, error: INVALID_LOGIN });
  expect(await login(PASSWORD, t0, meta.ip, "nepoznat@kemal.test")).toEqual({ ok: false, error: INVALID_LOGIN });
  expect(INVALID_LOGIN).toBe("Pogrešan e-mail ili lozinka.");
});

test("five failures lock the login for 15 minutes, even with the right password", async () => {
  for (let i = 0; i < 5; i++) await login("pogresno-" + i, plus(i * MIN));
  expect(await login(PASSWORD, plus(5 * MIN))).toEqual({ ok: false, error: LOCKED_LOGIN });
  expect(LOCKED_LOGIN).toBe("Previše pokušaja. Pokušajte ponovo za 15 minuta.");
  expect((await login(PASSWORD, plus(20 * MIN))).ok).toBe(true);
});

test("failures from many IPs against one e-mail also lock it", async () => {
  for (let i = 0; i < 5; i++) await login("pogresno", t0, `10.0.1.${i}`);
  expect(await login(PASSWORD, plus(MIN), "10.0.9.9")).toEqual({ ok: false, error: LOCKED_LOGIN });
});

test("a session slides with activity but never outlives 7 days", async () => {
  const { token } = await createSession(db, userId, meta, t0);
  expect(await validateSessionToken(db, token, plus(11 * HOUR))).not.toBeNull();
  // Keep it alive every 11 hours for 7 days.
  let at = 11 * HOUR;
  while (at < 7 * 24 * HOUR - 11 * HOUR) {
    at += 11 * HOUR;
    expect(await validateSessionToken(db, token, plus(at))).not.toBeNull();
  }
  expect(await validateSessionToken(db, token, plus(7 * 24 * HOUR + MIN))).toBeNull();
});

test("an idle session expires after 12 hours", async () => {
  const { token } = await createSession(db, userId, meta, t0);
  expect(await validateSessionToken(db, token, plus(12 * HOUR + MIN))).toBeNull();
});

test("revokeAllSessions keeps only the given session", async () => {
  const a = await createSession(db, userId, meta, t0);
  const b = await createSession(db, userId, meta, t0);
  const keep = (await validateSessionToken(db, a.token, t0))!.sessionId;
  await revokeAllSessions(db, userId, keep);
  expect(await validateSessionToken(db, a.token, t0)).not.toBeNull();
  expect(await validateSessionToken(db, b.token, t0)).toBeNull();
});

test("cookie options depend on environment", () => {
  expect(adminCookie("development")).toEqual({ name: "kj_admin", options: { httpOnly: true, sameSite: "lax", path: "/", secure: false } });
  expect(adminCookie("production")).toEqual({ name: "__Host-kj_admin", options: { httpOnly: true, sameSite: "lax", path: "/", secure: true } });
});

test("a burst of parallel wrong logins cannot get more than 5 guesses", async () => {
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => login("pogresno-" + i, t0)));
  const guessed = results.filter((r) => !r.ok && r.error === INVALID_LOGIN).length;
  expect(guessed).toBeLessThanOrEqual(5);
  expect(await login(PASSWORD, plus(MIN))).toEqual({ ok: false, error: LOCKED_LOGIN });
});
