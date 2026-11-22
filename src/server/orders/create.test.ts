import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { orders, products, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { resetDb, testDb } from "../test/db";
import { createOrder, type OrderLineInput } from "./create";

const db = testDb();

const customer = CheckoutSchema.parse({
  name: "Amir Hodžić",
  phone: "061 234 567",
  email: "",
  address: "Ferhadija 12",
  city: "Sarajevo",
  postal: "71000",
  note: "",
  consent: true,
});

const line = (productId: string, colorId: string, size: string, length: string | undefined, qty: number, unitPrice: number): OrderLineInput => ({
  lineId: [productId, colorId, size, length ?? "-"].join("|"),
  productId,
  colorId,
  size,
  length,
  qty,
  unitPrice,
});

const AKSEL = ["halden-aksel-slim", "tamni-rinse", "32", "32"] as const;

async function stockOf(productId: string, colorId: string, size: string, length?: string) {
  const [v] = await db
    .select({ stock: variants.stock })
    .from(variants)
    .where(and(eq(variants.productId, productId), eq(variants.colorId, colorId), eq(variants.size, size), length ? eq(variants.length, length) : isNull(variants.length)));
  return v.stock;
}

async function setStock(productId: string, colorId: string, size: string, length: string, stock: number) {
  await db
    .update(variants)
    .set({ stock })
    .where(and(eq(variants.productId, productId), eq(variants.colorId, colorId), eq(variants.size, size), eq(variants.length, length)));
}

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await setStock(...AKSEL, 5);
});

test("places an order with DB prices and decrements stock", async () => {
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 2, 139)] });
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.order.number).toBe("KJ-1001");
  expect(r.order.subtotal).toBe(278);
  expect(r.order.shipping).toBe(DEFAULT_SETTINGS.shippingKM);
  expect(r.order.total).toBe(278 + DEFAULT_SETTINGS.shippingKM);
  expect(r.order.lines).toEqual([expect.objectContaining({ productId: "halden-aksel-slim", size: "32", length: "32", qty: 2, unitPrice: 139 })]);
  expect(await stockOf(...AKSEL)).toBe(3);
});

test("rejects stale client prices and writes nothing", async () => {
  await db.update(products).set({ price: 149 }).where(eq(products.id, "halden-aksel-slim"));
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)] });
  expect(r).toEqual({ ok: false, reason: "price", changes: [{ lineId: "halden-aksel-slim|tamni-rinse|32|32", unitPrice: 149 }] });
  expect(await db.$count(orders)).toBe(0);
  expect(await stockOf(...AKSEL)).toBe(5);
});

test("out of stock writes nothing and reports what is left", async () => {
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 6, 139)] });
  expect(r).toEqual({ ok: false, reason: "stock", issues: [{ lineId: "halden-aksel-slim|tamni-rinse|32|32", available: 5 }] });
  expect(await db.$count(orders)).toBe(0);
  expect(await stockOf(...AKSEL)).toBe(5);
});

test("same idempotency key returns the same order once", async () => {
  const key = randomUUID();
  const a = await createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] });
  const b = await createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] });
  expect(a.ok && b.ok && a.order.number === b.order.number).toBe(true);
  expect(await db.$count(orders)).toBe(1);
  expect(await stockOf(...AKSEL)).toBe(4);
});

test("two concurrent orders for the last piece: exactly one succeeds", async () => {
  await setStock(...AKSEL, 1);
  const [a, b] = await Promise.all([
    createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)] }),
    createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)] }),
  ]);
  expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
  expect(await stockOf(...AKSEL)).toBe(0);
  expect(await db.$count(orders)).toBe(1);
});

test("unknown or unpublished variant is reported as unavailable", async () => {
  await db.update(products).set({ status: "draft" }).where(eq(products.id, "halden-tor-skinny"));
  const r = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [line("halden-tor-skinny", "crna", "32", "32", 1, 119), line("nema-ga", "x", "32", "32", 1, 10)],
  });
  expect(r).toEqual({
    ok: false,
    reason: "stock",
    issues: [
      { lineId: "halden-tor-skinny|crna|32|32", available: 0 },
      { lineId: "nema-ga|x|32|32", available: 0 },
    ],
  });
});

test("an empty cart is refused", async () => {
  expect(await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [] })).toEqual({ ok: false, reason: "empty" });
});

test("a shipping price that changed since the page was loaded is reported, nothing is written", async () => {
  const { saveSettings } = await import("../settings");
  await saveSettings(db, { ...DEFAULT_SETTINGS, shippingKM: 10 });
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)], shippingKM: 8 });
  expect(r).toEqual({ ok: false, reason: "shipping", shippingKM: 10 });
  expect(await db.$count(orders)).toBe(0);
  const ok = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)], shippingKM: 10 });
  expect(ok.ok && ok.order.shipping).toBe(10);
});
