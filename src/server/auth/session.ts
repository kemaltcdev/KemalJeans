import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { adminSessions, adminUsers } from "../db/schema";

export type AdminUser = { id: string; email: string; name: string; /** Two-step login is switched on for this account. */ twoFactor: boolean };

const HOUR = 60 * 60 * 1000;
export const SESSION_IDLE_MS = 12 * HOUR;
export const SESSION_MAX_MS = 7 * 24 * HOUR;
const RENEW_AFTER_MS = HOUR;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** New session; the raw token goes only into the cookie, the database keeps its SHA-256. */
export async function createSession(db: DbOrTx, userId: string, meta: { ip: string; userAgent: string }, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_IDLE_MS);
  await db.insert(adminSessions).values({
    userId,
    tokenHash: hashToken(token),
    createdAt: now,
    expiresAt,
    lastSeenAt: now,
    ip: meta.ip.slice(0, 64),
    userAgent: meta.userAgent.slice(0, 300),
  });
  return { token, expiresAt };
}

/** The session's user, or null when unknown, idle past 12 h or older than 7 days. Renews on activity. */
export async function validateSessionToken(db: DbOrTx, token: string, now = new Date()): Promise<{ user: AdminUser; sessionId: string; expiresAt: Date } | null> {
  if (!token) return null;
  const [row] = await db
    .select({ s: adminSessions, u: { id: adminUsers.id, email: adminUsers.email, name: adminUsers.name, twoFactor: sql<boolean>`${adminUsers.totpSecret} is not null` } })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminUsers.id, adminSessions.userId))
    .where(eq(adminSessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!row) return null;
  const hardEnd = row.s.createdAt.getTime() + SESSION_MAX_MS;
  if (row.s.expiresAt.getTime() <= now.getTime() || hardEnd <= now.getTime()) {
    await db.delete(adminSessions).where(eq(adminSessions.id, row.s.id));
    return null;
  }
  let expiresAt = row.s.expiresAt;
  if (now.getTime() - row.s.lastSeenAt.getTime() > RENEW_AFTER_MS) {
    expiresAt = new Date(Math.min(now.getTime() + SESSION_IDLE_MS, hardEnd));
    await db.update(adminSessions).set({ lastSeenAt: now, expiresAt }).where(eq(adminSessions.id, row.s.id));
  }
  return { user: row.u, sessionId: row.s.id, expiresAt };
}

export async function revokeSession(db: DbOrTx, sessionId: string) {
  await db.delete(adminSessions).where(eq(adminSessions.id, sessionId));
}

export async function revokeAllSessions(db: DbOrTx, userId: string, exceptSessionId?: string) {
  await db
    .delete(adminSessions)
    .where(exceptSessionId ? and(eq(adminSessions.userId, userId), ne(adminSessions.id, exceptSessionId)) : eq(adminSessions.userId, userId));
}
