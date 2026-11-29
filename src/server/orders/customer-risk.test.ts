import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { orders, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { resetDb, testDb } from "../test/db";
import { createOrder } from "./create";
import { blockPhone, customerHistory, riskTags, unblockPhone } from "./customer-risk";

const db = testDb();
const customer = (phone: string) => CheckoutSchema.parse({ name: "Amir Hodžić", phone, email: "", address: "Ferhadija 12", city: "Sarajevo", postal: "71000", note: "" });
const line = () => ({ lineId: randomUUID(), productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32", qty: 1, unitPrice: 139 });

async function place(phone: string) {
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer: customer(phone), lines: [line()] });
  if (!r.ok) throw new Error(r.reason);
  const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.publicToken, r.order.token!));
  return o.id;
}
const setStatus = (id: string, status: (typeof orders.$inferSelect)["status"]) => db.update(orders).set({ status }).where(eq(orders.id, id));

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await db.update(variants).set({ stock: 50 });
});

test("a first order from a number has no history", async () => {
  const id = await place("061 111 222");
  expect(await customerHistory(db, "061 111 222", id)).toEqual({ previous: 0, delivered: 0, returned: 0, cancelled: 0, open: 0, blocked: null });
});

test("history counts earlier orders from the same number, however it was written", async () => {
  const a = await place("061 111 222");
  const b = await place("+387 61 111 222");
  const c = await place("00387 61-111-222");
  await setStatus(a, "isporucena");
  await setStatus(b, "vracena");
  const now = await place("061111222");
  await setStatus(c, "otkazana");
  expect(await customerHistory(db, "061 111 222", now)).toEqual({ previous: 3, delivered: 1, returned: 1, cancelled: 1, open: 0, blocked: null });
});

test("an older order's history leaves out orders placed after it", async () => {
  const first = await place("061 111 222");
  await place("061 111 222");
  await place("061 111 222");
  expect((await customerHistory(db, "061 111 222", first)).previous).toBe(0);
});

test("a blocked number cannot order online; unblocking lets it order again", async () => {
  const first = await place("062 333 444");
  await blockPhone(db, { phone: "062 333 444", reason: "Nije preuzeo paket", orderId: first });
  const r = await createOrder(db, { idempotencyKey: randomUUID(), customer: customer("+387 62 333 444"), lines: [line()] });
  expect(r).toEqual({ ok: false, reason: "blocked" });
  const h = await customerHistory(db, "062333444");
  expect(h.blocked?.reason).toBe("Nije preuzeo paket");

  await unblockPhone(db, "062 333 444");
  expect((await createOrder(db, { idempotencyKey: randomUUID(), customer: customer("062 333 444"), lines: [line()] })).ok).toBe(true);
});

test("blocking twice keeps one entry with the newest reason; a number too short to match is refused", async () => {
  await blockPhone(db, { phone: "062 333 444", reason: "Lažna narudžba" });
  await blockPhone(db, { phone: "062 333 444", reason: "Ponovo" });
  expect((await customerHistory(db, "062 333 444")).blocked?.reason).toBe("Ponovo");
  expect(await blockPhone(db, { phone: "12", reason: "" })).toEqual({ ok: false, error: "Broj telefona nije prepoznat." });
});

test("order list tags: first order, earlier trouble, blocked number; regular buyers get no tag", async () => {
  const fresh = await place("061 555 111");
  const old = await place("061 555 222");
  await setStatus(old, "isporucena");
  const regular = await place("061 555 222");
  const gone = await place("061 555 333");
  await setStatus(gone, "vracena");
  const again = await place("061 555 333");
  const blockedId = await place("061 555 444");
  await blockPhone(db, { phone: "061 555 444", reason: "" });
  const tags = await riskTags(db, [fresh, regular, again, blockedId]);
  expect(tags.get(fresh)).toBe("prvi");
  expect(tags.get(regular)).toBeUndefined();
  expect(tags.get(again)).toBe("rizik");
  expect(tags.get(blockedId)).toBe("blokiran");
});
