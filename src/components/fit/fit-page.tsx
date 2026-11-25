"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { adviseSize, cm, easeWords, hasAnyInput, sizeBrands } from "@/lib/fit/engine";
import { CUT_LABEL, formatKM, sizeLabel } from "@/lib/format";
import { useFit } from "@/lib/store/fit-profile";
import { useHydrated } from "@/components/site/hydrate";
import { FitSteps, StepProgress, type MeasureMode, type Step } from "./fit-steps";
import { ConfidenceTicks } from "./verdict";
import { MeasureGuide } from "@/components/product/garment-drawing";
import { ProductVisual } from "@/components/product/product-visual";

/** Links from home (`/mjera?nacin=…`) open the matching step. */
const ENTRY: Record<string, { step: Step; mode?: MeasureMode; hw?: boolean }> = {
  broj: { step: 1 },
  visina: { step: 1, hw: true },
  mjere: { step: 2, mode: "sebe" },
  farmerke: { step: 2, mode: "farmerke" },
};

export function FitPage({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const fit = useFit();
  const profile = hydrated ? fit.profile : null;
  const on = Boolean(profile && hasAnyInput(profile));
  const labelBrands = useMemo(() => sizeBrands(brands, products), [brands, products]);

  const [step, setStep] = useState<Step>(1);
  const [mode, setMode] = useState<MeasureMode>("sebe");
  const [showHW, setShowHW] = useState(false);
  useEffect(() => {
    const e = ENTRY[new URLSearchParams(window.location.search).get("nacin") ?? ""];
    if (!e) return;
    setStep(e.step);
    if (e.mode) setMode(e.mode);
    if (e.hw) setShowHW(true);
  }, []);
  const toList = () => document.getElementById("po-modelu")?.scrollIntoView({ behavior: "smooth", block: "start" });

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
  const missing = firstOk && firstOk.a.status === "ok" ? firstOk.a.missing : [];

  // Group jeans by the waist size the shopper gets, so the main finding (the number differs by brand) is visible at once.
  const { groups, other } = useMemo(() => {
    const map = new Map<string, typeof rows>();
    const rest: typeof rows = [];
    for (const r of rows) {
      if (r.a.status === "ok" && r.p.sizeSystem === "WL") {
        const list = map.get(r.a.pick.size) ?? [];
        list.push(r);
        map.set(r.a.pick.size, list);
      } else rest.push(r);
    }
    const sorted = [...map.entries()].sort((x, y) => Number(x[0]) - Number(y[0]));
    return {
      groups: sorted.map(([size, list]) => ({ size, list, brands: [...new Set(list.map((r) => r.brand.name))] })),
      other: rest,
    };
  }, [rows]);
  const summary = groups.map((g) => `W${g.size} kod ${g.brands.join(", ")}`).join(" · ");
  const range = groups.length === 0 ? "" : groups.length === 1 ? `W${groups[0].size}` : `W${groups[0].size}–W${groups[groups.length - 1].size}`;
  const shortSummary = groups.length > 1 ? `Vaša veličina: ${range}, zavisi od modela` : `Vaša veličina: ${range}`;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 md:px-8 md:pt-14">
      <div className="seam grid gap-6 border-b border-ink pb-8 md:grid-cols-12">
        <h1 className="display t-page md:col-span-6">Vodič za veličine</h1>
        <p className="max-w-[56ch] text-body-sm text-ink-2 md:col-span-5 md:col-start-8 md:self-end">
          Recite nam koji broj nosite, a po želji i mjere. Uz svaki model u ponudi pokazujemo koju veličinu da uzmete. Podaci ostaju samo u ovom pregledniku.
        </p>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-12 lg:gap-16">
        <section id="vase-mjere" aria-label="Vaše mjere" className="scroll-mt-28 lg:col-span-5">
          <div className="bg-stone p-5 md:p-8 lg:sticky lg:top-28">
            {!hydrated ? (
              <div className="h-96 animate-pulse bg-white/40" aria-busy="true" />
            ) : (
              <div className="grid gap-8">
                <StepProgress step={step} onStep={setStep} />
                <FitSteps brands={labelBrands} step={step} mode={mode} onMode={setMode} showHW={showHW} onShowHW={setShowHW} guide={guide} />
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink/10 pt-5">
                  {step > 1 ? (
                    <button type="button" onClick={() => setStep((step - 1) as Step)} className="label link min-h-11 text-ink-3">
                      Nazad
                    </button>
                  ) : (
                    <span />
                  )}
                  {step < 3 ? (
                    <button type="button" onClick={() => setStep((step + 1) as Step)} className="btn btn-ink">
                      Dalje
                    </button>
                  ) : (
                    <button type="button" onClick={toList} className="btn btn-ink">
                      Pogledajte veličine po modelu
                    </button>
                  )}
                </div>
                {on && (
                  <button type="button" onClick={() => fit.reset()} className="label link justify-self-start text-ink-3">
                    Obriši moje mjere
                  </button>
                )}
              </div>
            )}
          </div>
          {hydrated && on && summary && (
            <a
              href="#po-modelu"
              aria-label={`${shortSummary}. Pogledaj po modelu`}
              className="sticky bottom-0 z-10 mt-0 flex items-center justify-between gap-4 bg-ink px-4 py-3.5 text-paper lg:hidden"
            >
              <span className="num text-body-sm leading-snug">{shortSummary}</span>
              <span className="label shrink-0">Po modelu ↓</span>
            </a>
          )}
        </section>

        <section aria-labelledby="po-modelu" className="lg:col-span-7">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-4">
            <h2 id="po-modelu" className="label">
              Vaša veličina po modelu
            </h2>
            {confidence && <ConfidenceTicks level={confidence} />}
          </div>
          {on && groups.length > 0 && (
            <div className="border-b border-rule py-5">
              <p className="heading text-[1.125rem]">
                {groups.length > 1 ? "Vaš broj nije isti kod svih brendova." : `Kod svih brendova Vam odgovara W${groups[0].size}.`}
              </p>
              <p className="num mt-1.5 hidden text-body-sm text-ink-2 lg:block">{summary}</p>
              {missing.length > 0 && (
                <p className="mt-3 max-w-[56ch] text-meta-sm text-ink-3">
                  Za sigurniju preporuku dodajte {missing.map((m) => (m === "inseam" ? "dužinu noge" : "bokove")).join(" i ")}.{" "}
                  <button
                    type="button"
                    className="link text-ink"
                    onClick={() => {
                      setStep(2);
                      document.getElementById("vase-mjere")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    Korak 2: mjere
                  </button>
                </p>
              )}
            </div>
          )}

          {!hydrated ? (
            <div className="mt-6 h-80 bg-stone" />
          ) : !on ? (
            <div className="py-20">
              <div className="grid items-center gap-8 sm:grid-cols-[auto_1fr]">
                {/* 1-2-3 beside it are the steps, so the drawing carries lines only and says what they are */}
                {guide && (
                  <figure className="grid justify-items-center gap-3">
                    <MeasureGuide
                      m={guide.m}
                      inseam={guide.inseam}
                      numbers={false}
                      label="Gdje se mjeri: struk, bokovi i dužina noge"
                      className="h-[260px] w-auto"
                    />
                    <figcaption className="max-w-[15rem] text-center text-meta-sm text-ink-3">Crvene linije: gdje se mjere struk, bokovi i dužina noge</figcaption>
                  </figure>
                )}
                <div>
                  <p className="heading text-[1.25rem]">Vaša veličina za svaki model pojavit će se ovdje</p>
                  <ol className="num mt-4 grid gap-2 text-meta text-ink-2">
                    <li><span className="mr-3 text-red">1</span>Broj koji obično nosite</li>
                    <li><span className="mr-3 text-red">2</span>Mjere, ako imate metar (neobavezno)</li>
                    <li><span className="mr-3 text-red">3</span>Kako volite da farmerke stoje</li>
                  </ol>
                  <p className="mt-4 max-w-[48ch] text-meta-sm text-ink-3">Dovoljan je broj koji nosite; mjere čine preporuku sigurnijom.</p>
                </div>
              </div>
            </div>
          ) : (
            <div aria-live="polite">
              {groups.map((g) => (
                <section key={g.size} aria-label={`W${g.size}`}>
                  <h3 className="label flex items-baseline justify-between gap-4 border-b border-ink bg-stone px-3 py-2.5">
                    <span>W{g.size}</span>
                    <span className="text-ink-3 normal-case">{g.brands.join(", ")}</span>
                  </h3>
                  <ul>{g.list.map((r) => <ResultRow key={r.p.id} {...r} />)}</ul>
                </section>
              ))}
              {other.length > 0 && (
                <section aria-label="Ostalo">
                  <h3 className="label border-b border-ink bg-stone px-3 py-2.5">Ostalo</h3>
                  <ul>{other.map((r) => <ResultRow key={r.p.id} {...r} />)}</ul>
                </section>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

type Row = { p: Product; a: ReturnType<typeof adviseSize>; brand: Brand; stock: number };

function ResultRow({ p, a, brand, stock }: Row) {
  const ok = a.status === "ok";
  const href = (ok ? `/proizvod/${p.slug}?w=${a.pick.size}${a.pick.length ? `&l=${a.pick.length}` : ""}` : `/proizvod/${p.slug}`) as never;
  const detail = ok
    ? `${p.sizeSystem === "WL" ? `struk ${cm(a.garment.waist)}, ${easeWords(a.waistEase)}` : "srednja rupa"}${a.between ? " · između dvije veličine" : ""}`
    : a.status === "no-product-data"
      ? "Mjere modela su u pripremi"
      : a.status === "out-of-range"
        ? "Nije dostupno u Vašoj veličini"
        : "";
  return (
    <li className="border-b border-rule">
      <Link href={href} className="group grid grid-cols-[3.5rem_1fr_auto] items-center gap-x-4 py-3.5 transition-colors hover:bg-stone md:px-3">
        <span className="relative block aspect-[4/5] overflow-hidden bg-plate">
          <ProductVisual product={p} sizes="56px" thumb />
        </span>
        <span className="min-w-0">
          <span className="block text-body-sm leading-snug">
            {brand.name} {p.name}
          </span>
          <span className="num block text-meta-sm text-ink-3">
            {p.cut ? CUT_LABEL[p.cut] : "Kaiš"} · {formatKM(p.price)}
          </span>
          {detail && <span className="num mt-0.5 block text-meta-sm text-ink-3">{detail}</span>}
        </span>
        <span className="num text-right">
          {ok ? (
            <>
              <span className={`block text-[1.125rem] font-light whitespace-nowrap ${stock > 0 ? "" : "text-ink-3 line-through"}`}>{sizeLabel(a.pick.size, a.pick.length, p.sizeSystem)}</span>
              <span className={`block text-caption ${stock > 0 ? "text-ok" : "text-ink-3"}`}>{stock > 0 ? (stock <= 3 ? `još ${stock}` : "na stanju") : "nije dostupno"}</span>
            </>
          ) : (
            <span className="text-ink-3">—</span>
          )}
        </span>
      </Link>
    </li>
  );
}
