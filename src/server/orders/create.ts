import "server-only";
import { QTY_LIMITS } from "@/lib/checkout/limits";
import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import type { z } from "zod";
import type { CheckoutSchema } from "@/lib/checkout/schema";
import type { CartLine, PlacedOrder } from "@/lib/store/cart";
import type { DB, DbOrTx } from "../db/client";
import { brands, orderEvents, orderLines, orders, productColors, products, variants } from "../db/schema";
import { readSettings } from "../settings";
import { isBlocked } from "./customer-risk";

export type CheckoutData = z.output<typeof CheckoutSchema>;

/** One cart line as the browser sends it. `unitPrice` is only used to detect a price change. */
export type OrderLineInput = {
  lineId: string;
  productId: string;
  colorId: string;
  size: string;
  length?: string;
  qty: number;
  unitPrice: number;
};

export type CreateOrderResult =
  | { ok: true; order: PlacedOrder; /** False when this key was already placed (a retry). */ fresh: boolean }
  | { ok: false; reason: "stock"; issues: { lineId: string; available: number }[] }
  | { ok: false; reason: "price"; changes: { lineId: string; unitPrice: number }[] }
  | { ok: false; reason: "shipping"; shippingKM: number }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "limit" }
  | { ok: false; reason: "quantity"; perLine: number; perOrder: number }
  /** The owner blocked this phone number (fake order, parcel not collected). */
  | { ok: false; reason: "blocked" };


/** Over the per-order limits (see QTY_LIMITS); the same pair split over two lines counts once. */
function overQuantity(lines: OrderLineInput[]) {
  const byKind = new Map<string, number>();
  for (const l of lines) {
    const k = [l.productId, l.colorId, l.size, l.length ?? ""].join("|");
    byKind.set(k, (byKind.get(k) ?? 0) + l.qty);
  }
  const total = [...byKind.values()].reduce((a, b) => a + b, 0);
  return total > QTY_LIMITS.perOrder || [...byKind.values()].some((n) => n > QTY_LIMITS.perLine);
}

/** Soft limits against fake cash-on-delivery orders that would lock stock. */
export const ORDER_LIMITS = {
  get perIpPerHour() {
    return Number(process.env.ORDER_LIMIT_PER_IP) || 5;
  },
  get openPerPhone() {
    return Number(process.env.ORDER_LIMIT_OPEN_PER_PHONE) || 3;
  },
};

const digitsCore = (phone: string) => phone.replace(/\D/g, "").replace(/^(00387|387|0)/, "");
const phoneCoreSql = sql`regexp_replace(regexp_replace(${orders.phone}, '\\D', '', 'g'), '^(00387|387|0)', '')`;

async function overLimit(db: DbOrTx, input: { clientIp?: string; phone: string }): Promise<boolean> {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  if (input.clientIp) {
    const [r] = await db.select({ n: count() }).from(orders).where(and(eq(orders.clientIp, input.clientIp), gt(orders.createdAt, hourAgo)));
    if (r.n >= ORDER_LIMITS.perIpPerHour) return true;
  }
  const core = digitsCore(input.phone);
  if (core.length >= 6) {
    const [r] = await db.select({ n: count() }).from(orders).where(and(eq(orders.status, "nova"), sql`${phoneCoreSql} = ${core}`));
    if (r.n >= ORDER_LIMITS.openPerPhone) return true;
  }
  return false;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const cartLineId = (l: { productId: string | null; colorId: string; size: string; length: string | null }) =>
  [l.productId ?? "", l.colorId, l.size, l.length ?? "-"].join("|");

/** Signals a concurrent insert with the same idempotency key; the transaction rolls back. */
class DuplicateKey extends Error {}

/**
 * Places an order: locks the variants, checks stock and current prices, then writes
 * the order, its lines (with snapshots) and decrements stock, all in one transaction.
 * Nothing is written when any line is unavailable or its price changed.
 */
export async function createOrder(
  db: DB,
  input: {
    idempotencyKey: string;
    customer: CheckoutData;
    lines: OrderLineInput[];
    /** Delivery price the shopper saw; checked like item prices. */
    shippingKM?: number;
    /** Where the order came from; used only for the spam limit. */
    clientIp?: string;
  },
): Promise<CreateOrderResult> {
  const lines = input.lines.filter((l) => l.qty > 0);
  if (lines.length === 0) return { ok: false, reason: "empty" };
  if (overQuantity(lines)) return { ok: false, reason: "quantity", ...QTY_LIMITS };

  const existing = await findByKey(db, input.idempotencyKey);
  if (existing) return { ok: true, order: existing, fresh: false };
  if (await isBlocked(db, input.customer.phone)) return { ok: false, reason: "blocked" };
  if (await overLimit(db, { clientIp: input.clientIp, phone: input.customer.phone })) return { ok: false, reason: "limit" };

  try {
    return await db.transaction(async (tx) => {
      const productIds = [...new Set(lines.map((l) => l.productId))];
      const locked = await tx
        .select({
          sku: variants.sku,
          productId: variants.productId,
          colorId: variants.colorId,
          size: variants.size,
          length: variants.length,
          stock: variants.stock,
          active: variants.active,
          status: products.status,
          price: products.price,
          name: products.name,
          sizeSystem: products.sizeSystem,
          brandId: products.brandId,
        })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(inArray(variants.productId, productIds))
        .orderBy(asc(variants.sku))
        .for("update", { of: variants });

      // A concurrent submit with the same key may have committed while we waited for the locks:
      // return that order instead of reporting its own stock decrement as "sold out".
      const placedMeanwhile = await findByKey(tx, input.idempotencyKey);
      if (placedMeanwhile) return { ok: true as const, order: placedMeanwhile, fresh: false };

      const matched = lines.map((l) => ({
        line: l,
        v: locked.find(
          (v) => v.productId === l.productId && v.colorId === l.colorId && v.size === l.size && (v.length ?? undefined) === (l.length ?? undefined) && v.active && v.status === "published",
        ),
      }));

      const wanted = new Map<string, number>();
      for (const { line, v } of matched) if (v) wanted.set(v.sku, (wanted.get(v.sku) ?? 0) + line.qty);

      const issues = matched
        .filter(({ v }) => !v || (wanted.get(v.sku) ?? 0) > v.stock)
        .map(({ line, v }) => ({ lineId: line.lineId, available: v ? v.stock : 0 }));
      if (issues.length) return { ok: false as const, reason: "stock" as const, issues };

      const changes = matched
        .filter(({ line, v }) => round2(v!.price) !== round2(line.unitPrice))
        .map(({ line, v }) => ({ lineId: line.lineId, unitPrice: round2(v!.price) }));
      if (changes.length) return { ok: false as const, reason: "price" as const, changes };

      const settings = await readSettings(tx);
      if (input.shippingKM !== undefined && round2(input.shippingKM) !== round2(settings.shippingKM)) {
        return { ok: false as const, reason: "shipping" as const, shippingKM: round2(settings.shippingKM) };
      }
      const subtotal = round2(matched.reduce((n, { line, v }) => n + v!.price * line.qty, 0));
      const shipping = round2(settings.shippingKM);
      const c = input.customer;

      const [order] = await tx
        .insert(orders)
        .values({
          idempotencyKey: input.idempotencyKey,
          customerName: c.name,
          phone: c.phone,
          email: c.email || null,
          address: c.address,
          city: c.city,
          postal: c.postal,
          note: c.note || null,
          clientIp: input.clientIp?.slice(0, 64) ?? null,
          subtotal,
          shipping,
          total: round2(subtotal + shipping),
        })
        .onConflictDoNothing({ target: orders.idempotencyKey })
        .returning();
      if (!order) throw new DuplicateKey();

      const brandRows = await tx.select({ id: brands.id, name: brands.name }).from(brands);
      const colorRows = await tx.select().from(productColors).where(inArray(productColors.productId, productIds));
      await tx.insert(orderLines).values(
        matched.map(({ line, v }, i) => ({
          orderId: order.id,
          productId: line.productId,
          sku: v!.sku,
          brandName: brandRows.find((b) => b.id === v!.brandId)?.name ?? "",
          productName: v!.name,
          sizeSystem: v!.sizeSystem,
          colorId: line.colorId,
          colorName: colorRows.find((cr) => cr.productId === line.productId && cr.colorId === line.colorId)?.name ?? line.colorId,
          size: line.size,
          length: line.length ?? null,
          unitPrice: round2(v!.price),
          qty: line.qty,
          sort: i,
        })),
      );
      for (const [sku, qty] of wanted) {
        const v = locked.find((x) => x.sku === sku)!;
        await tx.update(variants).set({ stock: v.stock - qty }).where(eq(variants.sku, sku));
      }
      await tx.insert(orderEvents).values({ orderId: order.id, type: "status", toStatus: "nova" });

      return { ok: true as const, order: await toPlacedOrder(tx, order), fresh: true };
    });
  } catch (e) {
    if (e instanceof DuplicateKey) {
      const again = await findByKey(db, input.idempotencyKey);
      if (again) return { ok: true, order: again, fresh: false };
    }
    throw e;
  }
}

async function findByKey(db: DbOrTx, key: string): Promise<PlacedOrder | null> {
  const [order] = await db.select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1);
  return order ? toPlacedOrder(db, order) : null;
}

/** The order in the shape the storefront's confirmation page keeps. */
export async function toPlacedOrder(db: DbOrTx, order: typeof orders.$inferSelect): Promise<PlacedOrder> {
  const rows = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id)).orderBy(asc(orderLines.sort));
  const lines: CartLine[] = rows.map((r) => ({
    id: cartLineId(r),
    productId: r.productId ?? "",
    colorId: r.colorId,
    size: r.size,
    ...(r.length ? { length: r.length } : {}),
    qty: r.qty,
    unitPrice: r.unitPrice,
  }));
  return {
    number: `KJ-${order.number}`,
    token: order.publicToken,
    placedAt: order.createdAt.toISOString(),
    lines,
    subtotal: order.subtotal,
    shipping: order.shipping,
    total: order.total,
    customer: {
      name: order.customerName,
      phone: order.phone,
      city: order.city,
      address: order.address,
      postal: order.postal,
      ...(order.email ? { email: order.email } : {}),
      ...(order.note ? { note: order.note } : {}),
    },
  };
}
