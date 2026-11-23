import { eq, inArray } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { products, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { resetDb, testDb } from "../test/db";
import { listStock, setStock } from "./stock";

const db = testDb();
const A = "halden-aksel-slim-tamni-rinse-32-32";
const B = "halden-aksel-slim-tamni-rinse-33-32";

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await db.update(variants).set({ stock: 5 }).where(inArray(variants.sku, [A, B]));
});

const stockOf = async (sku: string) => (await db.select({ s: variants.stock }).from(variants).where(eq(variants.sku, sku)))[0].s;

test("valid quantities are saved together", async () => {
  expect(await setStock(db, [{ sku: A, stock: 0 }, { sku: B, stock: 12 }])).toEqual({ ok: true });
  expect(await stockOf(A)).toBe(0);
  expect(await stockOf(B)).toBe(12);
});

test("one bad quantity changes nothing", async () => {
  expect(await setStock(db, [{ sku: A, stock: 3 }, { sku: B, stock: -1 }])).toEqual({ ok: false, error: "Količina mora biti cijeli broj 0 ili veći." });
  expect(await setStock(db, [{ sku: A, stock: 1.5 }])).toEqual({ ok: false, error: "Količina mora biti cijeli broj 0 ili veći." });
  expect(await stockOf(A)).toBe(5);
  expect(await stockOf(B)).toBe(5);
});

test("an unknown variant is reported and nothing changes", async () => {
  expect(await setStock(db, [{ sku: A, stock: 1 }, { sku: "ne-postoji", stock: 1 }])).toEqual({ ok: false, error: "Varijanta ne postoji: ne-postoji." });
  expect(await stockOf(A)).toBe(5);
});

test("filters: sold out and low (1–2), published and archived alike, inactive variants never", async () => {
  await db.update(variants).set({ stock: 9 });
  await db.update(variants).set({ stock: 0 }).where(eq(variants.sku, A));
  await db.update(variants).set({ stock: 2 }).where(eq(variants.sku, B));
  await db.update(variants).set({ stock: 0, active: false }).where(eq(variants.sku, "halden-aksel-slim-tamni-rinse-34-32"));
  expect((await listStock(db, { filter: "nula" })).map((r) => r.sku)).toEqual([A]);
  expect((await listStock(db, { filter: "malo" })).map((r) => r.sku)).toEqual([B]);
  await db.update(products).set({ status: "archived" }).where(eq(products.id, "halden-aksel-slim"));
  expect((await listStock(db, { filter: "nula" })).map((r) => r.sku)).toEqual([A]);
  expect((await listStock(db, { q: "aksel" })).length).toBeGreaterThan(10);
});

test("a row edited from a stale value is refused, so a sale meanwhile is not undone; nothing else is saved", async () => {
  await setStock(db, [{ sku: A, stock: 3 }, { sku: B, stock: 4 }]);
  await db.update(variants).set({ stock: 2 }).where(eq(variants.sku, A)); // a customer bought one
  const r = await setStock(db, [
    { sku: A, stock: 10, expected: 3 },
    { sku: B, stock: 9, expected: 4 },
  ]);
  expect(r.ok).toBe(false);
  if (r.ok) throw new Error("expected refusal");
  expect(r.error).toMatch(/u međuvremenu promijenil/);
  const rows = await db.select({ sku: variants.sku, stock: variants.stock }).from(variants).where(inArray(variants.sku, [A, B]));
  expect(Object.fromEntries(rows.map((x) => [x.sku, x.stock]))).toEqual({ [A]: 2, [B]: 4 });
  expect(await setStock(db, [{ sku: A, stock: 10, expected: 2 }])).toEqual({ ok: true });
});
