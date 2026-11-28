import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { adminSessions, adminUsers } from "../db/schema";
import { resetDb, testDb } from "../test/db";
import { disableTwoFactor, enableTwoFactor } from "./account";
import { attemptLogin, CODE_NEEDED, INVALID_CODE, INVALID_LOGIN, LOCKED_LOGIN } from "./login";
import { hashPassword } from "./password";
import { createSession } from "./session";
import { generateTotpSecret, totpCode } from "./totp";

const db = testDb();
const EMAIL = "vlasnik@kemal.test";
const PASSWORD = "tacna-lozinka-123";
const t0 = new Date("2026-11-25T10:00:00Z");
const plus = (ms: number) => new Date(t0.getTime() + ms);
let userId = "";
let secret = "";

const login = (password: string, code?: string, at = t0) => attemptLogin(db, { email: EMAIL, password, code, ip: "10.0.0.1", userAgent: "test" }, at);
const sessions = () => db.$count(adminSessions);

beforeEach(async () => {
  await resetDb(db);
  secret = generateTotpSecret();
  const [u] = await db.insert(adminUsers).values({ email: EMAIL, name: "Vlasnik", passwordHash: await hashPassword(PASSWORD) }).returning();
  userId = u.id;
});

describe("login with two-step verification on", () => {
  beforeEach(async () => {
    await db.update(adminUsers).set({ totpSecret: secret }).where(eq(adminUsers.id, userId));
  });

  test("the right password alone asks for the code and opens no session", async () => {
    expect(await login(PASSWORD)).toEqual({ ok: false, error: CODE_NEEDED, needCode: true });
    expect(await sessions()).toBe(0);
  });

  test("password and current code sign in; the same code cannot sign in twice", async () => {
    const code = totpCode(secret, t0.getTime());
    expect((await login(PASSWORD, code)).ok).toBe(true);
    expect(await login(PASSWORD, code, plus(5_000))).toEqual({ ok: false, error: INVALID_CODE, needCode: true, wrongCode: { id: userId, email: EMAIL } });
    expect(await sessions()).toBe(1);
  });

  test("a wrong password never reveals that a code is needed", async () => {
    expect(await login("pogresna-lozinka", "123456")).toEqual({ ok: false, error: INVALID_LOGIN });
  });

  test("a wrong code after the right password names the account, so the owner can be warned", async () => {
    expect(await login(PASSWORD, "000000")).toEqual({ ok: false, error: INVALID_CODE, needCode: true, wrongCode: { id: userId, email: EMAIL } });
  });

  test("guessing codes locks the login like guessing passwords", async () => {
    for (let i = 0; i < 5; i++) expect((await login(PASSWORD, "000000", plus(i * 1000))).ok).toBe(false);
    const right = totpCode(secret, plus(6000).getTime());
    expect(await login(PASSWORD, right, plus(6000))).toEqual({ ok: false, error: LOCKED_LOGIN });
  });
});

test("without two-step verification a code field is simply ignored", async () => {
  expect((await login(PASSWORD, "123456")).ok).toBe(true);
});

describe("switching two-step verification on and off", () => {
  test("turning it on needs the password and a working code, and signs out other devices", async () => {
    const keep = await createSession(db, userId, { ip: "1", userAgent: "ovaj" }, t0);
    await createSession(db, userId, { ip: "2", userAgent: "drugi" }, t0);
    const [mine] = await db.select().from(adminSessions).where(eq(adminSessions.userAgent, "ovaj"));
    const code = totpCode(secret, t0.getTime());

    expect(await enableTwoFactor(db, { userId, password: "pogresna", secret, code, keepSessionId: mine.id }, t0)).toEqual({ ok: false, error: "Lozinka nije tačna." });
    expect(await enableTwoFactor(db, { userId, password: PASSWORD, secret, code: "000000", keepSessionId: mine.id }, t0)).toEqual({
      ok: false,
      error: "Kod nije tačan. Provjerite da je vrijeme na telefonu tačno i upišite novi kod.",
    });
    expect(await enableTwoFactor(db, { userId, password: PASSWORD, secret: "nije-base32!", code, keepSessionId: mine.id }, t0)).toEqual({ ok: false, error: "Ključ nije ispravan. Počnite ponovo." });
    expect(await enableTwoFactor(db, { userId, password: PASSWORD, secret, code, keepSessionId: mine.id }, t0)).toEqual({ ok: true });

    const [u] = await db.select().from(adminUsers);
    expect(u.totpSecret).toBe(secret);
    expect(await sessions()).toBe(1);
    expect(keep.token).toBeTruthy();
  });

  test("when it is already on, a new key cannot replace the old one", async () => {
    await db.update(adminUsers).set({ totpSecret: secret }).where(eq(adminUsers.id, userId));
    const other = generateTotpSecret();
    const code = totpCode(other, t0.getTime());
    const s = await createSession(db, userId, { ip: "1", userAgent: "ovaj" }, t0);
    const [mine] = await db.select().from(adminSessions);
    expect(await enableTwoFactor(db, { userId, password: PASSWORD, secret: other, code, keepSessionId: mine.id }, t0)).toEqual({
      ok: false,
      error: "Dvostruka provjera je već uključena. Da biste promijenili telefon, prvo je isključite kodom sa starog telefona.",
    });
    const [u] = await db.select().from(adminUsers);
    expect(u.totpSecret).toBe(secret);
    expect(s.token).toBeTruthy();
  });

  test("turning it off signs out other devices", async () => {
    await db.update(adminUsers).set({ totpSecret: secret }).where(eq(adminUsers.id, userId));
    await createSession(db, userId, { ip: "1", userAgent: "ovaj" }, t0);
    await createSession(db, userId, { ip: "2", userAgent: "drugi" }, t0);
    const [mine] = await db.select().from(adminSessions).where(eq(adminSessions.userAgent, "ovaj"));
    const code = totpCode(secret, t0.getTime());
    expect(await disableTwoFactor(db, { userId, password: PASSWORD, code, keepSessionId: mine.id }, t0)).toEqual({ ok: true });
    const left = await db.select().from(adminSessions);
    expect(left.map((x) => x.id)).toEqual([mine.id]);
  });

  test("turning it off needs the password and a current code", async () => {
    await db.update(adminUsers).set({ totpSecret: secret }).where(eq(adminUsers.id, userId));
    const code = totpCode(secret, t0.getTime());
    const keepSessionId = "00000000-0000-0000-0000-000000000000";
    expect((await disableTwoFactor(db, { userId, password: PASSWORD, code: "000000", keepSessionId }, t0)).ok).toBe(false);
    expect((await disableTwoFactor(db, { userId, password: "pogresna", code, keepSessionId }, t0)).ok).toBe(false);
    expect(await disableTwoFactor(db, { userId, password: PASSWORD, code, keepSessionId }, t0)).toEqual({ ok: true });
    const [u] = await db.select().from(adminUsers);
    expect(u.totpSecret).toBeNull();
  });
});

describe("two-step login is required for admins in production", () => {
  test("on in production unless explicitly switched off; never in development", async () => {
    const { twoFactorRequired } = await import("./current");
    expect(twoFactorRequired({ NODE_ENV: "production" })).toBe(true);
    expect(twoFactorRequired({ NODE_ENV: "production", ADMIN_REQUIRE_2FA: "false" })).toBe(false);
    expect(twoFactorRequired({ NODE_ENV: "production", ADMIN_REQUIRE_2FA: "0" })).toBe(true);
    expect(twoFactorRequired({ NODE_ENV: "development" })).toBe(false);
  });

  test("the session knows whether the account has two-step login", async () => {
    const { validateSessionToken } = await import("./session");
    const s = await createSession(db, userId, { ip: "1", userAgent: "x" }, t0);
    expect((await validateSessionToken(db, s.token, t0))?.user.twoFactor).toBe(false);
    await db.update(adminUsers).set({ totpSecret: secret }).where(eq(adminUsers.id, userId));
    expect((await validateSessionToken(db, s.token, t0))?.user.twoFactor).toBe(true);
  });
});
