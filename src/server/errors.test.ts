import { beforeEach, expect, test } from "vitest";
import { appErrors } from "./db/schema";
import { resetDb, testDb } from "./test/db";
import { errorSummary, recordError } from "./errors";
import type { Mail } from "./stock-alerts";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
});

test("a server error is stored and the owner gets at most one e-mail an hour", async () => {
  const sent: Mail[] = [];
  const send = async (m: Mail) => (sent.push(m), true);
  const t0 = new Date("2026-11-23T10:00:00Z");
  await recordError(db, { message: "boom", path: "/narudzba", kind: "render", digest: "1" }, { notifyEmail: "vlasnik@primjer.ba", send, now: t0 });
  await recordError(db, { message: "boom 2", path: "/katalog", kind: "action" }, { notifyEmail: "vlasnik@primjer.ba", send, now: new Date(t0.getTime() + 10 * 60_000) });
  expect(await db.select().from(appErrors)).toHaveLength(2);
  expect(sent).toHaveLength(1);
  expect(sent[0].subject).toMatch(/greška/i);
  expect(sent[0].text).toContain("/narudzba");

  await recordError(db, { message: "boom 3", path: "/", kind: "render" }, { notifyEmail: "vlasnik@primjer.ba", send, now: new Date(t0.getTime() + 61 * 60_000) });
  expect(sent).toHaveLength(2);
});

test("long messages are cut and a flood is capped", async () => {
  const now = new Date();
  for (let i = 0; i < 205; i++) await recordError(db, { message: "x".repeat(5000), path: "/", kind: "render" }, { now });
  const rows = await db.select().from(appErrors);
  expect(rows.length).toBe(200);
  expect(rows[0].message.length).toBeLessThanOrEqual(1000);
}, 30_000);

test("the dashboard summary counts the last 24 hours and lists the newest", async () => {
  const now = new Date("2026-11-23T10:00:00Z");
  await recordError(db, { message: "staro", path: "/a", kind: "render" }, { now: new Date(now.getTime() - 30 * 3600_000) });
  await recordError(db, { message: "novo", path: "/b", kind: "render" }, { now: new Date(now.getTime() - 3600_000) });
  const s = await errorSummary(db, now);
  expect(s.last24h).toBe(1);
  expect(s.recent[0]).toMatchObject({ message: "novo", path: "/b" });
});
