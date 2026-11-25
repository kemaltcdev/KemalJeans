import "server-only";
import { and, isNotNull, isNull, lt } from "drizzle-orm";
import type { DbOrTx } from "./db/client";
import { adminSessions, appErrors, loginAttempts, stockAlerts } from "./db/schema";

/**
 * Data minimisation: personal and technical data is kept only as long as it is useful.
 * Runs daily (src/instrumentation.ts).
 *
 * Not deleted here, on purpose:
 * - orders and their customer data: accounting and tax law require keeping sales records
 *   (the owner's accountant sets the period); anonymising old orders is a later decision;
 * - the admin activity log: append-only, tiny, and the database role the shop runs as
 *   is not allowed to delete from it (scripts/db-roles.mjs).
 */
export const RETENTION = {
  /** "Tell me when it's back" e-mails, after the e-mail went out. */
  notifiedAlertDays: 90,
  /** Requests that were never fulfilled (size never came back). */
  waitingAlertDays: 365,
  errorDays: 90,
  loginAttemptDays: 30,
} as const;

export async function pruneOldData(db: DbOrTx, now = new Date()) {
  const before = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const alerts = await db
    .delete(stockAlerts)
    .where(lt(stockAlerts.notifiedAt, before(RETENTION.notifiedAlertDays)))
    .returning({ id: stockAlerts.id });
  const waiting = await db
    .delete(stockAlerts)
    .where(and(isNull(stockAlerts.notifiedAt), lt(stockAlerts.createdAt, before(RETENTION.waitingAlertDays))))
    .returning({ id: stockAlerts.id });
  const errors = await db.delete(appErrors).where(lt(appErrors.at, before(RETENTION.errorDays))).returning({ id: appErrors.id });
  const attempts = await db.delete(loginAttempts).where(lt(loginAttempts.at, before(RETENTION.loginAttemptDays))).returning({ id: loginAttempts.id });
  const sessions = await db
    .delete(adminSessions)
    .where(and(isNotNull(adminSessions.expiresAt), lt(adminSessions.expiresAt, now)))
    .returning({ id: adminSessions.id });
  return { stockAlerts: alerts.length + waiting.length, appErrors: errors.length, loginAttempts: attempts.length, adminSessions: sessions.length };
}
