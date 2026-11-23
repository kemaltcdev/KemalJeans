import "server-only";
import { asc, eq } from "drizzle-orm";
import type { OrderStatus } from "@/lib/admin/order-status";
import { sizeLabel } from "@/lib/format";
import type { DbOrTx } from "../db/client";
import { orderLines, orders } from "../db/schema";
import type { ConfirmationLine } from "./notify";

export type CustomerOrderView = {
  number: string;
  status: OrderStatus;
  placedAt: Date;
  updatedAt: Date;
  lines: (ConfirmationLine & { color: string })[];
  subtotal: number;
  shipping: number;
  total: number;
  city: string;
};

const TOKEN = /^[0-9a-f]{64}$/;

/**
 * The customer's view of one order, found by the secret token from the e-mail or the
 * confirmation page. Shows no phone or street address, so a leaked link reveals little.
 */
export async function getOrderByToken(db: DbOrTx, token: string): Promise<CustomerOrderView | null> {
  if (!TOKEN.test(token)) return null;
  const [o] = await db.select().from(orders).where(eq(orders.publicToken, token)).limit(1);
  if (!o) return null;
  const rows = await db.select().from(orderLines).where(eq(orderLines.orderId, o.id)).orderBy(asc(orderLines.sort));
  return {
    number: `KJ-${o.number}`,
    status: o.status,
    placedAt: o.createdAt,
    updatedAt: o.updatedAt,
    lines: rows.map((r) => ({
      title: `${r.brandName} ${r.productName}`.trim(),
      size: sizeLabel(r.size, r.length ?? undefined, r.sizeSystem),
      color: r.colorName,
      qty: r.qty,
      amount: Math.round(r.unitPrice * r.qty * 100) / 100,
    })),
    subtotal: o.subtotal,
    shipping: o.shipping,
    total: o.total,
    city: o.city,
  };
}
