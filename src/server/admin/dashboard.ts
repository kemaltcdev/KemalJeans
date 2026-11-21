import "server-only";
import { and, asc, count, desc, eq, gte, inArray, lte, notInArray, sql, sum } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { brands, orderLines, orders, productColors, products, variants } from "../db/schema";

export type OrderStatus = (typeof orders.$inferSelect)["status"];

export type OrderRow = {
  id: string;
  number: string;
  status: OrderStatus;
  customerName: string;
  city: string;
  items: number;
  total: number;
  createdAt: Date;
};

export type LowStockRow = {
  sku: string;
  productId: string;
  name: string;
  color: string;
  size: string;
  length?: string;
  stock: number;
};

const LOW_STOCK_MAX = 2;
const TZ = "Europe/Sarajevo";

/** Start of the Sarajevo calendar day that contains `now`, as an instant. */
function sarajevoDayStart(now: Date) {
  return sql`(date_trunc('day', ${now.toISOString()}::timestamptz at time zone ${TZ}) at time zone ${TZ})`;
}

export async function newOrdersCount(db: DbOrTx): Promise<number> {
  const [r] = await db.select({ n: count() }).from(orders).where(eq(orders.status, "nova"));
  return r.n;
}

/** Orders as list rows (newest first), with the number of pieces per order. */
export async function orderRows(db: DbOrTx, ids: string[]): Promise<OrderRow[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      customerName: orders.customerName,
      city: orders.city,
      total: orders.total,
      createdAt: orders.createdAt,
      items: sql<number>`coalesce(sum(${orderLines.qty}), 0)`.mapWith(Number),
    })
    .from(orders)
    .leftJoin(orderLines, eq(orderLines.orderId, orders.id))
    .where(inArray(orders.id, ids))
    .groupBy(orders.id)
    .orderBy(desc(orders.createdAt));
  return rows.map((r) => ({ ...r, number: `KJ-${r.number}` }));
}

export async function dashboard(db: DbOrTx, now = new Date()) {
  const dayStart = sarajevoDayStart(now);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [[today], [week], newOrders, low, recentIds] = await Promise.all([
    db
      .select({ n: count() })
      .from(orders)
      .where(and(sql`${orders.createdAt} >= ${dayStart}`, sql`${orders.createdAt} < ${dayStart} + interval '1 day'`)),
    db
      .select({ total: sum(orders.total).mapWith(Number) })
      .from(orders)
      .where(and(gte(orders.createdAt, weekAgo), lte(orders.createdAt, now), notInArray(orders.status, ["otkazana", "vracena"]))),
    newOrdersCount(db),
    db
      .select({
        sku: variants.sku,
        productId: variants.productId,
        productName: products.name,
        brandName: brands.name,
        color: productColors.name,
        size: variants.size,
        length: variants.length,
        stock: variants.stock,
      })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .innerJoin(brands, eq(brands.id, products.brandId))
      .leftJoin(productColors, and(eq(productColors.productId, variants.productId), eq(productColors.colorId, variants.colorId)))
      .where(and(eq(products.status, "published"), eq(variants.active, true), lte(variants.stock, LOW_STOCK_MAX)))
      .orderBy(asc(variants.stock), asc(variants.sku)),
    db.select({ id: orders.id }).from(orders).orderBy(desc(orders.createdAt)).limit(5),
  ]);

  return {
    newOrders,
    ordersToday: today.n,
    revenueWeek: Math.round((week.total ?? 0) * 100) / 100,
    lowStock: low.map(
      (v): LowStockRow => ({
        sku: v.sku,
        productId: v.productId,
        name: `${v.brandName} ${v.productName}`,
        color: v.color ?? "",
        size: v.size,
        ...(v.length ? { length: v.length } : {}),
        stock: v.stock,
      }),
    ),
    recent: await orderRows(
      db,
      recentIds.map((r) => r.id),
    ),
  };
}
