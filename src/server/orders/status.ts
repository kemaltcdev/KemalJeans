import "server-only";
import { asc, eq } from "drizzle-orm";
import type { OrderStatus } from "@/lib/admin/order-status";
import type { FitFeel } from "@/lib/fit/words";
import { sizeLabel } from "@/lib/format";
import type { DbOrTx } from "../db/client";
import { orderLines, orders } from "../db/schema";
import { FIT_REPORT_STATUSES, getFitReports } from "./fit-report";
import type { ConfirmationLine } from "./notify";

export type CustomerOrderView = {
  number: string;
  status: OrderStatus;
  placedAt: Date;
  updatedAt: Date;
  lines: (ConfirmationLine & {
    color: string;
    /** Order line id, for "Kako Vam stoji?". */
    id: string;
    /** Jeans or trousers (W/L): the only lines we ask about. */
    wl: boolean;
    /** The customer's answer so far. */
    feel: FitFeel | null;
  })[];
  /** The parcel is on its way or delivered, so the customer can say how it fits. */
  canReportFit: boolean;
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
  const reports = await getFitReports(db, rows.map((r) => r.id));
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
      id: r.id,
      wl: r.sizeSystem === "WL",
      feel: reports.get(r.id) ?? null,
    })),
    canReportFit: FIT_REPORT_STATUSES.includes(o.status),
    subtotal: o.subtotal,
    shipping: o.shipping,
    total: o.total,
    city: o.city,
  };
}
