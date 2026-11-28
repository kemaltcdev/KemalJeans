import "server-only";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { adminUsers } from "../db/schema";
import { hashPassword, verifyPassword } from "./password";
import { markSuccess, registerAttempt } from "./rate-limit";
import { createSession } from "./session";
import { verifyTotp } from "./totp";

export const INVALID_LOGIN = "Pogrešan e-mail ili lozinka.";
export const LOCKED_LOGIN = "Previše pokušaja. Pokušajte ponovo za 15 minuta.";
export const CODE_NEEDED = "Upišite šestocifreni kod iz aplikacije za provjeru na telefonu.";
export const INVALID_CODE = "Kod nije tačan ili je već iskorišten. Upišite novi kod iz aplikacije.";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Verified against when the e-mail is unknown, so both paths take the same time.
let dummyHash: Promise<string> | null = null;

export async function attemptLogin(
  db: DbOrTx,
  input: { email: string; password: string; ip: string; userAgent: string; /** Authenticator code, when two-step login is on. */ code?: string },
  now = new Date(),
): Promise<
  | { ok: true; token: string; expiresAt: Date; user: { id: string; email: string } }
  | { ok: false; error: string; needCode?: true; /** The password was right but the code was not: whoever tried knows the password. */ wrongCode?: { id: string; email: string } }
> {
  const email = normalizeEmail(input.email).slice(0, 200);
  const attempt = await registerAttempt(db, { ip: input.ip, email }, now);
  if (!attempt.allowed) return { ok: false, error: LOCKED_LOGIN };

  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
  const valid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : (await verifyPassword(await (dummyHash ??= hashPassword("nepostojeci-korisnik")), input.password), false);

  if (!user || !valid) return { ok: false, error: INVALID_LOGIN };

  // Two-step login: the password was right, now the authenticator code decides. A missing code
  // is not a failed guess (the form simply asks for it); a wrong one is, so codes are throttled
  // exactly like passwords, and an accepted code's step is stored so it never works twice.
  if (user.totpSecret) {
    if (!input.code?.trim()) {
      await markSuccess(db, attempt.id, now);
      return { ok: false, error: CODE_NEEDED, needCode: true };
    }
    const wrongCode = { id: user.id, email: user.email };
    const check = verifyTotp(user.totpSecret, input.code, now.getTime(), user.totpLastStep ?? -1);
    if (!check.ok) return { ok: false, error: INVALID_CODE, needCode: true, wrongCode };
    // Claim the step atomically: two logins racing with one code cannot both pass.
    const claimed = await db
      .update(adminUsers)
      .set({ totpLastStep: check.step })
      .where(and(eq(adminUsers.id, user.id), or(isNull(adminUsers.totpLastStep), lt(adminUsers.totpLastStep, check.step))))
      .returning({ id: adminUsers.id });
    if (claimed.length === 0) return { ok: false, error: INVALID_CODE, needCode: true, wrongCode };
  }
  await markSuccess(db, attempt.id, now);

  await db.update(adminUsers).set({ lastLoginAt: now }).where(eq(adminUsers.id, user.id));
  const { token, expiresAt } = await createSession(db, user.id, { ip: input.ip, userAgent: input.userAgent }, now);
  return { ok: true, token, expiresAt, user: { id: user.id, email: user.email } };
}
