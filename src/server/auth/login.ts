import "server-only";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { adminUsers } from "../db/schema";
import { hashPassword, verifyPassword } from "./password";
import { markSuccess, registerAttempt } from "./rate-limit";
import { createSession } from "./session";

export const INVALID_LOGIN = "Pogrešan e-mail ili lozinka.";
export const LOCKED_LOGIN = "Previše pokušaja. Pokušajte ponovo za 15 minuta.";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Verified against when the e-mail is unknown, so both paths take the same time.
let dummyHash: Promise<string> | null = null;

export async function attemptLogin(
  db: DbOrTx,
  input: { email: string; password: string; ip: string; userAgent: string },
  now = new Date(),
): Promise<{ ok: true; token: string; expiresAt: Date } | { ok: false; error: string }> {
  const email = normalizeEmail(input.email).slice(0, 200);
  const attempt = await registerAttempt(db, { ip: input.ip, email }, now);
  if (!attempt.allowed) return { ok: false, error: LOCKED_LOGIN };

  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
  const valid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : (await verifyPassword(await (dummyHash ??= hashPassword("nepostojeci-korisnik")), input.password), false);

  if (!user || !valid) return { ok: false, error: INVALID_LOGIN };
  await markSuccess(db, attempt.id, now);

  await db.update(adminUsers).set({ lastLoginAt: now }).where(eq(adminUsers.id, user.id));
  const { token, expiresAt } = await createSession(db, user.id, { ip: input.ip, userAgent: input.userAgent }, now);
  return { ok: true, token, expiresAt };
}
