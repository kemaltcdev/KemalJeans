import { beforeEach, expect, test } from "vitest";
import { adminAudit, adminSessions, adminUsers, appErrors, loginAttempts, stockAlerts } from "./db/schema";
import { resetDb, testDb } from "./test/db";
import { seedDemo } from "./catalog/seed";
import { pruneOldData, RETENTION } from "./retention";

const db = testDb();
const now = new Date("2026-11-26T10:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

test("old personal and technical data is deleted on schedule; recent data and the activity log stay", async () => {
  const alert = (email: string, createdAt: Date, notifiedAt: Date | null) => ({ productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32", email, createdAt, notifiedAt });
  await db.insert(stockAlerts).values([
    alert("poslano-davno@x.ba", daysAgo(200), daysAgo(RETENTION.notifiedAlertDays + 1)),
    alert("poslano-nedavno@x.ba", daysAgo(20), daysAgo(10)),
    alert("ceka-predugo@x.ba", daysAgo(RETENTION.waitingAlertDays + 1), null),
    alert("ceka@x.ba", daysAgo(30), null),
  ]);
  await db.insert(appErrors).values([
    { message: "stara", kind: "render", at: daysAgo(RETENTION.errorDays + 1) },
    { message: "nova", kind: "render", at: daysAgo(1) },
  ]);
  await db.insert(loginAttempts).values([
    { ip: "1", email: "a", ok: false, at: daysAgo(RETENTION.loginAttemptDays + 1) },
    { ip: "1", email: "a", ok: false, at: daysAgo(1) },
  ]);
  const [u] = await db.insert(adminUsers).values({ email: "v@k.ba", name: "V", passwordHash: "x" }).returning();
  await db.insert(adminSessions).values([
    { userId: u.id, tokenHash: "istekla", createdAt: daysAgo(10), expiresAt: daysAgo(3), lastSeenAt: daysAgo(3), ip: "", userAgent: "" },
    { userId: u.id, tokenHash: "vazi", createdAt: daysAgo(1), expiresAt: new Date(now.getTime() + 3600_000), lastSeenAt: now, ip: "", userAgent: "" },
  ]);
  await db.insert(adminAudit).values({ action: "prijava", at: daysAgo(3000) });

  const r = await pruneOldData(db, now);
  expect(r).toEqual({ stockAlerts: 2, appErrors: 1, loginAttempts: 1, adminSessions: 1 });
  expect((await db.select({ e: stockAlerts.email }).from(stockAlerts)).map((x) => x.e).sort()).toEqual(["ceka@x.ba", "poslano-nedavno@x.ba"]);
  expect(await db.$count(appErrors)).toBe(1);
  expect(await db.$count(adminSessions)).toBe(1);
  expect(await db.$count(adminAudit)).toBe(1);
});
