import "server-only";
import { and, eq, ne, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { blockedPhones, orders } from "../db/schema";

/**
 * Who is ordering: earlier orders from the same phone number and whether the number is
 * blocked. Cash on delivery loses money on parcels nobody collects, so the owner sees a
 * number's history beside each new order (call first-time or risky buyers before sending),
 * and can block a number that sent a fake order or refused a parcel.
 */

/** Digits without +387 / 00387 / 0, so every way of writing a number matches. */
export const phoneCore = (phone: string) => phone.replace(/\D/g, "").replace(/^(00387|387|0)/, "");
export const phoneCoreSql = sql`regexp_replace(regexp_replace(${orders.phone}, '\\D', '', 'g'), '^(00387|387|0)', '')`;

export type CustomerHistory = {
  /** Orders from this number placed before `orderId` (all of them when no order is given). */
  previous: number;
  delivered: number;
  /** Sent but came back (not collected or returned). */
  returned: number;
  cancelled: number;
  /** Still new, confirmed or on the way. */
  open: number;
  blocked: { reason: string; at: Date } | null;
};

export async function customerHistory(db: DbOrTx, phone: string, orderId?: string): Promise<CustomerHistory> {
  const core = phoneCore(phone);
  const [c] = await db
    .select({
      previous: sql<number>`count(*)`.mapWith(Number),
      delivered: sql<number>`count(*) filter (where ${orders.status} = 'isporucena')`.mapWith(Number),
      returned: sql<number>`count(*) filter (where ${orders.status} = 'vracena')`.mapWith(Number),
      cancelled: sql<number>`count(*) filter (where ${orders.status} = 'otkazana')`.mapWith(Number),
      open: sql<number>`count(*) filter (where ${orders.status} in ('nova', 'potvrdjena', 'poslana'))`.mapWith(Number),
    })
    .from(orders)
    .where(
      and(
        sql`${phoneCoreSql} = ${core}`,
        orderId ? ne(orders.id, orderId) : undefined,
        orderId ? sql`${orders.createdAt} < (select o2.created_at from orders o2 where o2.id = ${orderId})` : undefined,
      ),
    );
  const [b] = await db.select().from(blockedPhones).where(eq(blockedPhones.phoneCore, core)).limit(1);
  return { ...c, blocked: b ? { reason: b.reason, at: b.createdAt } : null };
}

export async function isBlocked(db: DbOrTx, phone: string): Promise<boolean> {
  const [b] = await db.select({ c: blockedPhones.phoneCore }).from(blockedPhones).where(eq(blockedPhones.phoneCore, phoneCore(phone))).limit(1);
  return Boolean(b);
}

export async function blockPhone(db: DbOrTx, input: { phone: string; reason: string; orderId?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const core = phoneCore(input.phone);
  if (core.length < 6) return { ok: false, error: "Broj telefona nije prepoznat." };
  const reason = input.reason.trim().slice(0, 200);
  await db
    .insert(blockedPhones)
    .values({ phoneCore: core, reason, orderId: input.orderId ?? null })
    .onConflictDoUpdate({ target: blockedPhones.phoneCore, set: { reason, orderId: input.orderId ?? null, createdAt: new Date() } });
  return { ok: true };
}

export async function unblockPhone(db: DbOrTx, phone: string) {
  await db.delete(blockedPhones).where(eq(blockedPhones.phoneCore, phoneCore(phone)));
}

export type RiskTag = "prvi" | "rizik" | "blokiran";

/**
 * One short tag per order for the order list: "blokiran" (number blocked), "rizik" (the
 * number has returned or cancelled orders before), "prvi" (first order from the number).
 * A buyer with only good history gets no tag.
 */
export async function riskTags(db: DbOrTx, orderIds: string[]): Promise<Map<string, RiskTag>> {
  if (orderIds.length === 0) return new Map();
  // Plain SQL with explicit aliases: the same table appears twice (this order, earlier ones).
  const core = (t: string) => sql.raw(`regexp_replace(regexp_replace(${t}.phone, '\\D', '', 'g'), '^(00387|387|0)', '')`);
  const result = await db.execute<{ id: string; blocked: boolean; previous: string | number; trouble: string | number }>(sql`
    select o.id,
      exists (select 1 from blocked_phones b where b.phone_core = ${core("o")}) as blocked,
      (select count(*) from orders x where ${core("x")} = ${core("o")} and x.id <> o.id) as previous,
      (select count(*) from orders x where ${core("x")} = ${core("o")} and x.id <> o.id and x.status in ('vracena', 'otkazana')) as trouble
    from orders o
    where o.id in (${sql.join(orderIds.map((id) => sql`${id}::uuid`), sql`, `)})`);
  const rows = [...result].map((r) => ({ id: r.id, blocked: r.blocked, previous: Number(r.previous), trouble: Number(r.trouble) }));
  const out = new Map<string, RiskTag>();
  for (const r of rows) {
    if (r.blocked) out.set(r.id, "blokiran");
    else if (r.trouble > 0) out.set(r.id, "rizik");
    else if (r.previous === 0) out.set(r.id, "prvi");
  }
  return out;
}
