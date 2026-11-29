import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { adminSessions, adminUsers } from "../db/schema";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "./password";
import { revokeAllSessions } from "./session";
import { BREACHED_PASSWORD, breachedCount } from "./breached";
import { base32Decode, verifyTotp } from "./totp";

/** Changes the admin's password and signs out every other device. */
export async function changePassword(
  db: DbOrTx,
  input: { userId: string; current: string; next: string; keepSessionId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.next.length < MIN_PASSWORD_LENGTH) return { ok: false, error: `Nova lozinka mora imati najmanje ${MIN_PASSWORD_LENGTH} znakova.` };
  if (input.next.length > 500) return { ok: false, error: "Nova lozinka je preduga." };
  const seen = await breachedCount(input.next);
  if (seen) return { ok: false, error: BREACHED_PASSWORD(seen) };
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, input.userId)).limit(1);
  if (!user || !(await verifyPassword(user.passwordHash, input.current))) return { ok: false, error: "Trenutna lozinka nije tačna." };
  await db.update(adminUsers).set({ passwordHash: await hashPassword(input.next) }).where(eq(adminUsers.id, user.id));
  await revokeAllSessions(db, user.id, input.keepSessionId);
  return { ok: true };
}

/** Active sessions, most recently used first. */
export async function listSessions(db: DbOrTx, userId: string, now = new Date()) {
  return db
    .select({ id: adminSessions.id, createdAt: adminSessions.createdAt, lastSeenAt: adminSessions.lastSeenAt, ip: adminSessions.ip, userAgent: adminSessions.userAgent })
    .from(adminSessions)
    .where(and(eq(adminSessions.userId, userId), gt(adminSessions.expiresAt, now)))
    .orderBy(desc(adminSessions.lastSeenAt));
}

const WRONG_CODE = "Kod nije tačan. Provjerite da je vrijeme na telefonu tačno i upišite novi kod.";

/**
 * Turns two-step login on. Needs the password (a borrowed session alone cannot lock the
 * owner out) and a code from the app (proof the phone really has the key). Other devices
 * are signed out, so a session opened with only the password does not live on.
 */
export async function enableTwoFactor(
  db: DbOrTx,
  input: { userId: string; password: string; secret: string; code: string; keepSessionId: string },
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, input.userId)).limit(1);
  if (!user || !(await verifyPassword(user.passwordHash, input.password.slice(0, 500)))) return { ok: false, error: "Lozinka nije tačna." };
  // Replacing a working key would let a session plus a leaked password take the account over
  // without the owner's phone; changing phones goes through switching it off with the old code.
  if (user.totpSecret) return { ok: false, error: "Dvostruka provjera je već uključena. Da biste promijenili telefon, prvo je isključite kodom sa starog telefona." };
  let valid = false;
  try {
    valid = /^[A-Z2-7]{32}$/.test(input.secret) && base32Decode(input.secret).length === 20;
  } catch {}
  if (!valid) return { ok: false, error: "Ključ nije ispravan. Počnite ponovo." };
  const check = verifyTotp(input.secret, input.code, now.getTime());
  if (!check.ok) return { ok: false, error: WRONG_CODE };
  await db.update(adminUsers).set({ totpSecret: input.secret, totpLastStep: check.step }).where(eq(adminUsers.id, user.id));
  await revokeAllSessions(db, user.id, input.keepSessionId);
  return { ok: true };
}

/** Turns two-step login off; needs both the password and a current code. Other devices are signed out. */
export async function disableTwoFactor(
  db: DbOrTx,
  input: { userId: string; password: string; code: string; keepSessionId: string },
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.id, input.userId)).limit(1);
  if (!user || !(await verifyPassword(user.passwordHash, input.password.slice(0, 500)))) return { ok: false, error: "Lozinka nije tačna." };
  if (!user.totpSecret) return { ok: true };
  const check = verifyTotp(user.totpSecret, input.code, now.getTime(), user.totpLastStep ?? -1);
  if (!check.ok) return { ok: false, error: WRONG_CODE };
  await db.update(adminUsers).set({ totpSecret: null, totpLastStep: check.step }).where(eq(adminUsers.id, user.id));
  await revokeAllSessions(db, user.id, input.keepSessionId);
  return { ok: true };
}
