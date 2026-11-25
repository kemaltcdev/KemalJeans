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
  await setStock(...AKSEL, 3);
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 4, 139)] });
  expect(r).toEqual({ ok: false, reason: "stock", issues: [{ lineId: "halden-aksel-slim|tamni-rinse|32|32", available: 3 }] });
  expect(await db.$count(orders)).toBe(0);
  expect(await stockOf(...AKSEL)).toBe(3);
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

test("one fake cash-on-delivery order cannot lock a pile of stock: max 5 of a kind, 10 pieces in all", async () => {
  await db.update(variants).set({ stock: 50 });
  const six = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 6, 139)] });
  expect(six).toEqual({ ok: false, reason: "quantity", perLine: 5, perOrder: 10 });
  const eleven = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [line(...AKSEL, 5, 139), line("halden-aksel-slim", "tamni-rinse", "33", "32", 5, 139), line("halden-aksel-slim", "tamni-rinse", "34", "32", 1, 139)],
  });
  expect(eleven).toEqual({ ok: false, reason: "quantity", perLine: 5, perOrder: 10 });
  expect(await db.$count(orders)).toBe(0);
  expect(await stockOf(...AKSEL)).toBe(50);
  // the same pair split over two lines counts as one kind
  const split = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 3, 139), { ...line(...AKSEL, 3, 139), lineId: "drugi" }] });
  expect(split).toEqual({ ok: false, reason: "quantity", perLine: 5, perOrder: 10 });
  const ok = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 5, 139), line("halden-aksel-slim", "tamni-rinse", "33", "32", 5, 139)] });
  expect(ok.ok).toBe(true);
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

const plenty = () => db.update(variants).set({ stock: 50 }).where(and(eq(variants.productId, AKSEL[0]), eq(variants.colorId, AKSEL[1]), eq(variants.size, AKSEL[2]), eq(variants.length, AKSEL[3])));

test("one address cannot place more than 5 orders an hour; a retry of a placed order still succeeds", async () => {
  await plenty();
  const placed: string[] = [];
  for (let i = 0; i < 5; i++) {
    const key = randomUUID();
    const r = await createOrder(db, { idempotencyKey: key, customer: { ...customer, phone: `061 000 00${i}` }, lines: [line(...AKSEL, 1, 139)], clientIp: "9.9.9.9" });
    expect(r.ok).toBe(true);
    placed.push(key);
  }
  const blocked = await createOrder(db, { idempotencyKey: randomUUID(), customer: { ...customer, phone: "061 999 999" }, lines: [line(...AKSEL, 1, 139)], clientIp: "9.9.9.9" });
  expect(blocked).toEqual({ ok: false, reason: "limit" });
  // the same order sent again (lost response) is not blocked
  expect((await createOrder(db, { idempotencyKey: placed[0], customer, lines: [line(...AKSEL, 1, 139)], clientIp: "9.9.9.9" })).ok).toBe(true);
  // another address is unaffected
  expect((await createOrder(db, { idempotencyKey: randomUUID(), customer: { ...customer, phone: "062 111 222" }, lines: [line(...AKSEL, 1, 139)], clientIp: "8.8.8.8" })).ok).toBe(true);
});

test("one phone number cannot hold more than 3 unconfirmed orders", async () => {
  await plenty();
  for (let i = 0; i < 3; i++) {
    const r = await createOrder(db, { idempotencyKey: randomUUID(), customer: { ...customer, phone: "+387 61 234 567" }, lines: [line(...AKSEL, 1, 139)], clientIp: `7.7.7.${i}` });
    expect(r.ok).toBe(true);
  }
  // same number written differently
  const blocked = await createOrder(db, { idempotencyKey: randomUUID(), customer: { ...customer, phone: "061/234-567" }, lines: [line(...AKSEL, 1, 139)], clientIp: "7.7.7.9" });
  expect(blocked).toEqual({ ok: false, reason: "limit" });
});

test("a placed order carries an unguessable status token", async () => {
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [line(...AKSEL, 1, 139)] });
  if (!r.ok) throw new Error("order");
  expect(r.order.token).toMatch(/^[0-9a-f]{64}$/);
});

test("only the first placement of an order is marked new (so e-mails go out once)", async () => {
  const key = randomUUID();
  const first = await createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] });
  const again = await createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] });
  if (!first.ok || !again.ok) throw new Error("order");
  expect(first.fresh).toBe(true);
  expect(again.fresh).toBe(false);
  expect(again.order.number).toBe(first.order.number);
});

test("a double submit of the last piece returns the same order to both, not 'sold out'", async () => {
  await db.update(variants).set({ stock: 1 }).where(and(eq(variants.productId, AKSEL[0]), eq(variants.colorId, AKSEL[1]), eq(variants.size, AKSEL[2]), eq(variants.length, AKSEL[3])));
  const key = randomUUID();
  const [a, b] = await Promise.all([
    createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] }),
    createOrder(db, { idempotencyKey: key, customer, lines: [line(...AKSEL, 1, 139)] }),
  ]);
  expect(a.ok && b.ok).toBe(true);
  if (!a.ok || !b.ok) throw new Error("both should succeed");
  expect(a.order.number).toBe(b.order.number);
});
