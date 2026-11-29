import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { Brand, Product } from "@/lib/catalog/schema";
import { products } from "../db/schema";
import { resetDb, testDb } from "../test/db";
import { loadCatalog } from "./load";
import { seedDemo } from "./seed";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
});

test("seeded database maps back to the demo catalog", async () => {
  await seedDemo(db);
  const c = await loadCatalog(db);
  expect(c.products.map((p) => p.id)).toEqual(demoCatalog.products.map((p) => p.id));
  expect(c.brands).toEqual(demoCatalog.brands.map((b) => Brand.parse(b)));
  for (const demo of demoCatalog.products) {
    // updatedAt is the database's own timestamp, not part of the demo data
    const { updatedAt: _t, ...loaded } = c.products.find((p) => p.id === demo.id)!;
    expect(loaded).toEqual(Product.parse(demo));
  }
});

test("excludes unpublished products", async () => {
  await seedDemo(db);
  await db.update(products).set({ status: "draft" }).where(eq(products.id, "halden-tor-skinny"));
  await db.update(products).set({ status: "archived" }).where(eq(products.id, "halden-aksel-slim"));
  const shop = await loadCatalog(db);
  expect(shop.products.some((p) => p.id === "halden-tor-skinny")).toBe(false);
  expect(shop.products.some((p) => p.id === "halden-aksel-slim")).toBe(false);
  const all = await loadCatalog(db, { includeUnpublished: true });
  expect(all.products.some((p) => p.id === "halden-tor-skinny")).toBe(true);
});

test("seed is idempotent", async () => {
  expect(await seedDemo(db)).toEqual({ seeded: true });
  expect(await seedDemo(db)).toEqual({ seeded: false });
  expect((await loadCatalog(db)).products).toHaveLength(demoCatalog.products.length);
});

test("the shop never learns exact stock above 10 (competitors cannot track inventory); low stock stays exact", async () => {
  await seedDemo(db);
  const { variants } = await import("../db/schema");
  const [a, b, c] = (await db.select({ sku: variants.sku }).from(variants).limit(3)).map((v) => v.sku);
  await db.update(variants).set({ stock: 250 }).where(eq(variants.sku, a));
  await db.update(variants).set({ stock: 3 }).where(eq(variants.sku, b));
  await db.update(variants).set({ stock: 0 }).where(eq(variants.sku, c));
  const shown = new Map((await loadCatalog(db)).products.flatMap((p) => p.variants).map((v) => [v.sku, v.stock]));
  expect(shown.get(a)).toBe(10);
  expect(shown.get(b)).toBe(3);
  expect(shown.get(c)).toBe(0);
});
