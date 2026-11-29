/** Test-only database helpers. Tests run against DATABASE_URL_TEST (see vitest.config.ts). */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { createDb, type DB } from "../db/client";
import { brands, orders, products, variants } from "../db/schema";

let cached: DB | null = null;

export function testDb(): DB {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("DATABASE_URL_TEST nije postavljen.");
  return (cached ??= createDb(url));
}

const TABLES = [
  "admin_audit",
  "blocked_phones",
  "app_errors",
  "stock_alerts",
  "login_attempts",
  "admin_sessions",
  "admin_users",
  "settings",
  "fit_reports",
  "order_exchanges",
  "order_events",
  "order_lines",
  "orders",
  "variants",
  "product_lengths",
  "product_measurements",
  "product_images",
  "product_colors",
  "products",
  "brands",
];

export async function resetDb(db: DB): Promise<void> {
  await db.execute(sql.raw(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`));
  await db.execute(sql`ALTER SEQUENCE order_number_seq RESTART WITH 1001`);
}

export async function insertMinimalProduct(db: DB) {
  await db.insert(brands).values({ id: "b", name: "B", origin: "X", about: "", fitNote: "" });
  await db.insert(products).values({
    id: "p",
    slug: "p",
    brandId: "b",
    category: "farmerke",
    name: "P",
    tagline: "",
    description: "",
    sizeSystem: "WL",
    price: 100,
    status: "published",
    fabric: { composition: [{ fiber: "pamuk", pct: 100 }], stretch: "rigid", relaxCm: 1, sanforized: true },
  });
  await db.insert(variants).values({ sku: "p-c-32-32", productId: "p", colorId: "c", size: "32", length: "32", stock: 3 });
}

export async function insertBareOrder(db: DB, over: { idempotencyKey?: string } = {}) {
  const [row] = await db
    .insert(orders)
    .values({
      idempotencyKey: over.idempotencyKey ?? randomUUID(),
      customerName: "Test Kupac",
      phone: "061 234 567",
      address: "Ulica 1",
      city: "Sarajevo",
      postal: "71000",
      subtotal: 100,
      shipping: 8,
      total: 108,
    })
    .returning();
  return row;
}
