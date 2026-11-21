import "server-only";
import { and, eq, gt, lt, or, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { loginAttempts } from "../db/schema";

export const MAX_FAILURES = 5;
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

/** False once 5 failed attempts from this IP, or against this e-mail, fall within the last 15 minutes. */
export async function loginAllowed(db: DbOrTx, who: { ip: string; email: string }, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - LOCK_WINDOW_MS);
  const [row] = await db
    .select({
      byIp: sql<number>`count(*) filter (where ${loginAttempts.ip} = ${who.ip})`.mapWith(Number),
      byEmail: sql<number>`count(*) filter (where ${loginAttempts.email} = ${who.email})`.mapWith(Number),
    })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ok, false), gt(loginAttempts.at, since), or(eq(loginAttempts.ip, who.ip), eq(loginAttempts.email, who.email))));
  return row.byIp < MAX_FAILURES && row.byEmail < MAX_FAILURES;
}

export async function recordAttempt(db: DbOrTx, who: { ip: string; email: string; ok: boolean }, now = new Date()) {
  await db.insert(loginAttempts).values({ ip: who.ip.slice(0, 64), email: who.email.slice(0, 200), ok: who.ok, at: now });
  // Keep the table small: drop attempts older than a day.
  await db.delete(loginAttempts).where(lt(loginAttempts.at, new Date(now.getTime() - 24 * 60 * 60 * 1000)));
}
