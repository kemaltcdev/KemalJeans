import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, type SQL } from "drizzle-orm";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/admin/order-status";
import { sizeLabel } from "@/lib/format";
import type { DbOrTx } from "../db/client";
import { orderLines, orders } from "../db/schema";
import { changeStatus } from "./orders";

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Orders with their lines, newest first, for the CSV export and packing slips. */
export async function ordersForExport(db: DbOrTx, opts: { status?: OrderStatus; from?: Date; to?: Date; ids?: string[] }) {
  const conds: SQL[] = [];
  if (opts.status) conds.push(eq(orders.status, opts.status));
  if (opts.from) conds.push(gte(orders.createdAt, opts.from));
  if (opts.to) conds.push(lt(orders.createdAt, opts.to));
  if (opts.ids) {
    const ids = opts.ids.filter(isUuid).slice(0, 200);
    if (ids.length === 0) return [];
    conds.push(inArray(orders.id, ids));
  }
  const rows = await db
    .select()
    .from(orders)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(5000);
  if (rows.length === 0) return [];
  const lines = await db
    .select()
    .from(orderLines)
    .where(
      inArray(
        orderLines.orderId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(orderLines.sort));
  return rows.map((o) => ({
    ...o,
    number: `KJ-${o.number}`,
    lines: lines
      .filter((l) => l.orderId === o.id)
      .map((l) => ({
        title: `${l.brandName} ${l.productName}`.trim(),
        size: sizeLabel(l.size, l.length ?? undefined, l.sizeSystem),
        color: l.colorName,
        qty: l.qty,
        amount: Math.round(l.unitPrice * l.qty * 100) / 100,
      })),
  }));
}
export type ExportOrder = Awaited<ReturnType<typeof ordersForExport>>[number];

const km = (n: number) => n.toFixed(2).replace(".", ",");
const day = new Intl.DateTimeFormat("bs-BA", { timeZone: "Europe/Sarajevo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** One cell: quoted when needed; a leading = + - @ is neutralised so Excel never runs it as a formula. */
function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV for Excel in BiH: UTF-8 with BOM, semicolons, comma decimals. */
export function ordersCsv(rows: ExportOrder[]): string {
  const head = ["Broj", "Datum", "Status", "Kupac", "Telefon", "E-mail", "Adresa", "Grad", "Poštanski broj", "Artikli", "Komada", "Artikli KM", "Dostava KM", "Ukupno KM", "Napomena kupca"];
  const body = rows.map((o) =>
    [
      o.number,
      day.format(o.createdAt),
      ORDER_STATUS_LABEL[o.status],
      o.customerName,
      o.phone,
      o.email,
      o.address,
      o.city,
      o.postal,
      o.lines.map((l) => `${l.title} ${l.size} ${l.color} x${l.qty}`).join(" | "),
      o.lines.reduce((n, l) => n + l.qty, 0),
      km(o.subtotal),
      km(o.shipping),
      km(o.total),
      o.note,
    ]
      .map(cell)
      .join(";"),
  );
  return "﻿" + [head.join(";"), ...body].join("\r\n") + "\r\n";
}

/** Moves several orders to one status; orders that cannot make that step are listed, not changed. */
export async function bulkChangeStatus(db: DbOrTx, ids: string[], to: OrderStatus) {
  const list = ids.filter(isUuid).slice(0, 200);
  const numbers = new Map((await db.select({ id: orders.id, n: orders.number }).from(orders).where(list.length ? inArray(orders.id, list) : undefined)).map((r) => [r.id, `KJ-${r.n}`]));
  const changedIds: string[] = [];
  const skipped: { number: string; reason: string }[] = [];
  for (const id of list) {
    // restock only matters for cancel/return, which bulk does not offer
    const r = await changeStatus(db, { orderId: id, to, restock: false });
    if (r.ok) changedIds.push(id);
    else skipped.push({ number: numbers.get(id) ?? "?", reason: r.error });
  }
  return { changed: changedIds.length, changedIds, skipped };
}
