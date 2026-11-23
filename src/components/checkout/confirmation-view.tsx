"use client";

import Link from "next/link";
import type { Brand, Product } from "@/lib/catalog/schema";
import { formatKM, sizeLabel } from "@/lib/format";
import { useCart } from "@/lib/store/cart";
import { useHydrated } from "@/components/site/hydrate";
import { GarmentDrawing } from "@/components/product/garment-drawing";
import { cm } from "@/lib/fit/engine";
import { useSettings } from "@/components/site/settings-context";

export function ConfirmationView({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const settings = useSettings();
  const order = useCart((s) => s.lastOrder);
  if (!hydrated) return <div className="min-h-[70vh]" aria-busy="true" />;
  if (!order) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 pt-14 md:px-8">
        <h1 className="display t-page">Nema narudžbe</h1>
        <p className="mt-4 text-ink-2">Ova stranica prikazuje posljednju narudžbu iz ovog preglednika.</p>
        <Link href="/" className="btn btn-ink mt-8">
          Početna stranica
        </Link>
      </div>
    );
  }
  const first = order.lines
    .map((l) => ({ l, p: products.find((x) => x.id === l.productId) }))
    .find(({ p }) => p && p.sizeSystem === "WL" && p.measurements.length > 0);
  const pair = first?.p
    ? (() => {
        const p = first.p!;
        const m = p.measurements.find((x) => x.size === first.l.size);
        const len = p.lengths.find((x) => x.length === first.l.length) ?? p.lengths[0];
        if (!m || !len) return null;
        return {
          m,
          inseam: len.inseam,
          wash: p.colors.find((c) => c.id === first.l.colorId)?.swatch,
          selvedge: p.fabric.selvedge,
          name: `${brands.find((b) => b.id === p.brandId)?.name ?? ""} ${p.name}`,
          size: sizeLabel(first.l.size, first.l.length, p.sizeSystem),
        };
      })()
    : null;

  return (
    <div className="mx-auto max-w-[720px] px-4 pt-14 md:pt-24">
      <h1 className="display t-page">Hvala na narudžbi</h1>
      <p className="num mt-3 text-[0.9375rem] text-ink-2">Broj narudžbe: {order.number}</p>
      {order.token && (
        <p className="mt-3 max-w-[56ch] text-[0.9375rem] text-ink-2">
          <Link href={`/narudzba/status/${order.token}` as never} className="link text-ink">
            Pratite status narudžbe
          </Link>
          {order.customer.email ? " (link smo poslali i na Vaš e-mail)" : ". Sačuvajte ovaj link, s njim uvijek vidite gdje je Vaša narudžba."}
        </p>
      )}
      <p className="mt-6 max-w-[56ch] text-ink-2">
        Kurir će Vas kontaktirati na broj {order.customer.phone} prije dostave na adresu {order.customer.address}, {order.customer.postal} {order.customer.city}. Iznos plaćate prilikom preuzimanja.
      </p>
      {settings.exchange && (
        <p className="mt-3 max-w-[56ch] text-ink-2">
          Ako veličina ne odgovara: {settings.exchange.short.charAt(0).toLowerCase() + settings.exchange.short.slice(1)}. {settings.exchange.condition}
        </p>
      )}
      {pair && (
        <figure className="mt-10 flex items-center gap-8 border-y border-rule py-6">
          <GarmentDrawing
            m={pair.m}
            inseam={pair.inseam}
            wash={pair.wash}
            selvedge={pair.selvedge}
            title={`Tehnički crtež naručenog para ${pair.name}`}
            className="h-[180px] w-auto shrink-0"
          />
          <figcaption className="num grid gap-1.5 text-[0.8125rem] text-ink-2">
            <span className="label text-ink">{pair.name} · {pair.size}</span>
            <span>Struk {cm(pair.m.waist)}</span>
            {pair.m.hip && <span>Sjedalo {cm(pair.m.hip)}</span>}
            {pair.m.legOpening && <span>Nogavica {cm(pair.m.legOpening)}</span>}
            <span>Unutrašnja dužina {cm(pair.inseam)}</span>
            <span className="mt-2 text-ink-3">Izmjereno na komadu iz naše ponude.</span>
          </figcaption>
        </figure>
      )}
      <div className="selvedge-edge mt-10 bg-stone p-6 md:p-8">
        <ul className="grid gap-3">
          {order.lines.map((l) => {
            const p = products.find((x) => x.id === l.productId);
            if (!p) return null;
            return (
              <li key={l.id} className="num flex justify-between gap-4 text-[0.875rem]">
                <span>
                  {brands.find((b) => b.id === p.brandId)?.name} {p.name}
                  <span className="block text-[0.75rem] text-ink-3">
                    {sizeLabel(l.size, l.length, p.sizeSystem)} · {l.qty} kom.
                  </span>
                </span>
                <span className="shrink-0">{formatKM(l.unitPrice * l.qty)}</span>
              </li>
            );
          })}
        </ul>
        <div className="num mt-5 flex items-baseline justify-between border-t border-ink/15 pt-4 text-[0.875rem]">
          <span>Ukupno, plaćanje pouzećem</span>
          <span className="text-[1.25rem]">{formatKM(order.total)}</span>
        </div>
      </div>
      <p className="mt-6 text-[0.75rem] text-ink-3">Plaćate kuriru pri preuzimanju paketa.</p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/katalog?kategorija=farmerke" className="btn btn-ink">
          Nastavi kupovinu
        </Link>
        <Link href="/mjera" className="btn btn-line">
          Vodič za veličine
        </Link>
      </div>
    </div>
  );
}
