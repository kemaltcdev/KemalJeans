import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { orderEvents, orderLines, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { loadCatalog } from "../catalog/load";
import { createOrder } from "../orders/create";
import { resetDb, testDb } from "../test/db";
import { changeStatus, getOrderDetail, listOrders, recordExchange, saveAdminNote } from "./orders";

const db = testDb();

const customer = CheckoutSchema.parse({
  name: "Amir Hodžić",
  phone: "+387 61 234 567",
  email: "",
  address: "Ferhadija 12",
  city: "Sarajevo",
  postal: "71000",
  note: "",
  consent: true,
});

const AKSEL = { productId: "halden-aksel-slim", colorId: "tamni-rinse" };
const sku = (size: string, length: string) => `${AKSEL.productId}-${AKSEL.colorId}-${size}-${length}`;

async function stock(s: string) {
  const [v] = await db.select({ stock: variants.stock }).from(variants).where(eq(variants.sku, s));
  return v.stock;
}

async function setStock(s: string, n: number) {
  await db.update(variants).set({ stock: n }).where(eq(variants.sku, s));
}

let orderId = "";
let lineId = "";

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await setStock(sku("32", "32"), 5);
  await setStock(sku("33", "32"), 3);
  const r = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [{ lineId: "a", ...AKSEL, size: "32", length: "32", qty: 2, unitPrice: 139 }],
  });
  if (!r.ok) throw new Error("order setup failed");
  const detail = (await listOrders(db, { page: 1 })).rows[0];
  orderId = detail.id;
  const [line] = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId));
  lineId = line.id;
});

test("a status may only move to its allowed next steps", async () => {
  expect(await changeStatus(db, { orderId, to: "isporucena", restock: false })).toEqual({ ok: false, error: "Status se ne može promijeniti iz „Nova“ u „Isporučena“." });
  expect((await getOrderDetail(db, orderId))!.status).toBe("nova");
  expect(await changeStatus(db, { orderId, to: "potvrdjena", restock: false })).toEqual({ ok: true });
  expect((await getOrderDetail(db, orderId))!.status).toBe("potvrdjena");
});

test("cancelling with restock returns the pieces once and records one event", async () => {
  expect(await stock(sku("32", "32"))).toBe(3);
  expect(await changeStatus(db, { orderId, to: "otkazana", restock: true })).toEqual({ ok: true });
  expect(await stock(sku("32", "32"))).toBe(5);
  const events = await db.select().from(orderEvents).where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.toStatus, "otkazana")));
  expect(events).toHaveLength(1);
  expect((await changeStatus(db, { orderId, to: "otkazana", restock: true })).ok).toBe(false);
  expect(await stock(sku("32", "32"))).toBe(5);
});

test("cancelling without restock leaves stock alone", async () => {
  await changeStatus(db, { orderId, to: "otkazana", restock: false });
  expect(await stock(sku("32", "32"))).toBe(3);
});

test("an exchange can move stock from the new size back to the returned one", async () => {
  const r = await recordExchange(db, { orderLineId: lineId, toSize: "33", toLength: "32", reason: "premalo", adjustStock: true });
  expect(r).toEqual({ ok: true });
  expect(await stock(sku("32", "32"))).toBe(4);
  expect(await stock(sku("33", "32"))).toBe(2);
  const detail = await getOrderDetail(db, orderId);
  expect(detail!.exchanges).toEqual([expect.objectContaining({ orderLineId: lineId, fromSize: "32", toSize: "33", reason: "premalo", stockAdjusted: true })]);
});

test("an exchange into a size that is not in stock is refused", async () => {
  await setStock(sku("33", "32"), 0);
  expect(await recordExchange(db, { orderLineId: lineId, toSize: "33", toLength: "32", reason: "premalo", adjustStock: true })).toEqual({
    ok: false,
    error: "Nova veličina nije na stanju.",
  });
  expect(await stock(sku("32", "32"))).toBe(3);
});

test("search finds an order by phone written differently", async () => {
  expect((await listOrders(db, { q: "061 234", page: 1 })).total).toBe(1);
  expect((await listOrders(db, { q: "1001", page: 1 })).rows[0].number).toBe("KJ-1001");
  expect((await listOrders(db, { q: "hodžić", page: 1 })).total).toBe(1);
  expect((await listOrders(db, { q: "nema-takvog", page: 1 })).total).toBe(0);
  expect((await listOrders(db, { status: "poslana", page: 1 })).total).toBe(0);
});

test("the admin note is saved", async () => {
  await saveAdminNote(db, { orderId, text: "Kupac traži dostavu poslije 17 h." });
  expect((await getOrderDetail(db, orderId))!.adminNote).toBe("Kupac traži dostavu poslije 17 h.");
});

test("exchanges feed the per-model fit feedback", async () => {
  await recordExchange(db, { orderLineId: lineId, toSize: "33", toLength: "32", reason: "premalo", adjustStock: false });
  const aksel = (await loadCatalog(db)).products.find((p) => p.id === AKSEL.productId)!;
  expect(aksel.fitFeedback).toEqual({ orders: 1, tooSmall: 1, tooLarge: 0 });
  const tor = (await loadCatalog(db)).products.find((p) => p.id === "halden-tor-skinny")!;
  expect(tor.fitFeedback).toBeUndefined();
});

test("after an exchange, a second exchange and a return work from the size the customer now has", async () => {
  // fresh order of one piece in W32 L32
  await setStock(sku("32", "32"), 5);
  await setStock(sku("33", "32"), 3);
  await setStock(sku("34", "32"), 3);
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer, lines: [{ lineId: "b", ...AKSEL, size: "32", length: "32", qty: 1, unitPrice: 139 }] });
  if (!r.ok) throw new Error("order");
  const order = (await listOrders(db, { page: 1 })).rows.find((o) => o.number === r.order.number)!;
  const [line] = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id));
  expect(await stock(sku("32", "32"))).toBe(4);

  expect(await recordExchange(db, { orderLineId: line.id, toSize: "33", toLength: "32", reason: "premalo", adjustStock: true })).toEqual({ ok: true });
  expect([await stock(sku("32", "32")), await stock(sku("33", "32"))]).toEqual([5, 2]);

  expect(await recordExchange(db, { orderLineId: line.id, toSize: "34", toLength: "32", reason: "premalo", adjustStock: true })).toEqual({ ok: true });
  expect([await stock(sku("32", "32")), await stock(sku("33", "32")), await stock(sku("34", "32"))]).toEqual([5, 3, 2]);
  const detail = await getOrderDetail(db, order.id);
  expect(detail!.exchanges.map((e) => [e.fromSize, e.toSize])).toEqual([
    ["32", "33"],
    ["33", "34"],
  ]);

  await changeStatus(db, { orderId: order.id, to: "potvrdjena", restock: false });
  await changeStatus(db, { orderId: order.id, to: "poslana", restock: false });
  await changeStatus(db, { orderId: order.id, to: "vracena", restock: true });
  expect([await stock(sku("32", "32")), await stock(sku("33", "32")), await stock(sku("34", "32"))]).toEqual([5, 3, 3]);
});
