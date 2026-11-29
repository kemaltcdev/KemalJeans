"use server";

import { refresh, revalidateTag } from "next/cache";
import { after } from "next/server";
import { notifyShipped } from "@/server/orders/notify";
import { sendMail } from "@/server/mail";
import { readSettings } from "@/server/settings";
import { z } from "zod";
import { ORDER_STATUSES, ORDER_STATUS_LABEL } from "@/lib/admin/order-status";
import { audit } from "@/server/admin/log";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { notifyRestockedAfterResponse } from "@/server/restock";
import { CATALOG_TAG } from "@/server/cache-tags";
import { changeStatus, recordExchange, saveAdminNote } from "@/server/admin/orders";
import { bulkChangeStatus } from "@/server/admin/order-tools";
import { blockPhone, unblockPhone } from "@/server/orders/customer-risk";
import { eq } from "drizzle-orm";
import { orders } from "@/server/db/schema";

export type FormState = { ok: boolean; error: string | null };

/** After the response: tell customers whose orders just became Poslana. */
function shippedLater(ids: string[]) {
  after(async () => {
    const settings = await readSettings(db);
    for (const id of ids) await notifyShipped(db, id, settings, sendMail);
  });
}

const StatusInput = z.object({
  orderId: z.uuid(),
  to: z.enum(ORDER_STATUSES),
  restock: z.boolean(),
});

export async function changeStatusAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const input = StatusInput.safeParse({ orderId: form.get("orderId"), to: form.get("to"), restock: form.get("restock") === "on" });
  if (!input.success) return { ok: false, error: "Neispravan zahtjev. Osvježite stranicu i pokušajte ponovo." };
  const r = await changeStatus(db, input.data);
  if (!r.ok) return { ok: false, error: r.error };
  await audit(admin, "status", await orderLabel(input.data.orderId), `→ ${ORDER_STATUS_LABEL[input.data.to]}${input.data.restock ? ", komadi vraćeni na zalihe" : ""}`);
  if (input.data.to === "poslana") shippedLater([input.data.orderId]);
  if (input.data.restock) {
    revalidateTag(CATALOG_TAG, "max");
    notifyRestockedAfterResponse();
  }
  refresh();
  return { ok: true, error: null };
}

export async function saveNoteAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const orderId = z.uuid().safeParse(form.get("orderId"));
  if (!orderId.success) return { ok: false, error: "Neispravan zahtjev." };
  await saveAdminNote(db, { orderId: orderId.data, text: String(form.get("note") ?? "") });
  await audit(admin, "napomena", await orderLabel(orderId.data));
  refresh();
  return { ok: true, error: null };
}

const ExchangeInput = z.object({
  orderLineId: z.uuid(),
  target: z.string().regex(/^[^|]+\|[^|]*$/, "Izaberite novu veličinu."),
  reason: z.enum(["premalo", "preveliko", "drugo"], { error: "Izaberite razlog." }),
  note: z.string().max(500, "Napomena može imati najviše 500 znakova."),
  adjustStock: z.boolean(),
});

export async function recordExchangeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const input = ExchangeInput.safeParse({
    orderLineId: form.get("orderLineId"),
    target: form.get("target") ?? "",
    reason: form.get("reason") ?? undefined,
    note: String(form.get("note") ?? ""),
    adjustStock: form.get("adjustStock") === "on",
  });
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? "Provjerite unos." };
  const [toSize, toLength] = input.data.target.split("|");
  const r = await recordExchange(db, {
    orderLineId: input.data.orderLineId,
    toSize,
    toLength: toLength || undefined,
    reason: input.data.reason,
    note: input.data.note,
    adjustStock: input.data.adjustStock,
  });
  if (!r.ok) return { ok: false, error: r.error };
  await audit(admin, "zamjena", input.data.orderLineId, `nova veličina ${toSize}${toLength ? ` L${toLength}` : ""}, razlog: ${input.data.reason}`);
  revalidateTag(CATALOG_TAG, "max"); // fit feedback and possibly stock changed
  if (input.data.adjustStock) notifyRestockedAfterResponse();
  refresh();
  return { ok: true, error: null };
}

const BULK_TARGETS = ["potvrdjena", "poslana", "isporucena"] as const;
export type BulkState = { ok: boolean; text: string } | null;

/** Moves the ticked orders one step (Potvrđena / Poslana / Isporučena); cancelling stays per order. */
export async function bulkStatusAction(_prev: BulkState, form: FormData): Promise<BulkState> {
  const admin = await requireAdmin();
  const to = z.enum(BULK_TARGETS).safeParse(form.get("to"));
  const ids = form.getAll("ids").map(String);
  if (!to.success) return { ok: false, text: "Izaberite novi status." };
  if (ids.length === 0) return { ok: false, text: "Označite bar jednu narudžbu." };
  const r = await bulkChangeStatus(db, ids, to.data);
  if (r.changed > 0) await audit(admin, "status-skupno", `${r.changed} narudžbi`, `→ ${ORDER_STATUS_LABEL[to.data]}`);
  if (to.data === "poslana") shippedLater(r.changedIds); // only orders that just became Poslana
  refresh();
  const done = `Promijenjeno: ${r.changed}.`;
  if (r.skipped.length === 0) return { ok: true, text: done };
  return { ok: false, text: `${done} Preskočeno: ${r.skipped.map((s) => `${s.number} (${s.reason})`).join("; ")}` };
}

async function orderPhone(form: FormData) {
  const orderId = z.uuid().safeParse(form.get("orderId"));
  if (!orderId.success) return null;
  const [o] = await db.select({ id: orders.id, phone: orders.phone }).from(orders).where(eq(orders.id, orderId.data)).limit(1);
  return o ?? null;
}

/** Stops online orders from this order's phone number (fake order, parcel not collected). */
export async function blockPhoneAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const o = await orderPhone(form);
  if (!o) return { ok: false, error: "Neispravan zahtjev." };
  const r = await blockPhone(db, { phone: o.phone, reason: String(form.get("reason") ?? ""), orderId: o.id });
  if (!r.ok) return { ok: false, error: r.error };
  // The order number, not the phone itself: the log stays free of customer data.
  await audit(admin, "broj-blokiran", await orderLabel(o.id), String(form.get("reason") ?? ""));
  refresh();
  return { ok: true, error: null };
}

export async function unblockPhoneAction(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const o = await orderPhone(form);
  if (!o) return { ok: false, error: "Neispravan zahtjev." };
  await unblockPhone(db, o.phone);
  await audit(admin, "broj-odblokiran", await orderLabel(o.id));
  refresh();
  return { ok: true, error: null };
}

/** "KJ-1004" for the activity log. */
async function orderLabel(id: string) {
  const [o] = await db.select({ number: orders.number }).from(orders).where(eq(orders.id, id)).limit(1);
  return o ? `KJ-${o.number}` : id;
}
