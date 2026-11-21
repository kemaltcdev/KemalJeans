"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { adviseSize, cm, hasAnyInput } from "@/lib/fit/engine";
import { CUT_LABEL, sizeLabel } from "@/lib/format";
import { activeProfile, useFit, type FitMethod } from "@/lib/store/fit-profile";

const FIT_METHODS = ["mjere", "farmerke", "broj", "visina"] as const satisfies readonly FitMethod[];
import { useHydrated } from "@/components/site/hydrate";
import { FitForm } from "./fit-form";
import { ConfidenceTicks } from "./verdict";
import { IconArrow } from "@/components/icons";
import { MeasureGuide } from "@/components/product/garment-drawing";

export function FitPage({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const fit = useFit();
  const profile = hydrated ? activeProfile(fit.profile, fit.method) : null;
  const on = Boolean(profile && hasAnyInput(profile));

  // A link from home (`/mjera?nacin=farmerke`) opens the advisor on that method, once the stored profile has loaded.
  const { setMethod } = fit;
  useEffect(() => {
    if (!hydrated) return;
    const m = new URLSearchParams(window.location.search).get("nacin");
    if (m && (FIT_METHODS as readonly string[]).includes(m)) setMethod(m as FitMethod);
  }, [hydrated, setMethod]);

  const rows = useMemo(() => {
    if (!profile || !on) return [];
    return products.map((p) => {
      const a = adviseSize(p, profile, brands);
      const brand = brands.find((b) => b.id === p.brandId)!;
      let stock = 0;
      if (a.status === "ok") {
        stock = p.variants
          .filter((v) => v.size === a.pick.size && (!a.pick.length || v.length === a.pick.length))
          .reduce((n, v) => n + v.stock, 0);
      }
      return { p, a, brand, stock };
    });
  }, [products, brands, profile, on]);

  const gp = products.find((p) => p.id === "moro-lino-tapered") ?? products.find((p) => p.measurements.length > 0);
  const guide = gp && { m: gp.measurements.find((m) => m.size === "32") ?? gp.measurements[0], inseam: (gp.lengths.find((l) => l.length === "32") ?? gp.lengths[0]).inseam };

  const firstOk = rows.find((r) => r.a.status === "ok");
  const confidence = firstOk && firstOk.a.status === "ok" ? firstOk.a.confidence : null;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 md:px-8 md:pt-14">
      <div className="seam grid gap-6 border-b border-ink pb-8 md:grid-cols-12">
        <h1 className="display t-page md:col-span-6">Vodič za veličine</h1>
        <p className="max-w-[56ch] text-[0.9375rem] text-ink-2 md:col-span-5 md:col-start-8 md:self-end">
          Upišite mjere jednom. Uz svaki model u ponudi prikazujemo Vašu veličinu i obrazloženje u centimetrima. Podaci ostaju samo u ovom pregledniku.
        </p>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-16">
        <section aria-label="Vaše mjere" className="lg:col-span-5">
          <div className="bg-stone p-5 md:p-8 lg:sticky lg:top-28">
            <FitForm brands={brands} compact />
            {hydrated && on && (
              <button type="button" onClick={() => fit.reset()} className="label link mt-8 text-ink-3">
                Obriši moje mjere
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="po-modelu" className="lg:col-span-7">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-4">
            <h2 id="po-modelu" className="label">
              Vaša veličina po modelu
            </h2>
            {confidence && <ConfidenceTicks level={confidence} />}
          </div>

          {!hydrated ? (
            <div className="mt-6 h-80 bg-stone" />
          ) : !on ? (
            <div className="py-20">
              <div className="grid items-center gap-8 sm:grid-cols-[auto_1fr]">
                {guide && <MeasureGuide m={guide.m} inseam={guide.inseam} className="h-[260px] w-auto" />}
                <div>
                  <p className="heading text-[1.25rem]">Preporuke će se pojaviti ovdje</p>
                  <ol className="num mt-4 grid gap-2 text-[0.875rem] text-ink-2">
                    <li><span className="mr-3 text-red">1</span>Struk, na mjestu gdje nosite farmerke</li>
                    <li><span className="mr-3 text-red">2</span>Bokovi, na najširem dijelu sjedala</li>
                    <li><span className="mr-3 text-red">3</span>Unutrašnja dužina noge, od međunožja do poda</li>
                  </ol>
                  <p className="mt-4 max-w-[48ch] text-[0.8125rem] text-ink-3">Dovoljan je obim struka; uz druge dvije mjere preporuka je preciznija.</p>
                </div>
              </div>
            </div>
          ) : (
            <ul aria-live="polite">
              {rows.map(({ p, a, brand, stock }) => (
                <li key={p.id} className="border-b border-rule">
                  <Link
                    href={
                      (a.status === "ok"
                        ? `/proizvod/${p.slug}?w=${a.pick.size}${a.pick.length ? `&l=${a.pick.length}` : ""}`
                        : `/proizvod/${p.slug}`) as never
                    }
                    className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-5 transition-colors hover:bg-stone md:grid-cols-[1.1fr_auto_1.6fr_auto] md:px-3"
                  >
                    <span>
                      <span className="block text-[0.9375rem]">
                        {brand.name} {p.name}
                      </span>
                      <span className="text-[0.75rem] text-ink-3">{p.cut ? CUT_LABEL[p.cut] : "Kaiš"}</span>
                    </span>
                    <span className="num text-right text-[1.125rem] font-light whitespace-nowrap md:text-left">
                      {a.status === "ok" ? (
                        <span className={stock > 0 ? "" : "text-ink-3 line-through"}>{sizeLabel(a.pick.size, a.pick.length, p.sizeSystem)}</span>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </span>
                    <span className="num col-span-2 text-[0.8125rem] text-ink-3 md:col-span-1">
                      {a.status === "ok"
                        ? `${p.sizeSystem === "WL" ? `struk ${cm(a.garment.waist)}, ${cm(a.waistEase, true)} slobode` : "srednja rupa"}${a.between ? " · između dvije veličine" : ""}${stock > 0 ? "" : " · nije dostupno"}`
                        : a.status === "no-product-data"
                          ? "Mjere modela su u pripremi"
                          : a.status === "out-of-range"
                            ? "Nije dostupno u Vašoj veličini"
                            : ""}
                    </span>
                    <IconArrow size={16} className="hidden text-ink-3 transition-transform group-hover:translate-x-1 md:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
