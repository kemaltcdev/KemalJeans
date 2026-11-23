import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { CheckoutSchema } from "@/lib/checkout/schema";
import { orders, variants } from "../db/schema";
import { seedDemo } from "../catalog/seed";
import { createOrder } from "../orders/create";
import { resetDb, testDb } from "../test/db";
import { changeStatus } from "./orders";
import { bulkChangeStatus, ordersCsv, ordersForExport } from "./order-tools";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
  await seedDemo(db);
  await db.update(variants).set({ stock: 50 }).where(eq(variants.sku, "halden-aksel-slim-tamni-rinse-32-32"));
});

async function place(name: string, city = "Sarajevo", note = "Zvoniti dvaput") {
  const customer = CheckoutSchema.parse({ name, phone: "061 234 567", email: "", address: "Ferhadija 12", city, postal: "71000", note });
  const r = await createOrder(db, {
    idempotencyKey: randomUUID(),
    customer,
    lines: [{ lineId: "a", productId: "halden-aksel-slim", colorId: "tamni-rinse", size: "32", length: "32", qty: 2, unitPrice: 139 }],
  });
  if (!r.ok) throw new Error("order");
  const [o] = await db.select().from(orders).where(eq(orders.number, Number(r.order.number.slice(3))));
  return o;
}

test("the CSV opens in Excel: BOM, semicolons, comma decimals, one row per order", async () => {
  await place("Amir Hodžić");
  await place("Edo Edić", "Tuzla", "=HYPERLINK(evil)");
  const csv = ordersCsv(await ordersForExport(db, {}));
  expect(csv.startsWith("﻿")).toBe(true);
  const lines = csv.slice(1).trim().split("\r\n");
  expect(lines[0]).toBe("Broj;Datum;Status;Kupac;Telefon;E-mail;Adresa;Grad;Poštanski broj;Artikli;Komada;Artikli KM;Dostava KM;Ukupno KM;Napomena kupca");
  expect(lines).toHaveLength(3);
  const amir = lines.find((l) => l.includes("Amir Hodžić"))!;
  expect(amir).toContain("KJ-1001;");
  expect(amir).toContain(";Nova;");
  expect(amir).toContain("Halden Aksel W32 L32 Tamni rinse x2");
  expect(amir).toContain(";278,00;8,00;286,00;");
  // a cell that starts like a formula is neutralised
  expect(csv).toContain("'=HYPERLINK(evil)");
});

test("export can be limited to one status", async () => {
  const a = await place("Prvi Kupac");
  await place("Drugi Kupac");
  await changeStatus(db, { orderId: a.id, to: "potvrdjena", restock: false });
  const rows = await ordersForExport(db, { status: "potvrdjena" });
  expect(rows.map((r) => r.customerName)).toEqual(["Prvi Kupac"]);
});

test("bulk status change moves what it can and says what it skipped", async () => {
  const a = await place("Ana Anić");
  const b = await place("Bego Begić");
  const c = await place("Cana Canić");
  await changeStatus(db, { orderId: c.id, to: "otkazana", restock: true });
  const r = await bulkChangeStatus(db, [a.id, b.id, c.id], "potvrdjena");
  expect(r.changed).toBe(2);
  expect(r.changedIds.sort()).toEqual([a.id, b.id].sort());
  expect(r.skipped).toEqual([{ number: `KJ-${c.number}`, reason: "Status se ne može promijeniti iz „Otkazana“ u „Potvrđena“." }]);
  const st = await db.select({ n: orders.number, s: orders.status }).from(orders);
  expect(Object.fromEntries(st.map((x) => [x.n, x.s]))).toEqual({ [a.number]: "potvrdjena", [b.number]: "potvrdjena", [c.number]: "otkazana" });
});
