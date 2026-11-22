import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { orders, products, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { insertBareOrder, resetDb, testDb } from "../test/db";
import { dashboard, newOrdersCount } from "./dashboard";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

async function orderAt(iso: string, status: (typeof orders.$inferSelect)["status"] = "nova", total = 100) {
  const o = await insertBareOrder(db, { idempotencyKey: randomUUID() });
  await db.update(orders).set({ createdAt: new Date(iso), status, total }).where(eq(orders.id, o.id));
}

test("'today' follows the Sarajevo calendar day", async () => {
  await orderAt("2026-11-21T23:30:00Z"); // 00:30 on 22 Nov in Sarajevo
  await orderAt("2026-11-21T22:30:00Z"); // 23:30 on 21 Nov in Sarajevo
  const d = await dashboard(db, new Date("2026-11-22T10:00:00Z"));
  expect(d.ordersToday).toBe(1);
});

test("weekly revenue excludes cancelled orders", async () => {
  await orderAt("2026-11-20T10:00:00Z", "nova", 150);
  await orderAt("2026-11-20T11:00:00Z", "otkazana", 999);
  await orderAt("2026-11-01T11:00:00Z", "isporucena", 500); // older than 7 days
  const d = await dashboard(db, new Date("2026-11-22T10:00:00Z"));
  expect(d.revenueWeek).toBe(150);
});

test("new orders are counted for the nav badge", async () => {
  await orderAt("2026-11-20T10:00:00Z", "nova");
  await orderAt("2026-11-20T10:00:00Z", "potvrdjena");
  expect(await newOrdersCount(db)).toBe(1);
  expect((await dashboard(db, new Date("2026-11-22T10:00:00Z"))).newOrders).toBe(1);
});

test("low stock lists published variants with 0–2 pieces, lowest first", async () => {
  await db.update(variants).set({ stock: 10 });
  await db.update(variants).set({ stock: 2 }).where(eq(variants.sku, "halden-aksel-slim-tamni-rinse-32-32"));
  await db.update(variants).set({ stock: 0 }).where(eq(variants.sku, "moro-lino-tapered-srednje-plava-32-32"));
  await db.update(variants).set({ stock: 1 }).where(eq(variants.productId, "halden-tor-skinny"));
  await db.update(products).set({ status: "draft" }).where(eq(products.id, "halden-tor-skinny"));
  const d = await dashboard(db, new Date("2026-11-22T10:00:00Z"));
  expect(d.lowStock.map((v) => [v.sku, v.stock])).toEqual([
    ["moro-lino-tapered-srednje-plava-32-32", 0],
    ["halden-aksel-slim-tamni-rinse-32-32", 2],
  ]);
});
