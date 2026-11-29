import "server-only";
import { likeTerm } from "@/lib/admin/like";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Tx } from "../db/client";
import { z } from "zod";
import { NEXT_STATUS, ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import type { DbOrTx } from "../db/client";
import { orderEvents, orderExchanges, orderLines, orders, variants } from "../db/schema";
import { orderRows, type OrderRow } from "./dashboard";
import { getFitReports } from "../orders/fit-report";

export const PAGE_SIZE = 25;
export type ExchangeReason = (typeof orderExchanges.$inferSelect)["reason"];

const isUuid = (s: string) => z.uuid().safeParse(s).success;
const len = (l: string | null | undefined) => (l ? ` L${l}` : "");

/** Phone digits without the country / trunk prefix, so "061 234 567" and "+387 61 234 567" match. */
const phoneCore = sql`regexp_replace(regexp_replace(${orders.phone}, '\\D', '', 'g'), '^(00387|387|0)', '')`;

export async function listOrders(db: DbOrTx, opts: { status?: OrderStatus; q?: string; page: number; pageSize?: number }): Promise<{ rows: OrderRow[]; total: number }> {
  const size = opts.pageSize ?? PAGE_SIZE;
  const conds: SQL[] = [];
  if (opts.status) conds.push(eq(orders.status, opts.status));
  const q = opts.q?.trim().slice(0, 80);
  if (q) {
    const digits = q.replace(/\D/g, "");
    const core = digits.replace(/^(00387|387|0)/, "");
    const any: SQL[] = [ilike(orders.customerName, likeTerm(q)), ilike(orders.city, likeTerm(q))];
    if (digits) any.push(sql`${orders.number}::text = ${digits}`);
    if (core.length >= 3) any.push(sql`${phoneCore} like ${`%${core}%`}`);
    conds.push(or(...any)!);
  }
  const where = conds.length ? and(...conds) : undefined;
  const [{ n }] = await db.select({ n: count() }).from(orders).where(where);
  const page = Math.max(1, Math.floor(opts.page));
  const ids = await db
    .select({ id: orders.id })
    .from(orders)
    .where(where)
    .orderBy(desc(orders.createdAt))
    .limit(size)
    .offset((page - 1) * size);
  return { rows: await orderRows(db, ids.map((r) => r.id)), total: n };
}

/** Counts per status, for the filter chips. */
export async function statusCounts(db: DbOrTx): Promise<Record<OrderStatus, number>> {
  const rows = await db.select({ status: orders.status, n: count() }).from(orders).groupBy(orders.status);
  const out = { nova: 0, potvrdjena: 0, poslana: 0, isporucena: 0, otkazana: 0, vracena: 0 } as Record<OrderStatus, number>;
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function getOrderDetail(db: DbOrTx, id: string) {
  if (!isUuid(id)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) return null;
  const rows = await db.select().from(orderLines).where(eq(orderLines.orderId, id)).orderBy(asc(orderLines.sort));
  const reports = await getFitReports(db, rows.map((l) => l.id));
  // `fit`: the customer's "Kako Vam stoji?" answer on the status page, if any.
  const lines = rows.map((l) => ({ ...l, fit: reports.get(l.id) ?? null }));
  const [events, exchanges] = await Promise.all([
    db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.at)),
    lines.length
      ? db
          .select()
          .from(orderExchanges)
          .where(
            inArray(
              orderExchanges.orderLineId,
              lines.map((l) => l.id),
            ),
          )
          .orderBy(asc(orderExchanges.at))
      : Promise.resolve([]),
  ]);
  return { ...order, number: `KJ-${order.number}`, lines, events, exchanges };
}
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;


type LineRow = typeof orderLines.$inferSelect;

/** The size the customer has now: the last exchange's new size, or the ordered one. */
async function currentSize(tx: DbOrTx | Tx, line: LineRow): Promise<{ size: string; length: string | null; sku: string }> {
  const [last] = await tx.select().from(orderExchanges).where(eq(orderExchanges.orderLineId, line.id)).orderBy(desc(orderExchanges.at)).limit(1);
  if (!last || !line.productId) return { size: line.size, length: line.length, sku: line.sku };
  const [v] = await tx
    .select({ sku: variants.sku })
    .from(variants)
    .where(and(eq(variants.productId, line.productId), eq(variants.colorId, line.colorId), eq(variants.size, last.toSize), last.toLength ? eq(variants.length, last.toLength) : isNull(variants.length)))
    .limit(1);
  return { size: last.toSize, length: last.toLength, sku: v?.sku ?? line.sku };
}

/**
 * Moves an order along NEXT_STATUS. Cancelling or marking returned can put the
 * pieces back on stock; both are final states, so stock is never restored twice.
 */
export async function changeStatus(db: DbOrTx, input: { orderId: string; to: OrderStatus; restock: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isUuid(input.orderId)) return { ok: false, error: "Narudžba ne postoji." };
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, input.orderId)).for("update");
    if (!order) return { ok: false as const, error: "Narudžba ne postoji." };
    if (!NEXT_STATUS[order.status].includes(input.to)) {
      return { ok: false as const, error: `Status se ne može promijeniti iz „${ORDER_STATUS_LABEL[order.status]}“ u „${ORDER_STATUS_LABEL[input.to]}“.` };
    }
    const restock = input.restock && (input.to === "otkazana" || input.to === "vracena");
    if (restock) {
      const lines = await tx.select().from(orderLines).where(eq(orderLines.orderId, order.id));
      for (const l of lines) {
        const now = await currentSize(tx, l); // after an exchange the customer returns the new size
        await tx
          .update(variants)
          .set({ stock: sql`${variants.stock} + ${l.qty}` })
          .where(eq(variants.sku, now.sku));
      }
    }
    await tx.update(orders).set({ status: input.to, updatedAt: new Date() }).where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({
      orderId: order.id,
      type: "status",
      fromStatus: order.status,
      toStatus: input.to,
      text: restock ? "Komadi su vraćeni na zalihe." : null,
    });
    return { ok: true as const };
  });
}

export async function saveAdminNote(db: DbOrTx, input: { orderId: string; text: string }) {
  if (!isUuid(input.orderId)) return;
  const text = input.text.trim().slice(0, 2000);
  await db.update(orders).set({ adminNote: text || null, updatedAt: new Date() }).where(eq(orders.id, input.orderId));
  await db.insert(orderEvents).values({ orderId: input.orderId, type: "note", text: text ? "Interna napomena je izmijenjena." : "Interna napomena je obrisana." });
}

/**
 * Records a size exchange on one order line. With `adjustStock`, one piece of the new size
 * leaves stock and the returned piece goes back.
 */
export async function recordExchange(
  db: DbOrTx,
  input: { orderLineId: string; toSize: string; toLength?: string; reason: ExchangeReason; note?: string; adjustStock: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isUuid(input.orderLineId)) return { ok: false, error: "Stavka ne postoji." };
  return db.transaction(async (tx) => {
    const [line] = await tx.select().from(orderLines).where(eq(orderLines.id, input.orderLineId)).for("update");
    if (!line || !line.productId) return { ok: false as const, error: "Stavka ne postoji ili je proizvod obrisan." };
    const toLength = input.toLength || null;
    const [target] = await tx
      .select()
      .from(variants)
      .where(
        and(
          eq(variants.productId, line.productId),
          eq(variants.colorId, line.colorId),
          eq(variants.size, input.toSize),
          toLength ? eq(variants.length, toLength) : isNull(variants.length),
        ),
      )
      .for("update");
    if (!target) return { ok: false as const, error: "Ta veličina ne postoji za ovaj model i boju." };
    const now = await currentSize(tx, line);
    if (target.sku === now.sku) return { ok: false as const, error: "Kupac već ima tu veličinu." };
    if (input.adjustStock) {
      if (target.stock < 1) return { ok: false as const, error: "Nova veličina nije na stanju." };
      await tx.update(variants).set({ stock: target.stock - 1 }).where(eq(variants.sku, target.sku));
      await tx
        .update(variants)
        .set({ stock: sql`${variants.stock} + 1` })
        .where(eq(variants.sku, now.sku));
    }
    await tx.insert(orderExchanges).values({
      orderLineId: line.id,
      fromSize: now.size,
      fromLength: now.length,
      toSize: input.toSize,
      toLength,
      reason: input.reason,
      note: input.note?.trim().slice(0, 500) || null,
      stockAdjusted: input.adjustStock,
    });
    await tx.insert(orderEvents).values({
      orderId: line.orderId,
      type: "exchange",
      text: `Zamjena ${line.productName}: W${now.size}${len(now.length)} → W${input.toSize}${len(toLength)} (${input.reason})${input.adjustStock ? ", zalihe ispravljene" : ""}.`,
    });
    return { ok: true as const };
  });
}
