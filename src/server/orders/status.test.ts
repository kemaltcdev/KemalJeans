import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { seedDemo } from "../catalog/seed";
import { resetDb, testDb } from "../test/db";
import { changeStatus } from "../admin/orders";
import { createOrder } from "./create";
import { notifyCustomer } from "./notify";
import { getOrderByToken } from "./status";
import type { Mail } from "../stock-alerts";

const db = testDb();
const customer = CheckoutSchema.parse({ name: "Amir Hodžić", phone: "061 234 567", email: "amir@example.com", address: "Ferhadija 12", city: "Sarajevo", postal: "71000", note: "" });

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

async function place() {
  const r = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [{ lineId: "a", productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32", qty: 2, unitPrice: 139 }],
  });
  if (!r.ok) throw new Error("order");
  return r.order;
}

test("the status page finds an order only by its full token and shows its progress", async () => {
  const order = await place();
  const view = await getOrderByToken(db, order.token!);
  expect(view).toMatchObject({ number: order.number, status: "nova", total: order.total });
  expect(view!.lines[0]).toMatchObject({ title: "Halden Aksel", size: "W32 L32", qty: 2, amount: 278 });

  expect(await getOrderByToken(db, order.token!.slice(0, 63))).toBeNull();
  expect(await getOrderByToken(db, "nesto")).toBeNull();

  const id = (await db.query.orders.findFirst())!.id;
  await changeStatus(db, { orderId: id, to: "potvrdjena", restock: false });
  expect((await getOrderByToken(db, order.token!))!.status).toBe("potvrdjena");
});

test("the customer's confirmation e-mail lists the order and the status link", async () => {
  const order = await place();
  const view = (await getOrderByToken(db, order.token!))!;
  const sent: Mail[] = [];
  await notifyCustomer(order, view.lines, DEFAULT_SETTINGS, async (m) => (sent.push(m), true));
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe("amir@example.com");
  expect(sent[0].subject).toBe(`Primili smo Vašu narudžbu ${order.number}`);
  expect(sent[0].text).toContain("Halden Aksel, W32 L32, 2 kom.");
  expect(sent[0].text).toContain(`/narudzba/status/${order.token}`);
  expect(sent[0].text).toContain("Zamjena veličine u roku od 14 dana");
});

test("no e-mail address, no confirmation e-mail", async () => {
  const order = await place();
  const sent: Mail[] = [];
  await notifyCustomer({ ...order, customer: { ...order.customer, email: undefined } }, [], DEFAULT_SETTINGS, async (m) => (sent.push(m), true));
  expect(sent).toHaveLength(0);
});

test("when an order is marked Poslana the customer gets one short e-mail with the status link", async () => {
  const { notifyShipped } = await import("./notify");
  const order = await place();
  const id = (await db.query.orders.findFirst())!.id;
  const sent: Mail[] = [];
  const send = async (m: Mail) => (sent.push(m), true);
  await changeStatus(db, { orderId: id, to: "potvrdjena", restock: false });
  await notifyShipped(db, id, DEFAULT_SETTINGS, send); // not shipped yet: nothing
  expect(sent).toHaveLength(0);
  await changeStatus(db, { orderId: id, to: "poslana", restock: false });
  await notifyShipped(db, id, DEFAULT_SETTINGS, send);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe("amir@example.com");
  expect(sent[0].subject).toBe(`Narudžba ${order.number} je poslana`);
  expect(sent[0].text).toContain("Za plaćanje kuriru: 286,00 KM");
  expect(sent[0].text).toContain(`/narudzba/status/${order.token}`);
  expect(sent[0].text).toContain("javiti kako Vam stoji veličina");
});
