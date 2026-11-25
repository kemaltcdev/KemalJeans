import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listOrders, PAGE_SIZE, statusCounts } from "@/server/admin/orders";
import { riskTags, type RiskTag } from "@/server/orders/customer-risk";
import { ORDER_STATUSES, ORDER_STATUS_LABEL, formatOrderTime, type OrderStatus } from "@/lib/admin/order-status";
import { formatKM } from "@/lib/format";
import { PageHead } from "@/components/admin/page-head";
import { StatusBadge } from "@/components/admin/status-badge";
import { IconSearch } from "@/components/icons";
import { BulkOrders } from "@/components/admin/bulk-orders";

export const metadata: Metadata = { title: "Narudžbe" };

type Search = { status?: string; q?: string; strana?: string };

export default function OrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead
        title="Narudžbe"
        actions={
          <a href="/admin/narudzbe/izvoz" className="btn btn-line min-h-10 px-4" download>
            Izvoz u Excel (CSV)
          </a>
        }
      />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function href(s: Search) {
  const p = new URLSearchParams();
  if (s.status) p.set("status", s.status);
  if (s.q) p.set("q", s.q);
  if (s.strana && s.strana !== "1") p.set("strana", s.strana);
  const qs = p.toString();
  return (`/admin/narudzbe${qs ? `?${qs}` : ""}`) as never;
}

async function Orders({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = (ORDER_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as OrderStatus) : undefined;
  const q = (sp.q ?? "").slice(0, 80);
  const page = Math.max(1, Number(sp.strana) || 1);
  const [{ rows, total }, counts] = await Promise.all([listOrders(db, { status, q, page }), statusCounts(db)]);
  // Only orders still to be sent need the warning: that is when a call can save a parcel.
  const tags = await riskTags(db, rows.filter((r) => r.status === "nova" || r.status === "potvrdjena").map((r) => r.id));
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const now = new Date();

  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <nav aria-label="Status" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {[{ key: undefined, label: "Sve", n: all }, ...ORDER_STATUSES.map((s) => ({ key: s, label: ORDER_STATUS_LABEL[s], n: counts[s] }))].map((c) => {
            const on = c.key === status;
            return (
              <Link
                key={c.label}
                href={href({ status: c.key, q })}
                aria-current={on ? "page" : undefined}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 border px-3 text-meta transition-colors ${
                  on ? "border-ink bg-ink text-paper" : "border-rule hover:border-ink"
                }`}
              >
                {c.label}
                <span className={`num ${on ? "text-paper/70" : "text-ink-3"}`}>{c.n}</span>
              </Link>
            );
          })}
        </nav>
        <form role="search" className="flex items-center gap-2 border-b border-ink-3 xl:w-80" action="/admin/narudzbe">
          {status && <input type="hidden" name="status" value={status} />}
          <IconSearch size={16} className="shrink-0 text-ink-3" />
          <label htmlFor="q" className="sr-only">
            Pretraga narudžbi
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Broj, ime, telefon ili grad" className="min-h-11 w-full bg-transparent text-body-sm outline-none placeholder:text-ink-3" />
        </form>
      </div>

      {rows.length === 0 ? (
        <div className="border-t border-ink py-12">
          <p className="text-[1rem]">{q || status ? "Nijedna narudžba ne odgovara ovom filteru." : "Još nema narudžbi."}</p>
          <p className="mt-2 text-meta text-ink-3">
            {q || status ? (
              <Link href={href({})} className="link">
                Prikaži sve narudžbe
              </Link>
            ) : (
              "Kad kupac pošalje narudžbu iz shopa, pojavit će se ovdje kao „Nova“."
            )}
          </p>
        </div>
      ) : (
        <BulkOrders>
          <div className="hidden grid-cols-[2rem_7rem_minmax(0,1.6fr)_minmax(0,1fr)_5rem_8rem_8rem] gap-4 border-y border-rule py-2.5 text-caption text-ink-3 lg:grid">
            <span>
              <span className="sr-only">Označi</span>
            </span>
            <span>Broj</span>
            <span>Kupac</span>
            <span>Vrijeme</span>
            <span className="text-right">Komada</span>
            <span className="text-right">Iznos</span>
            <span className="text-right">Status</span>
          </div>
          <ul>
            {rows.map((o) => (
              <li key={o.id} className="flex items-center gap-3 border-b border-rule lg:gap-4">
                <label className="grid size-8 shrink-0 cursor-pointer place-items-center">
                  <span className="sr-only">Označi {o.number}</span>
                  <input type="checkbox" name="ids" value={o.id} className="size-4 accent-[var(--color-ink)]" />
                </label>
                <Link
                  href={`/admin/narudzbe/${o.id}` as never}
                  className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3.5 transition-colors hover:bg-stone lg:grid-cols-[7rem_minmax(0,1.6fr)_minmax(0,1fr)_5rem_8rem_8rem] lg:items-center"
                >
                  <span className="num font-medium">{o.number}</span>
                  <span className="min-w-0 truncate text-ink-2 max-lg:col-start-1 max-lg:row-start-2">
                    {o.customerName}, {o.city}
                    {tags.get(o.id) && <RiskBadge tag={tags.get(o.id)!} />}
                  </span>
                  <span className="num text-meta text-ink-3 max-lg:hidden">{formatOrderTime(o.createdAt, now)}</span>
                  <span className="num text-right text-body-sm max-lg:hidden">{o.items}</span>
                  <span className="num text-right text-body-sm max-lg:col-start-2 max-lg:row-start-1 max-lg:justify-self-end">{formatKM(o.total)}</span>
                  <span className="justify-self-end max-lg:col-start-2 max-lg:row-start-2">
                    <StatusBadge status={o.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label="Stranice" className="flex items-center justify-between gap-4 py-5 text-meta">
              {page > 1 ? (
                <Link href={href({ status, q, strana: String(page - 1) })} className="link">
                  Novije
                </Link>
              ) : (
                <span />
              )}
              <span className="num text-ink-3">
                Strana {page} od {pages} · {total} narudžbi
              </span>
              {page < pages ? (
                <Link href={href({ status, q, strana: String(page + 1) })} className="link">
                  Starije
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </BulkOrders>
      )}
    </div>
  );
}

const RISK_TEXT: Record<RiskTag, string> = { prvi: "prvi put", rizik: "ranije vraćeno/otkazano", blokiran: "blokiran broj" };

/** Next to the customer: first-time buyer, a number with trouble before, or a blocked number. */
function RiskBadge({ tag }: { tag: RiskTag }) {
  return (
    <span className={`ml-2 inline-flex items-center gap-1.5 text-caption ${tag === "prvi" ? "text-ink-3" : "text-red"}`}>
      <span aria-hidden="true" className={`block size-1.5 ${tag === "prvi" ? "bg-ghost" : "bg-red"}`} />
      {RISK_TEXT[tag]}
    </span>
  );
}
