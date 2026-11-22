import "server-only";
import { and, eq, gt, lt, or, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { loginAttempts } from "../db/schema";

export const MAX_FAILURES = 5;
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

/**
 * Records this attempt as a failure *before* the password is checked, then counts. Parallel
 * attempts therefore see each other, so a burst cannot get more than MAX_FAILURES guesses.
 * Call `markSuccess` when the password turns out right.
 */
export async function registerAttempt(db: DbOrTx, who: { ip: string; email: string }, now = new Date()): Promise<{ id: string; allowed: boolean }> {
  const [row] = await db
    .insert(loginAttempts)
    .values({ ip: who.ip.slice(0, 64), email: who.email.slice(0, 200), ok: false, at: now })
    .returning({ id: loginAttempts.id });
  const since = new Date(now.getTime() - LOCK_WINDOW_MS);
  const [c] = await db
    .select({
      byIp: sql<number>`count(*) filter (where ${loginAttempts.ip} = ${who.ip.slice(0, 64)})`.mapWith(Number),
      byEmail: sql<number>`count(*) filter (where ${loginAttempts.email} = ${who.email.slice(0, 200)})`.mapWith(Number),
    })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ok, false), gt(loginAttempts.at, since), or(eq(loginAttempts.ip, who.ip.slice(0, 64)), eq(loginAttempts.email, who.email.slice(0, 200)))));
  // This attempt is already counted, so up to MAX_FAILURES failures (including it) are allowed.
  return { id: row.id, allowed: c.byIp <= MAX_FAILURES && c.byEmail <= MAX_FAILURES };
}

export async function markSuccess(db: DbOrTx, id: string, now = new Date()) {
  await db.update(loginAttempts).set({ ok: true }).where(eq(loginAttempts.id, id));
  await db.delete(loginAttempts).where(lt(loginAttempts.at, new Date(now.getTime() - 24 * 60 * 60 * 1000)));
}
