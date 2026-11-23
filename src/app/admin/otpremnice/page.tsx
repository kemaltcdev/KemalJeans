import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatOrderTime } from "@/lib/admin/order-status";
import { formatKM } from "@/lib/format";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { ordersForExport } from "@/server/admin/order-tools";
import { readSettings } from "@/server/settings";
import { PrintButton } from "@/components/admin/print-button";

export const metadata: Metadata = { title: "Otpremnice" };

/**
 * Packing slips for one or more orders (?ids=a,b,c), one per printed page: what is in the
 * parcel, what the courier collects, and a cut-off address label for the box.
 */
export default function SlipsPage({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Slips searchParams={searchParams} />
    </Suspense>
  );
}

async function Slips({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : [sp.ids ?? ""]).flatMap((s) => s.split(",")).filter(Boolean);
  const [list, settings] = await Promise.all([ordersForExport(db, { ids }), readSettings(db)]);
  const shop = settings.shopInfo;

  return (
    <div className="mx-auto max-w-[820px] px-4 py-8 print:max-w-none print:p-0">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <Link href={"/admin/narudzbe" as never} className="label link text-ink-3">
            Narudžbe
          </Link>
          <h1 className="mt-2 text-[1.75rem] font-medium tracking-[-0.025em]">
            Otpremnice: {list.length} {list.length === 1 ? "narudžba" : "narudžbi"}
          </h1>
        </div>
        {list.length > 0 && <PrintButton />}
      </div>
      {list.length === 0 && <p className="text-ink-2">Nije izabrana nijedna narudžba.</p>}

      {[...list].reverse().map((o) => (
        <article key={o.id} className="break-after-page border border-rule p-8 not-last:mb-8 print:border-0 print:p-[12mm] print:not-last:mb-0">
          <header className="flex justify-between gap-6 border-b border-ink pb-4">
            <div className="text-[0.8125rem] leading-relaxed">
              <p className="text-[1.125rem] font-semibold tracking-[0.04em]">KEMAL JEANS</p>
              <p>{shop.legalName}</p>
              <p>{shop.address}</p>
              <p>
                {shop.phone} · {shop.email}
              </p>
            </div>
            <div className="text-right">
              <p className="label text-ink-3">Otpremnica</p>
              <p className="num text-[1.5rem] font-medium">{o.number}</p>
              <p className="num text-[0.8125rem] text-ink-2">{formatOrderTime(o.createdAt)}</p>
            </div>
          </header>

          <section className="mt-5 grid grid-cols-2 gap-6 text-[0.875rem]">
            <div>
              <p className="label text-ink-3">Kupac</p>
              <p className="mt-1 font-medium">{o.customerName}</p>
              <p>{o.address}</p>
              <p>
                {o.postal} {o.city}
              </p>
              <p className="num">{o.phone}</p>
            </div>
            {o.note && (
              <div>
                <p className="label text-ink-3">Napomena kupca</p>
                <p className="mt-1">{o.note}</p>
              </div>
            )}
          </section>

          <table className="num mt-6 w-full border-collapse text-[0.875rem]">
            <thead>
              <tr className="border-b border-ink text-left text-[0.75rem] text-ink-3">
                <th className="py-2 font-normal">Artikal</th>
                <th className="py-2 font-normal">Veličina</th>
                <th className="py-2 font-normal">Boja</th>
                <th className="py-2 text-right font-normal">Kom.</th>
                <th className="py-2 text-right font-normal">Iznos</th>
                <th className="py-2 text-right font-normal">Spakovano</th>
              </tr>
            </thead>
            <tbody>
              {o.lines.map((l, i) => (
                <tr key={i} className="border-b border-rule">
                  <td className="py-2">{l.title}</td>
                  <td className="py-2">{l.size}</td>
                  <td className="py-2">{l.color}</td>
                  <td className="py-2 text-right">{l.qty}</td>
                  <td className="py-2 text-right">{formatKM(l.amount)}</td>
                  <td className="py-2 text-right">
                    <span aria-hidden="true" className="inline-block size-3.5 border border-ink" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="num mt-4 ml-auto grid w-64 gap-1 text-[0.875rem]">
            <div className="flex justify-between">
              <dt>Artikli</dt>
              <dd>{formatKM(o.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Dostava</dt>
              <dd>{formatKM(o.shipping)}</dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-ink pt-2 text-[1rem] font-semibold">
              <dt>Naplata pouzećem</dt>
              <dd>{formatKM(o.total)}</dd>
            </div>
          </dl>
          {settings.exchange && (
            <p className="mt-6 text-[0.8125rem] text-ink-2">
              {settings.exchange.short}. {settings.exchange.condition} Pitanja: {shop.phone}.
            </p>
          )}

          {/* cut along the line and stick on the parcel */}
          <section aria-label="Naljepnica za paket" className="mt-10 border-t-2 border-dashed border-ink-3 pt-6">
            <div className="grid grid-cols-[1fr_auto] gap-6 border-2 border-ink p-5">
              <div>
                <p className="label text-ink-3">Primalac</p>
                <p className="mt-1 text-[1.375rem] leading-tight font-semibold">{o.customerName}</p>
                <p className="text-[1.125rem]">{o.address}</p>
                <p className="text-[1.125rem] font-semibold">
                  {o.postal} {o.city}
                </p>
                <p className="num mt-1 text-[1.125rem]">{o.phone}</p>
              </div>
              <div className="text-right">
                <p className="label text-ink-3">Otkupnina</p>
                <p className="num text-[1.375rem] font-semibold">{formatKM(o.total)}</p>
                <p className="num mt-3 text-[0.875rem]">{o.number}</p>
                <p className="mt-3 text-[0.75rem] text-ink-3">Pošiljalac: KEMAL JEANS, {shop.phone}</p>
              </div>
            </div>
          </section>
        </article>
      ))}
    </div>
  );
}
