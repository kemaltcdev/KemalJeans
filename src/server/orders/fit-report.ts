import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { OrderStatus } from "@/lib/admin/order-status";
import type { FitFeel } from "@/lib/fit/words";
import type { DbOrTx } from "../db/client";
import { fitReports, orderLines, orders } from "../db/schema";

/** The customer can say how it fits once the parcel is on its way. */
export const FIT_REPORT_STATUSES: readonly OrderStatus[] = ["poslana", "isporucena"];

const Input = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/),
  lineId: z.uuid(),
  feel: z.enum(["usko", "taman", "siroko"]),
});

/**
 * "Kako Vam stoji?": one answer per order line, found through the order's secret status
 * token (so only the buyer can answer), changeable until they are happy with it.
 */
export async function saveFitReport(
  db: DbOrTx,
  input: { token: string; lineId: string; feel: FitFeel },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Odgovor nije prepoznat." };
  const { token, lineId, feel } = parsed.data;

  const [order] = await db.select({ id: orders.id, status: orders.status }).from(orders).where(eq(orders.publicToken, token)).limit(1);
  if (!order) return { ok: false, error: "Narudžba ne postoji." };
  if (!FIT_REPORT_STATUSES.includes(order.status)) return { ok: false, error: "Kako stoji možete javiti kad paket krene prema Vama." };

  const [line] = await db
    .select({ sizeSystem: orderLines.sizeSystem })
    .from(orderLines)
    .where(and(eq(orderLines.id, lineId), eq(orderLines.orderId, order.id)))
    .limit(1);
  if (!line) return { ok: false, error: "Stavka ne postoji u ovoj narudžbi." };
  if (line.sizeSystem !== "WL") return { ok: false, error: "Za ovaj artikal ne pitamo za veličinu." };

  await db
    .insert(fitReports)
    .values({ orderLineId: lineId, feel })
    .onConflictDoUpdate({ target: fitReports.orderLineId, set: { feel, at: new Date() } });
  return { ok: true };
}

/** The answers given for these order lines, by line id. */
export async function getFitReports(db: DbOrTx, lineIds: string[]): Promise<Map<string, FitFeel>> {
  if (lineIds.length === 0) return new Map();
  const rows = await db.select({ lineId: fitReports.orderLineId, feel: fitReports.feel }).from(fitReports).where(inArray(fitReports.orderLineId, lineIds));
  return new Map(rows.map((r) => [r.lineId, r.feel]));
}
