import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { variants } from "@/server/db/schema";
import { requireAdmin } from "@/server/auth/current";
import { getOrderDetail, type OrderDetail } from "@/server/admin/orders";
import { customerHistory, type CustomerHistory } from "@/server/orders/customer-risk";
import { postalWarning } from "@/lib/checkout/postal";
import { NEXT_STATUS, ORDER_STATUS_LABEL, formatOrderTime } from "@/lib/admin/order-status";
import { formatKM, sizeLabel } from "@/lib/format";
import { REPORT_LABEL } from "@/lib/fit/words";
import { StatusBadge } from "@/components/admin/status-badge";
import { CopyButton, ExchangeForm, NoteForm, PhoneBlock, StatusControls, type SizeOption } from "@/components/admin/order-controls";
import { IconBack } from "@/components/icons";

export const metadata: Metadata = { title: "Narudžba" };

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <Link href={"/admin/narudzbe" as never} className="label inline-flex min-h-10 items-center gap-2 text-ink-3 hover:text-ink">
        <IconBack size={16} /> Narudžbe
      </Link>
      <Suspense fallback={<div className="mt-6 h-[60vh] bg-stone/60" aria-busy="true" />}>
        <Order params={params} />
      </Suspense>
    </div>
  );
}

async function sizeOptions(line: OrderDetail["lines"][number], current: { size: string; length: string | null }): Promise<SizeOption[]> {
  if (!line.productId) return [];
  const rows = await db
    .select({ size: variants.size, length: variants.length, stock: variants.stock })
    .from(variants)
    .where(and(eq(variants.productId, line.productId), eq(variants.colorId, line.colorId), eq(variants.active, true)))
    .orderBy(variants.sort);
  return rows
    .filter((r) => !(r.size === current.size && (r.length ?? null) === (current.length ?? null)))
    .map((r) => ({ size: r.size, ...(r.length ? { length: r.length } : {}), stock: r.stock, label: sizeLabel(r.size, r.length ?? undefined, line.sizeSystem) }));
}

async function Order({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const o = await getOrderDetail(db, id);
  if (!o) notFound();
  // Exchanges are listed oldest first; the last one for a line is the size the customer has now.
  const currentOf = (l: OrderDetail["lines"][number]) => {
    const last = o.exchanges.filter((e) => e.orderLineId === l.id).at(-1);
    return last ? { size: last.toSize, length: last.toLength } : { size: l.size, length: l.length };
  };
  const options = await Promise.all(o.lines.map((l) => sizeOptions(l, currentOf(l))));
  const now = new Date();
  const address = `${o.customerName}\n${o.address}\n${o.postal} ${o.city}\n${o.phone}`;
  const history = await customerHistory(db, o.phone, o.id);
  const postalHint = postalWarning(o.city, o.postal);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-5">
        <div>
          <h1 className="num text-[1.75rem] leading-tight font-medium tracking-[-0.025em] md:text-[2rem]">{o.number}</h1>
          <a href={`/admin/otpremnice?ids=${o.id}`} target="_blank" rel="noopener" className="label link mt-2 inline-block text-ink-2">
            Otpremnica za štampu
          </a>
          <p className="num mt-1 text-meta text-ink-3">Primljena {formatOrderTime(o.createdAt, now)}</p>
        </div>
        <StatusBadge status={o.status} />
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-10">
          <section aria-labelledby="stavke">
            <h2 id="stavke" className="text-[1.125rem] font-medium">
              Artikli
            </h2>
            <ul className="mt-3 border-t border-rule">
              {o.lines.map((l, i) => {
                const ex = o.exchanges.filter((e) => e.orderLineId === l.id);
                return (
                  <li key={l.id} className="border-b border-rule py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-[1rem]">
                          {l.brandName} {l.productName}
                        </p>
                        <p className="num mt-0.5 text-meta text-ink-2">
                          {l.colorName} · <span className="font-medium text-ink">{sizeLabel(l.size, l.length ?? undefined, l.sizeSystem)}</span> · {l.qty} kom. × {formatKM(l.unitPrice)}
                        </p>
                        <p className="num mt-0.5 text-caption text-ink-3">SKU {l.sku}</p>
                        {l.fit && (
                          <p className="mt-1 flex items-center gap-2 text-meta-sm text-ink-2">
                            <span aria-hidden="true" className={`block size-1.5 shrink-0 ${l.fit === "taman" ? "bg-ok" : "bg-red"}`} />
                            Kupac javlja: {REPORT_LABEL[l.fit].toLowerCase()}
                          </p>
                        )}
                      </div>
                      <p className="num text-[1rem]">{formatKM(l.unitPrice * l.qty)}</p>
                    </div>
                    {ex.length > 0 && (
                      <ul className="mt-3 grid gap-1 text-meta-sm text-ink-2">
                        {ex.map((e) => (
                          <li key={e.id} className="flex items-center gap-2">
                            <span aria-hidden="true" className="block size-1.5 shrink-0 bg-ink" />
                            Zamijenjeno u {sizeLabel(e.toSize, e.toLength ?? undefined, l.sizeSystem)} ({e.reason}){e.note ? `: ${e.note}` : ""}
                            {e.stockAdjusted ? " · zalihe ispravljene" : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3">
                      {options[i].length > 0 ? <ExchangeForm orderLineId={l.id} options={options[i]} /> : <span className="text-caption text-ink-3">Proizvod više ne postoji u katalogu.</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className="num mt-4 grid max-w-sm gap-1.5 text-body-sm sm:ml-auto">
              <div className="flex justify-between">
                <dt className="text-ink-2">Artikli</dt>
                <dd>{formatKM(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-2">Dostava</dt>
                <dd>{formatKM(o.shipping)}</dd>
              </div>
              <div className="mt-1 flex justify-between border-t border-ink pt-2 text-[1.125rem]">
                <dt>Ukupno, pouzećem</dt>
                <dd className="font-medium">{formatKM(o.total)}</dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="istorija">
            <h2 id="istorija" className="text-[1.125rem] font-medium">
              Istorija
            </h2>
            <ol className="mt-3 border-t border-rule">
              {o.events.map((e) => (
                <li key={e.id} className="grid grid-cols-[9rem_1fr] gap-4 border-b border-rule py-3 text-meta max-sm:grid-cols-1 max-sm:gap-0.5">
                  <span className="num text-ink-3">{formatOrderTime(e.at, now)}</span>
                  <span className="text-ink-2">
                    {e.type === "status"
                      ? e.fromStatus
                        ? `${ORDER_STATUS_LABEL[e.fromStatus]} → ${ORDER_STATUS_LABEL[e.toStatus!]}`
                        : "Narudžba primljena iz shopa"
                      : e.text}
                    {e.type === "status" && e.text ? ` · ${e.text}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="grid content-start gap-8 max-xl:order-first">
          <section aria-labelledby="kupac" className="border border-rule p-5">
            <h2 id="kupac" className="label text-ink-3">
              Kupac
            </h2>
            <p className="mt-3 text-[1.0625rem] font-medium">{o.customerName}</p>
            <p className="num mt-2 text-body-sm">
              <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`} className="link">
                {o.phone}
              </a>
            </p>
            {o.email && (
              <p className="mt-1 text-body-sm">
                <a href={`mailto:${o.email}`} className="link">
                  {o.email}
                </a>
              </p>
            )}
            <p className="mt-3 text-body-sm leading-relaxed text-ink-2">
              {o.address}
              <br />
              {o.postal} {o.city}
            </p>
            {o.note && <p className="mt-3 border-l border-ink pl-3 text-meta text-ink-2">Napomena kupca: {o.note}</p>}
            {postalHint && (
              <p className="mt-3 flex items-start gap-2 text-meta text-ink-2">
                <span aria-hidden="true" className="mt-1.5 block size-1.5 shrink-0 bg-red" />
                {postalHint}
              </p>
            )}
            <div className="mt-4">
              <CopyButton text={address} label="Kopiraj adresu za kurira" />
            </div>
            <CustomerRisk history={history} />
            <div className="mt-4">
              <PhoneBlock orderId={o.id} blocked={Boolean(history.blocked)} />
            </div>
          </section>

          <section aria-labelledby="status" className="grid gap-4">
            <h2 id="status" className="label text-ink-3">
              Status
            </h2>
            <StatusControls orderId={o.id} next={NEXT_STATUS[o.status]} />
          </section>

          <section aria-label="Napomena">
            <NoteForm orderId={o.id} note={o.adminNote ?? ""} />
          </section>
        </aside>
      </div>
    </div>
  );
}

/**
 * What this phone number did before: first-time buyers and numbers with returned or
 * cancelled orders are worth a call before the parcel goes out.
 */
function CustomerRisk({ history: h }: { history: CustomerHistory }) {
  const risky = h.returned + h.cancelled > 0 || Boolean(h.blocked);
  const parts = [
    h.delivered > 0 && `${h.delivered} isporučeno`,
    h.returned > 0 && `${h.returned} vraćeno`,
    h.cancelled > 0 && `${h.cancelled} otkazano`,
    h.open > 0 && `${h.open} u toku`,
  ].filter(Boolean);
  return (
    <div className="mt-5 border-t border-rule pt-4">
      <p className="label text-ink-3">Ovaj broj ranije</p>
      <p className="mt-2 flex items-start gap-2 text-body-sm">
        <span aria-hidden="true" className={`mt-2 block size-1.5 shrink-0 ${risky ? "bg-red" : h.previous === 0 ? "bg-ghost" : "bg-ok"}`} />
        <span>
          {h.previous === 0
            ? "Prva narudžba s ovog broja. Prije slanja je dobro nazvati."
            : `${h.previous} ${h.previous === 1 ? "narudžba" : h.previous < 5 ? "narudžbe" : "narudžbi"}: ${parts.join(", ")}.`}
          {risky && !h.blocked && h.previous > 0 && " Nazovite prije slanja."}
        </span>
      </p>
      {h.blocked && (
        <p className="mt-2 text-meta text-red">
          Broj je blokiran{h.blocked.reason ? `: ${h.blocked.reason}` : ""}. S njega se ne može naručiti preko stranice.
        </p>
      )}
    </div>
  );
}
