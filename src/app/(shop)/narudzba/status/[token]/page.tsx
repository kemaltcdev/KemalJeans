import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ORDER_STATUS_LABEL, formatOrderTime, type OrderStatus } from "@/lib/admin/order-status";
import { formatKM } from "@/lib/format";
import { db } from "@/server/db/client";
import { getOrderByToken } from "@/server/orders/status";
import { getSettings } from "@/server/settings";
import { FitReportForm } from "@/components/checkout/fit-report-form";

// A private link: never indexed, never cached, never sent on to other sites.
export const metadata: Metadata = { title: "Status narudžbe", robots: { index: false, follow: false }, referrer: "no-referrer" };

const STEPS: OrderStatus[] = ["nova", "potvrdjena", "poslana", "isporucena"];

const EXPLAIN: Record<OrderStatus, string> = {
  nova: "Narudžbu smo primili. Prije slanja Vas zovemo radi potvrde.",
  potvrdjena: "Narudžba je potvrđena i pakujemo je.",
  poslana: "Paket je kod kurira. Kurir Vas zove prije dostave.",
  isporucena: "Paket je isporučen. Hvala na kupovini.",
  otkazana: "Narudžba je otkazana.",
  vracena: "Narudžba je vraćena.",
};

export default function OrderStatusPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" aria-busy="true" />}>
      <StatusContent params={params} />
    </Suspense>
  );
}

async function StatusContent({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const [o, settings] = await Promise.all([getOrderByToken(db, token), getSettings()]);
  if (!o) notFound();
  const stopped = o.status === "otkazana" || o.status === "vracena";
  const reached = STEPS.indexOf(o.status);
  const askFit = o.canReportFit ? o.lines.filter((l) => l.wl) : [];

  return (
    <div className="mx-auto max-w-[720px] px-4 pt-14 md:pt-20">
      <h1 className="display t-page">Narudžba {o.number}</h1>
      <p className="num mt-3 text-body-sm text-ink-2">Naručeno {formatOrderTime(o.placedAt)}</p>

      <section aria-labelledby="stanje" className="mt-10 border-y border-ink py-6">
        <h2 id="stanje" className="label">
          Stanje: {ORDER_STATUS_LABEL[o.status]}
        </h2>
        <p className="mt-2 text-ink-2">{EXPLAIN[o.status]}</p>
        {!stopped && (
          <ol className="mt-6 grid grid-cols-4 gap-1.5" aria-label="Koraci narudžbe">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={s === o.status ? "step" : undefined}>
                <span className={`block h-[3px] ${i <= reached ? "bg-ink" : "bg-ink/15"}`} aria-hidden="true" />
                <span className={`mt-2 block text-caption ${i <= reached ? "text-ink" : "text-ink-3"}`}>{ORDER_STATUS_LABEL[s]}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ul className="mt-8 grid gap-3">
        {o.lines.map((l, i) => (
          <li key={i} className="num flex justify-between gap-4 text-body-sm">
            <span>
              {l.title}
              <span className="block text-meta-sm text-ink-3">
                {l.size} · {l.color} · {l.qty} kom.
              </span>
            </span>
            <span className="shrink-0">{formatKM(l.amount)}</span>
          </li>
        ))}
      </ul>
      {askFit.length > 0 && (
        <section aria-labelledby="kako-stoji" className="mt-10 bg-stone px-4 py-6 md:px-6">
          <h2 id="kako-stoji" className="label">
            Kako Vam stoji?
          </h2>
          <p className="mt-2 max-w-[56ch] text-meta text-ink-2">
            {o.status === "poslana" ? "Kad paket stigne i probate, javite nam kako Vam stoji. " : "Javite nam kako Vam stoji. "}
            Odgovor pomaže drugim kupcima da odmah izaberu pravu veličinu.
          </p>
          <ul className="mt-5 grid gap-6">
            {askFit.map((l) => (
              <li key={l.id}>
                <p className="num mb-3 text-body-sm">
                  {l.title} <span className="text-ink-3">· {l.size}</span>
                </p>
                <FitReportForm token={token} lineId={l.id} feel={l.feel} title={`${l.title} ${l.size}`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="num mt-6 grid gap-2 border-t border-rule pt-4 text-body-sm">
        <div className="flex justify-between">
          <dt className="text-ink-2">Dostava</dt>
          <dd>{formatKM(o.shipping)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Ukupno za plaćanje kuriru</dt>
          <dd>{formatKM(o.total)}</dd>
        </div>
      </dl>

      {settings.exchange && (
        <p className="mt-8 max-w-[56ch] text-meta text-ink-2">
          Ako veličina ne odgovara: {settings.exchange.short.charAt(0).toLowerCase() + settings.exchange.short.slice(1)}. {settings.exchange.condition}{" "}
          <Link href="/zamjena-i-povrat" className="link">
            Kako ide zamjena
          </Link>
        </p>
      )}
      <p className="mt-4 text-meta text-ink-3">
        Pitanja o narudžbi: {settings.shopInfo.phone} · {settings.shopInfo.email}
      </p>
    </div>
  );
}
