"use client";

import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import type { Brand, Product, SizeMeasurements } from "@/lib/catalog/schema";
import { hasAnyInput, type Advice, type SizePick, type StockOutcome } from "@/lib/fit/engine";
import { CONFIDENCE_LABEL } from "@/lib/fit/words";
import { fitZones } from "@/lib/fit/zones";
import { sizeLabel } from "@/lib/format";
import { useFit } from "@/lib/store/fit-profile";
import { FitSteps, profileSummary, StepProgress, type MeasureMode, type Step } from "@/components/fit/fit-steps";
import { Verdict } from "@/components/fit/verdict";
import { IconClose } from "@/components/icons";

export type SizeSheetHandle = { open: () => void };
type View = Step | "rezultat";

/**
 * The product page's size advisor: a frosted sheet with the three steps and, at the bottom,
 * the answer so far, so the shopper always sees what the numbers mean. A shopper who already
 * entered something opens straight on the result.
 */
export function SizeSheet({
  ref,
  product,
  brand,
  brands,
  advice,
  change,
  stock,
  selected,
  onUse,
  onPickColor,
  details,
  guide,
}: {
  ref?: Ref<SizeSheetHandle>;
  product: Product;
  brand: Brand;
  /** Brands with W/L sizes, for "Kod kojeg brenda?". */
  brands: Brand[];
  advice: Advice | null;
  change?: string | null;
  stock?: StockOutcome | null;
  selected: SizePick | null;
  onUse: (pick: SizePick) => void;
  onPickColor: (colorId: string) => void;
  details?: ReactNode;
  guide?: { m: SizeMeasurements; inseam: number };
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fit = useFit();
  const [view, setView] = useState<View>(1);
  const [mode, setMode] = useState<MeasureMode>("sebe");
  const [showHW, setShowHW] = useState(false);

  useImperativeHandle(ref, () => ({
    open() {
      const p = fit.profile;
      setView(hasAnyInput(p) ? "rezultat" : 1);
      setShowHW(Boolean(p.body?.height || p.body?.weight));
      setMode(p.ownJeans?.waistFlat && !p.body?.waist ? "farmerke" : "sebe");
      dlg.current?.showModal();
    },
  }));

  const go = (v: View) => {
    setView(v);
    scroller.current?.scrollTo({ top: 0 });
  };
  const use = (p: SizePick) => {
    onUse(p);
    dlg.current?.close();
  };

  const ok = advice?.status === "ok" ? advice : null;
  const zones = ok ? fitZones(product, ok, fit.profile.preference) : [];
  const pickText = ok ? sizeLabel(ok.pick.size, ok.pick.length, product.sizeSystem) : null;
  const isSelected = Boolean(ok && selected && selected.size === ok.pick.size && (selected.length ?? "") === (ok.pick.length ?? ""));
  const summary = profileSummary(fit.profile, brands);
  const answerNote =
    advice?.status === "no-product-data"
      ? "Mjere modela su u pripremi"
      : advice?.status === "out-of-range"
        ? "Nema Vaše veličine u ovom kroju"
        : "Izaberite broj ili upišite mjeru";

  return (
    <dialog
      ref={dlg}
      aria-labelledby="savjet-naslov"
      className="glass-strong m-0 mt-auto h-[92dvh] max-h-none w-full max-w-none p-0 text-ink open:animate-[sheet-up_480ms_var(--ease-out-expo)] md:m-auto md:h-[min(860px,90dvh)] md:w-[min(680px,94vw)]"
      onClick={(e) => e.target === dlg.current && dlg.current?.close()}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-ink/10 px-5 py-4 md:px-8">
          <h2 id="savjet-naslov" className="min-w-0">
            <span className="label block text-ink-3">Vodič za veličine</span>
            <span className="mt-0.5 block truncate text-[1.0625rem]">
              {brand.name} {product.name}
            </span>
          </h2>
          <button type="button" className="-mr-2 inline-grid size-11 shrink-0 place-items-center" aria-label="Zatvori" onClick={() => dlg.current?.close()}>
            <IconClose size={20} />
          </button>
        </div>

        <div ref={scroller} className="flex-1 overflow-y-auto px-5 py-6 md:px-8">
          {view === "rezultat" ? (
            <div className="grid gap-7">
              {summary && (
                <p className="num flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-ink/10 pb-4 text-meta-sm text-ink-3">
                  <span>
                    Na osnovu: <span className="text-ink-2">{summary}</span>
                  </span>
                  <button type="button" className="link text-ink" onClick={() => go(1)}>
                    Izmijeni podatke
                  </button>
                </p>
              )}
              {advice && (
                <Verdict
                  product={product}
                  advice={advice}
                  zones={zones}
                  change={change}
                  stock={stock}
                  onUse={use}
                  onPickColor={onPickColor}
                  onImprove={() => go(2)}
                  details={details}
                />
              )}
            </div>
          ) : (
            <div className="grid gap-8">
              <StepProgress step={view} onStep={go} />
              <FitSteps brands={brands} step={view} mode={mode} onMode={setMode} showHW={showHW} onShowHW={setShowHW} guide={guide} />
            </div>
          )}
        </div>

        <div className="border-t border-ink/10 bg-paper/60 px-5 py-3 md:px-8">
          {view === "rezultat" ? (
            ok && stock?.kind === "available" ? (
              <button type="button" onClick={() => use(ok.pick)} disabled={isSelected} className="btn btn-ink w-full disabled:bg-ink/70">
                {isSelected ? `Izabrano: ${pickText}` : `Izaberi ${pickText}`}
              </button>
            ) : (
              <button type="button" onClick={() => go(1)} className="btn btn-line w-full">
                Izmijeni podatke
              </button>
            )
          ) : (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => ok && go("rezultat")}
                disabled={!ok}
                className="min-h-11 min-w-0 flex-1 text-left"
                aria-live="polite"
              >
                <span className="label block truncate text-micro text-ink-3">
                  Vaša veličina{ok ? ` · ${CONFIDENCE_LABEL[ok.confidence]}` : ""}
                </span>
                {ok ? (
                  <span className="num mt-0.5 flex items-center gap-2 text-[1.125rem] leading-tight whitespace-nowrap">
                    <span aria-hidden="true" className="block size-2 shrink-0 bg-red" />
                    {pickText}
                  </span>
                ) : (
                  <span className="mt-0.5 block truncate text-meta-sm text-ink-2">{answerNote}</span>
                )}
              </button>
              <button type="button" className="btn btn-ink shrink-0 px-5" onClick={() => go(view < 3 ? ((view + 1) as Step) : "rezultat")}>
                {view < 3 ? "Dalje" : "Pogledaj preporuku"}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
