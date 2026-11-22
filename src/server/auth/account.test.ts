import { beforeEach, expect, test } from "vitest";
import { adminUsers } from "../db/schema";
import { resetDb, testDb } from "../test/db";
import { changePassword, listSessions } from "./account";
import { attemptLogin } from "./login";
import { hashPassword } from "./password";
import { createSession, validateSessionToken } from "./session";

const db = testDb();
const meta = { ip: "10.0.0.2", userAgent: "test" };
let userId = "";

beforeEach(async () => {
  await resetDb(db);
  const [u] = await db.insert(adminUsers).values({ email: "a@kemal.test", name: "A", passwordHash: await hashPassword("stara-lozinka-12") }).returning();
  userId = u.id;
});

test("the current password must be right", async () => {
  const s = await createSession(db, userId, meta);
  const keep = (await validateSessionToken(db, s.token))!.sessionId;
  expect(await changePassword(db, { userId, current: "pogresna-lozinka", next: "nova-lozinka-123", keepSessionId: keep })).toEqual({ ok: false, error: "Trenutna lozinka nije tačna." });
});

test("a short new password is refused", async () => {
  const s = await createSession(db, userId, meta);
  const keep = (await validateSessionToken(db, s.token))!.sessionId;
  expect(await changePassword(db, { userId, current: "stara-lozinka-12", next: "kratka", keepSessionId: keep })).toEqual({ ok: false, error: "Nova lozinka mora imati najmanje 12 znakova." });
});

test("changing the password signs out every other device and the new one works", async () => {
  const mine = await createSession(db, userId, meta);
  const other = await createSession(db, userId, meta);
  const keep = (await validateSessionToken(db, mine.token))!.sessionId;
  expect(await changePassword(db, { userId, current: "stara-lozinka-12", next: "nova-lozinka-123", keepSessionId: keep })).toEqual({ ok: true });
  expect(await validateSessionToken(db, mine.token)).not.toBeNull();
  expect(await validateSessionToken(db, other.token)).toBeNull();
  expect((await listSessions(db, userId)).map((s) => s.id)).toEqual([keep]);
  expect((await attemptLogin(db, { email: "a@kemal.test", password: "nova-lozinka-123", ...meta })).ok).toBe(true);
  expect((await attemptLogin(db, { email: "a@kemal.test", password: "stara-lozinka-12", ...meta })).ok).toBe(false);
});
