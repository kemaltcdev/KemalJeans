import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import { orders, variants } from "./schema";
import { insertBareOrder, insertMinimalProduct, resetDb, testDb } from "../test/db";

const db = testDb();

beforeEach(async () => {
  await resetDb(db);
});

test("variants.stock cannot go negative", async () => {
  await insertMinimalProduct(db);
  await expect(db.update(variants).set({ stock: -1 })).rejects.toThrow();
});

test("order numbers start at 1001 and increase", async () => {
  const a = await insertBareOrder(db);
  const b = await insertBareOrder(db);
  expect(a.number).toBe(1001);
  expect(b.number).toBe(1002);
});

test("orders.idempotency_key is unique", async () => {
  const key = randomUUID();
  await insertBareOrder(db, { idempotencyKey: key });
  await expect(insertBareOrder(db, { idempotencyKey: key })).rejects.toThrow();
  expect(await db.$count(orders)).toBe(1);
});
