import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { dashboard } from "@/server/admin/dashboard";
import { listWaiting } from "@/server/stock-alerts";
import { errorSummary } from "@/server/errors";
import { mailStatus } from "@/server/mail";
import { readSettings } from "@/server/settings";
import { formatKM, sizeLabel } from "@/lib/format";
import { formatOrderTime } from "@/lib/admin/order-status";
import { StatusBadge } from "@/components/admin/status-badge";
import { PageHead } from "@/components/admin/page-head";

export const metadata: Metadata = { title: "Pregled" };

const LOW_STOCK_SHOWN = 12;

export default function AdminHome() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Pregled" />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  await requireAdmin();
  const now = new Date();
  const [d, waiting, errors, settings] = await Promise.all([dashboard(db, now), listWaiting(db, 10), errorSummary(db, now), readSettings(db)]);
  const mail = mailStatus();
  const setup = [
    ...(mail.ok ? [] : [mail.problem]),
    ...(settings.notifyEmail ? [] : ["U Podešavanjima nije upisan e-mail za obavijesti, pa ne dobijate poruku o novoj narudžbi ni o greškama."]),
  ];

  const stats = [
    { label: "Nove narudžbe", value: String(d.newOrders), href: "/admin/narudzbe?status=nova", attention: d.newOrders > 0 },
    { label: "Narudžbe danas", value: String(d.ordersToday) },
    { label: "Promet, zadnjih 7 dana", value: formatKM(d.revenueWeek), note: "bez otkazanih i vraćenih" },
    { label: "Varijante pri kraju", value: String(d.lowStock.length), href: "/admin/zalihe?filter=malo", note: "0–2 komada" },
  ];

  return (
    <div className="mt-8 grid gap-12">
      {setup.length > 0 && (
        <section aria-labelledby="podesiti" className="border border-ink p-4">
          <h2 id="podesiti" className="flex items-center gap-2 text-[1rem] font-medium">
            <span aria-hidden="true" className="block size-1.5 bg-red" />
            Treba podesiti
          </h2>
          <ul className="mt-2 grid gap-1.5 text-[0.875rem] text-ink-2">
            {setup.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}
      <dl className="grid grid-cols-2 border-t border-ink xl:grid-cols-4">
        {stats.map((s) => {
          const body = (
            <>
              <dt className="flex items-center gap-2 text-[0.8125rem] text-ink-3">
                {s.attention && <span aria-hidden="true" className="block size-1.5 bg-red" />}
                {s.label}
              </dt>
              <dd className="num mt-2 text-[1.75rem] leading-none font-light tracking-[-0.02em] md:text-[2.25rem]">{s.value}</dd>
              {s.note && <dd className="mt-2 text-[0.75rem] text-ink-3">{s.note}</dd>}
            </>
          );
          return (
            <div key={s.label} className="border-b border-rule [&:nth-child(odd)]:border-r xl:border-r xl:last:border-r-0">
              {s.href ? (
                <Link href={s.href as never} className="block h-full px-4 py-5 transition-colors hover:bg-stone md:px-5">
                  {body}
                </Link>
              ) : (
                <div className="px-4 py-5 md:px-5">{body}</div>
              )}
            </div>
          );
        })}
      </dl>

      <div className="grid gap-12 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="zadnje">
          <div className="flex items-end justify-between gap-4 border-b border-ink pb-3">
            <h2 id="zadnje" className="text-[1.125rem] font-medium">
              Zadnje narudžbe
            </h2>
            <Link href={"/admin/narudzbe" as never} className="label link">
              Sve narudžbe
            </Link>
          </div>
          {d.recent.length === 0 ? (
            <p className="py-8 text-[0.9375rem] text-ink-2">Još nema narudžbi. Kad kupac pošalje narudžbu iz shopa, pojavit će se ovdje kao „Nova“.</p>
          ) : (
            <ul>
              {d.recent.map((o) => (
                <li key={o.id} className="border-b border-rule">
                  <Link
                    href={`/admin/narudzbe/${o.id}` as never}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-1 py-3.5 transition-colors hover:bg-stone sm:grid-cols-[6rem_1fr_auto_auto]"
                  >
                    <span className="num text-[0.9375rem] font-medium">{o.number}</span>
                    <span className="num col-start-2 row-start-1 justify-self-end text-[0.9375rem] sm:col-start-auto sm:row-start-auto sm:justify-self-auto">
                      {formatKM(o.total)}
                    </span>
                    <span className="min-w-0 truncate text-[0.875rem] text-ink-2 sm:order-first sm:hidden">
                      {o.customerName}, {o.city}
                    </span>
                    <span className="hidden min-w-0 truncate text-[0.875rem] text-ink-2 sm:block">
                      {o.customerName}, {o.city} · {o.items} kom. · {formatOrderTime(o.createdAt, now)}
                    </span>
                    <span className="justify-self-end">
                      <StatusBadge status={o.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid content-start gap-12">
        {errors.last24h > 0 && (
          <section aria-labelledby="greske" className="border border-red/40 p-4">
            <h2 id="greske" className="flex items-center gap-2 text-[1.125rem] font-medium">
              <span aria-hidden="true" className="block size-1.5 bg-red" />
              Greške na stranici: {errors.last24h} u zadnja 24 sata
            </h2>
            <p className="mt-1 text-[0.8125rem] text-ink-3">Kupci su na ovim adresama vidjeli poruku o grešci. Ako se ponavlja, javite programeru i pošaljite ovu listu.</p>
            <ul className="mt-3 grid gap-2">
              {errors.recent.map((e) => (
                <li key={e.id} className="num text-[0.8125rem]">
                  <span className="text-ink-3">{formatOrderTime(e.at, now)}</span> · {e.path ?? "?"} · <span className="text-ink-2">{e.message.slice(0, 140)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {waiting.length > 0 && (
          <section aria-labelledby="cekaju">
            <div className="flex items-end justify-between gap-4 border-b border-ink pb-3">
              <h2 id="cekaju" className="text-[1.125rem] font-medium">
                Kupci čekaju
              </h2>
              <span className="text-[0.8125rem] text-ink-3">traže obavijest kad stigne</span>
            </div>
            <ul>
              {waiting.map((w) => (
                <li key={`${w.productId}|${w.colorId}|${w.size}|${w.length ?? ""}`} className="border-b border-rule">
                  <Link href={`/admin/proizvodi/${w.productId}` as never} className="flex items-center justify-between gap-4 px-1 py-3 transition-colors hover:bg-stone">
                    <span className="min-w-0 truncate text-[0.9375rem]">{w.label}</span>
                    <span className="num shrink-0 text-[0.875rem]">
                      {w.waiting} {w.waiting === 1 ? "kupac" : "kupaca"}
                      {w.stock > 0 && <span className="block text-[0.75rem] text-ok">na stanju, šaljemo</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="zalihe-malo">
          <div className="flex items-end justify-between gap-4 border-b border-ink pb-3">
            <h2 id="zalihe-malo" className="text-[1.125rem] font-medium">
              Pri kraju zaliha
            </h2>
            <Link href={"/admin/zalihe?filter=malo" as never} className="label link">
              Zalihe
            </Link>
          </div>
          {d.lowStock.length === 0 ? (
            <p className="py-8 text-[0.9375rem] text-ink-2">Sve objavljene varijante imaju 3 ili više komada.</p>
          ) : (
            <ul>
              {d.lowStock.slice(0, LOW_STOCK_SHOWN).map((v) => (
                <li key={v.sku} className="border-b border-rule">
                  <Link href={`/admin/proizvodi/${v.productId}` as never} className="flex items-center justify-between gap-4 px-1 py-3 transition-colors hover:bg-stone">
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem]">{v.name}</span>
                      <span className="num text-[0.8125rem] text-ink-3">
                        {v.color} · {sizeLabel(v.size, v.length)}
                      </span>
                    </span>
                    <span className={`num shrink-0 text-[1rem] ${v.stock === 0 ? "text-red" : ""}`}>{v.stock === 0 ? "nema" : `${v.stock} kom.`}</span>
                  </Link>
                </li>
              ))}
              {d.lowStock.length > LOW_STOCK_SHOWN && (
                <li className="pt-4">
                  <Link href={"/admin/zalihe?filter=malo" as never} className="link text-[0.875rem]">
                    Još {d.lowStock.length - LOW_STOCK_SHOWN} varijanti u Zalihama
                  </Link>
                </li>
              )}
            </ul>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mt-8 grid gap-12" aria-busy="true">
      <div className="grid grid-cols-2 gap-px border-t border-ink xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 bg-stone/60" />
        ))}
      </div>
      <div className="h-64 bg-stone/60" />
    </div>
  );
}
