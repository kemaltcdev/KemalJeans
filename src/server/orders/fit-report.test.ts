import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { seedDemo } from "../catalog/seed";
import { loadCatalog } from "../catalog/load";
import { resetDb, testDb } from "../test/db";
import { changeStatus, getOrderDetail, recordExchange } from "../admin/orders";
import { createOrder } from "./create";
import { getFitReports, saveFitReport } from "./fit-report";
import { getOrderByToken } from "./status";

const db = testDb();
const customer = CheckoutSchema.parse({ name: "Amir Hodžić", phone: "061 234 567", email: "", address: "Ferhadija 12", city: "Sarajevo", postal: "71000", note: "" });

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
});

/** One order with a pair of Aksel jeans and a belt, moved to the given status. */
async function place(status: "nova" | "poslana" | "isporucena" | "otkazana" = "poslana") {
  const r = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [
      { lineId: "a", productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32", qty: 1, unitPrice: 139 },
      { lineId: "b", productId: "remenar-35-konjak", colorId: "konjak", size: "90", qty: 1, unitPrice: 59 },
    ],
  });
  if (!r.ok) throw new Error(r.reason);
  const order = (await db.query.orders.findMany()).find((o) => o.publicToken === r.order.token)!;
  const path = { nova: [], poslana: ["potvrdjena", "poslana"], isporucena: ["potvrdjena", "poslana", "isporucena"], otkazana: ["otkazana"] } as const;
  for (const to of path[status]) await changeStatus(db, { orderId: order.id, to, restock: false });
  const view = (await getOrderByToken(db, r.order.token!))!;
  return { token: r.order.token!, orderId: order.id, jeans: view.lines[0], belt: view.lines[1] };
}

const aksel = async () => (await loadCatalog(db)).products.find((p) => p.id === "halden-aksel-slim")!;

test("a shipped order asks how the jeans fit, not the belt", async () => {
  const { token } = await place("poslana");
  const view = (await getOrderByToken(db, token))!;
  expect(view.canReportFit).toBe(true);
  expect(view.lines[0]).toMatchObject({ wl: true, feel: null });
  expect(view.lines[1].wl).toBe(false);
});

test("the answer is saved and can be changed", async () => {
  const { token, jeans } = await place("isporucena");
  expect(await saveFitReport(db, { token, lineId: jeans.id, feel: "usko" })).toEqual({ ok: true });
  expect((await getOrderByToken(db, token))!.lines[0].feel).toBe("usko");
  expect(await saveFitReport(db, { token, lineId: jeans.id, feel: "taman" })).toEqual({ ok: true });
  expect((await getOrderByToken(db, token))!.lines[0].feel).toBe("taman");
  expect((await getFitReports(db, [jeans.id])).get(jeans.id)).toBe("taman");
});

test("an order that has not left the shop cannot be rated", async () => {
  const { token, jeans } = await place("nova");
  expect((await getOrderByToken(db, token))!.canReportFit).toBe(false);
  expect(await saveFitReport(db, { token, lineId: jeans.id, feel: "usko" })).toMatchObject({ ok: false });
});

test("a line from another order, a belt or a wrong token is refused", async () => {
  const one = await place("poslana");
  const two = await place("poslana");
  expect(await saveFitReport(db, { token: one.token, lineId: two.jeans.id, feel: "usko" })).toMatchObject({ ok: false });
  expect(await saveFitReport(db, { token: one.token, lineId: one.belt.id, feel: "usko" })).toMatchObject({ ok: false });
  expect(await saveFitReport(db, { token: "0".repeat(64), lineId: one.jeans.id, feel: "usko" })).toMatchObject({ ok: false });
  expect(await saveFitReport(db, { token: one.token, lineId: "nije-uuid", feel: "usko" })).toMatchObject({ ok: false });
});

test("answers feed the model's fit feedback", async () => {
  const { token, jeans } = await place("isporucena");
  await saveFitReport(db, { token, lineId: jeans.id, feel: "usko" });
  expect((await aksel()).fitFeedback).toEqual({ orders: 1, answers: 1, tooSmall: 1, tooLarge: 0 });
});

test("a size exchange outranks the customer's answer on the same line", async () => {
  const { token, jeans } = await place("isporucena");
  await saveFitReport(db, { token, lineId: jeans.id, feel: "usko" });
  await recordExchange(db, { orderLineId: jeans.id, toSize: "31", toLength: "32", reason: "preveliko", adjustStock: false });
  expect((await aksel()).fitFeedback).toEqual({ orders: 1, answers: 1, tooSmall: 0, tooLarge: 1 });
});

test("a cancelled order does not count", async () => {
  await place("otkazana");
  expect((await aksel()).fitFeedback).toBeUndefined();
});

test("the owner sees the customer's answer on the order", async () => {
  const { token, orderId, jeans } = await place("isporucena");
  await saveFitReport(db, { token, lineId: jeans.id, feel: "siroko" });
  const detail = (await getOrderDetail(db, orderId))!;
  expect(detail.lines.find((l) => l.id === jeans.id)?.fit).toBe("siroko");
});
