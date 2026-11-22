import "server-only";
import { and, desc, eq, gt } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { adminSessions, adminUsers } from "../db/schema";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "./password";
import { revokeAllSessions } from "./session";

/** Changes the admin's password and signs out every other device. */
export async function changePassword(
  db: DbOrTx,
  input: { userId: string; current: string; next: string; keepSessionId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.next.length < MIN_PASSWORD_LENGTH) return { ok: false, error: `Nova lozinka mora imati najmanje ${MIN_PASSWORD_LENGTH} znakova.` };
  if (input.next.length > 500) return { ok: false, error: "Nova lozinka je preduga." };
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
