"use server";

import { refresh, revalidateTag } from "next/cache";
import { after } from "next/server";
import { notifyShipped } from "@/server/orders/notify";
import { sendMail } from "@/server/mail";
import { readSettings } from "@/server/settings";
import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/admin/order-status";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { notifyRestockedAfterResponse } from "@/server/restock";
import { CATALOG_TAG } from "@/server/cache-tags";
import { changeStatus, recordExchange, saveAdminNote } from "@/server/admin/orders";
import { bulkChangeStatus } from "@/server/admin/order-tools";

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
  await requireAdmin();
  const input = StatusInput.safeParse({ orderId: form.get("orderId"), to: form.get("to"), restock: form.get("restock") === "on" });
  if (!input.success) return { ok: false, error: "Neispravan zahtjev. Osvježite stranicu i pokušajte ponovo." };
  const r = await changeStatus(db, input.data);
  if (!r.ok) return { ok: false, error: r.error };
  if (input.data.to === "poslana") shippedLater([input.data.orderId]);
  if (input.data.restock) {
    revalidateTag(CATALOG_TAG, "max");
    notifyRestockedAfterResponse();
  }
  refresh();
  return { ok: true, error: null };
}

export async function saveNoteAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const orderId = z.uuid().safeParse(form.get("orderId"));
  if (!orderId.success) return { ok: false, error: "Neispravan zahtjev." };
  await saveAdminNote(db, { orderId: orderId.data, text: String(form.get("note") ?? "") });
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
  await requireAdmin();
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
  revalidateTag(CATALOG_TAG, "max"); // fit feedback and possibly stock changed
  if (input.data.adjustStock) notifyRestockedAfterResponse();
  refresh();
  return { ok: true, error: null };
}

const BULK_TARGETS = ["potvrdjena", "poslana", "isporucena"] as const;
export type BulkState = { ok: boolean; text: string } | null;

/** Moves the ticked orders one step (Potvrđena / Poslana / Isporučena); cancelling stays per order. */
export async function bulkStatusAction(_prev: BulkState, form: FormData): Promise<BulkState> {
  await requireAdmin();
  const to = z.enum(BULK_TARGETS).safeParse(form.get("to"));
  const ids = form.getAll("ids").map(String);
  if (!to.success) return { ok: false, text: "Izaberite novi status." };
  if (ids.length === 0) return { ok: false, text: "Označite bar jednu narudžbu." };
  const r = await bulkChangeStatus(db, ids, to.data);
  if (to.data === "poslana") shippedLater(r.changedIds); // only orders that just became Poslana
  refresh();
  const done = `Promijenjeno: ${r.changed}.`;
  if (r.skipped.length === 0) return { ok: true, text: done };
  return { ok: false, text: `${done} Preskočeno: ${r.skipped.map((s) => `${s.number} (${s.reason})`).join("; ")}` };
}
