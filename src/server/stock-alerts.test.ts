import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { products, stockAlerts, variants } from "./db/schema";
import { seedDemo } from "./catalog/seed";
import { resetDb, testDb } from "./test/db";
import { dispatchStockAlerts, listWaiting, subscribeStockAlert } from "./stock-alerts";

const db = testDb();
const AKSEL = { productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32" };

const setStock = (n: number) =>
  db
    .update(variants)
    .set({ stock: n })
    .where(and(eq(variants.productId, AKSEL.productId), eq(variants.colorId, AKSEL.colorId), eq(variants.size, AKSEL.size), eq(variants.length, AKSEL.length)));

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await setStock(0);
});

test("a shopper can ask to be told when a sold-out size returns; asking twice is harmless", async () => {
  expect(await subscribeStockAlert(db, { ...AKSEL, email: "Ana@Example.com " })).toEqual({ ok: true });
  expect(await subscribeStockAlert(db, { ...AKSEL, email: "ana@example.com" })).toEqual({ ok: true });
  const rows = await db.select().from(stockAlerts);
  expect(rows).toHaveLength(1);
  expect(rows[0].email).toBe("ana@example.com");
});

test("a size that does not exist, or a bad e-mail, is refused", async () => {
  expect((await subscribeStockAlert(db, { ...AKSEL, size: "99", email: "ana@example.com" })).ok).toBe(false);
  expect((await subscribeStockAlert(db, { ...AKSEL, email: "nije-email" })).ok).toBe(false);
});

test("when stock returns each waiting shopper gets one e-mail, once", async () => {
  await subscribeStockAlert(db, { ...AKSEL, email: "ana@example.com" });
  await subscribeStockAlert(db, { ...AKSEL, email: "edo@example.com" });
  const sent: { to: string; subject: string }[] = [];
  const send = async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return true;
  };

  expect(await dispatchStockAlerts(db, send)).toBe(0); // still sold out
  await setStock(2);
  expect(await dispatchStockAlerts(db, send)).toBe(2);
  expect(sent.map((m) => m.to).sort()).toEqual(["ana@example.com", "edo@example.com"]);
  expect(sent[0].subject).toMatch(/Halden Aksel.*W32 L32/);
  expect(await dispatchStockAlerts(db, send)).toBe(0); // never twice
});

test("a failed send is retried next time; a draft product notifies nobody", async () => {
  await subscribeStockAlert(db, { ...AKSEL, email: "ana@example.com" });
  await setStock(2);
  expect(await dispatchStockAlerts(db, async () => false)).toBe(0);
  await db.update(products).set({ status: "draft" }).where(eq(products.id, AKSEL.productId));
  expect(await dispatchStockAlerts(db, async () => true)).toBe(0);
  await db.update(products).set({ status: "published" }).where(eq(products.id, AKSEL.productId));
  expect(await dispatchStockAlerts(db, async () => true)).toBe(1);
});

test("admin sees what shoppers are waiting for, most wanted first", async () => {
  await subscribeStockAlert(db, { ...AKSEL, email: "a@example.com" });
  await subscribeStockAlert(db, { ...AKSEL, email: "b@example.com" });
  await subscribeStockAlert(db, { productId: "halden-tor-skinny", colorId: "crna", size: "30", length: "32", email: "c@example.com" });
  const w = await listWaiting(db);
  expect(w[0]).toMatchObject({ productId: AKSEL.productId, size: "32", length: "32", waiting: 2, stock: 0 });
  expect(w[0].label).toMatch(/Halden Aksel/);
});

test("one device cannot sign up strangers en masse: 10 requests an hour per address", async () => {
  for (let i = 0; i < 10; i++) {
    expect(await subscribeStockAlert(db, { ...AKSEL, email: `osoba${i}@example.com`, ip: "5.5.5.5" })).toEqual({ ok: true });
  }
  const r = await subscribeStockAlert(db, { ...AKSEL, email: "jos@example.com", ip: "5.5.5.5" });
  expect(r.ok).toBe(false);
  expect((await subscribeStockAlert(db, { ...AKSEL, email: "drugi@example.com", ip: "6.6.6.6" })).ok).toBe(true);
});
