"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Product } from "@/lib/catalog/schema";
import type { Advice, Confidence, Reason, SizePick, StockOutcome } from "@/lib/fit/engine";
import { CONFIDENCE_LABEL } from "@/lib/fit/words";
import type { Zone } from "@/lib/fit/zones";
import { sizeLabel } from "@/lib/format";
import { IconCheck, IconInfo, IconWarn } from "@/components/icons";

const TICKS: Record<Confidence, number> = { visoka: 3, srednja: 2, niska: 1 };

export function ConfidenceTicks({ level }: { level: Confidence }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-meta-sm text-ink-2">
      <span aria-hidden="true" className="inline-flex gap-[3px]">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`block h-[3px] w-4 ${i <= TICKS[level] ? "bg-ink" : "bg-ink/15"}`} />
        ))}
      </span>
      {CONFIDENCE_LABEL[level]}
    </span>
  );
}

export function ReasonList({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="grid gap-3">
      {reasons.map((r) => (
        <li key={r.key} className="flex gap-3 text-meta leading-relaxed text-ink-2">
          <span className={`mt-[3px] shrink-0 ${r.tone === "warn" ? "text-red" : r.tone === "ok" ? "text-ink" : "text-ink-3"}`}>
            {r.tone === "ok" ? <IconCheck size={15} /> : r.tone === "warn" ? <IconWarn size={15} /> : <IconInfo size={15} />}
          </span>
          <span className="num">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** One zone on a tight-to-loose line: where this size sits on the shopper. */
export function FitScale({ zone, hemCm }: { zone: Zone; hemCm?: number }) {
  // Red only where the size is a problem: tight anywhere, or a waist too loose (it needs a belt).
  const warn = zone.pos < -0.66 || (zone.key === "waist" && zone.pos > 0.66);
  const left = `${((zone.pos + 1) / 2) * 100}%`;
  const word = zone.key === "length" && zone.word === "dugo" && hemCm ? `dugo, skratiti oko ${hemCm} cm` : zone.word;
  return (
    <li className="grid grid-cols-[4.75rem_1fr] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[5.5rem_1fr_9rem]">
      <span className="label text-ink-2">{zone.label}</span>
      <span aria-hidden="true" className="relative block h-7">
        <span className="absolute inset-x-0 top-3 h-px bg-ink/25" />
        <span className="absolute top-[9px] left-1/2 h-[9px] w-px bg-ink/40" />
        <span className="absolute top-[11px] left-0 h-[5px] w-px bg-ink/25" />
        <span className="absolute top-[11px] right-0 h-[5px] w-px bg-ink/25" />
        <span
          className={`absolute top-[7px] block size-[11px] -translate-x-1/2 transition-[left] duration-500 ease-[var(--ease-out-expo)] ${
            zone.estimated ? "border border-ink bg-paper" : warn ? "bg-red" : "bg-ink"
          }`}
          style={{ left }}
        />
        <span className="absolute top-[18px] left-0 text-caption-sm text-ink-3">{zone.ends[0]}</span>
        <span className="absolute top-[18px] left-1/2 -translate-x-1/2 text-caption-sm text-ink-3">Taman</span>
        <span className="absolute top-[18px] right-0 text-caption-sm text-ink-3">{zone.ends[1]}</span>
      </span>
      <span className={`col-start-2 text-meta sm:col-start-3 sm:text-right ${warn && !zone.estimated ? "text-red" : "text-ink"}`}>
        <span className="sr-only">{zone.label}: </span>
        {word}
        {zone.estimated && <span className="text-ink-3"> (procjena)</span>}
      </span>
    </li>
  );
}

export function Verdict({
  product,
  advice,
  zones = [],
  change,
  stock,
  onUse,
  onPickColor,
  onImprove,
  details,
}: {
  product: Product;
  advice: Advice;
  zones?: Zone[];
  change?: string | null;
  stock?: StockOutcome | null;
  onUse?: (pick: SizePick) => void;
  onPickColor?: (colorId: string) => void;
  /** Open the measuring step, when more data would make the advice surer. */
  onImprove?: () => void;
  /** Extra content inside "Zašto ova veličina?" (the drawing with the shopper's marks). */
  details?: ReactNode;
}) {
  if (advice.status === "no-profile") {
    return <p className="text-body-sm text-ink-2">Izaberite broj koji obično nosite ili upišite mjeru. Preporuka za model {product.name} pojavit će se ovdje.</p>;
  }
  if (advice.status === "no-product-data") {
    return (
      <div className="grid gap-4">
        <p className="heading text-[1.25rem]">Mjere ovog modela su u pripremi</p>
        <ReasonList reasons={advice.reasons} />
      </div>
    );
  }
  if (advice.status === "out-of-range") {
    return (
      <div className="grid gap-4">
        <p className="heading text-[1.25rem]">Ovaj kroj nije dostupan u Vašoj veličini</p>
        <ReasonList reasons={advice.reasons} />
        <Link href="/farmerke?moja=1" className="label link justify-self-start">
          Modeli dostupni u mojoj veličini
        </Link>
      </div>
    );
  }

  const sys = product.sizeSystem;
  const pickText = sizeLabel(advice.pick.size, advice.pick.length, sys);
  const choice = advice.reasons.find((r) => r.key === "choice");
  const shown = zones.filter((z) => z.key === "waist" || z.key === "length" || !z.estimated || z.word === "usko");
  const improve =
    advice.missing.length > 0 || advice.confidence === "niska"
      ? advice.missing.length > 0
        ? `Dodajte ${advice.missing.map((m) => (m === "inseam" ? "dužinu noge" : "bokove")).join(" i ")}`
        : "Dodajte mjeru struka"
      : null;

  return (
    <div className="grid gap-7">
      <div className="grid gap-2" role="status" aria-label={`Preporučena veličina ${pickText}`}>
        <span className="label text-ink-3">{advice.confidence === "niska" ? "Vjerovatno Vaša veličina" : "Vaša veličina"}</span>
        <span key={pickText} className="num rise-in flex items-center gap-3 text-[2.75rem] leading-none font-light tracking-[-0.02em]">
          <span aria-hidden="true" className="block size-2.5 bg-red" />
          {pickText}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ConfidenceTicks level={advice.confidence} />
          {improve && onImprove && (
            <button type="button" onClick={onImprove} className="link text-meta-sm text-ink">
              {improve} za veću sigurnost
            </button>
          )}
        </span>
      </div>

      {advice.between && advice.alternate && (
        <div>
          <p className="label text-ink-3">Između dvije veličine</p>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {[advice.pick, advice.alternate]
              .slice()
              .sort((a, b) => Number(a.size) - Number(b.size))
              .map((p, i) => {
                const rec = p.size === advice.pick.size;
                const text = sizeLabel(p.size, p.length, sys);
                return (
                  <button
                    key={p.size}
                    type="button"
                    onClick={() => onUse?.(p)}
                    disabled={!onUse}
                    className={`grid min-h-20 content-center gap-1.5 border px-4 py-3 text-left transition-colors ${
                      rec ? "border-ink bg-paper shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line bg-paper/60 hover:border-ink"
                    }`}
                  >
                    <span className={`label text-micro ${rec ? "text-red" : "text-ink-3"}`}>{rec ? "Preporuka" : "Druga opcija"}</span>
                    <span className="num text-[1.25rem] leading-none whitespace-nowrap">{text}</span>
                    <span className="text-meta-sm text-ink-3">{i === 0 ? "Uže" : "Komotnije"}</span>
                  </button>
                );
              })}
          </div>
          {choice && <p className="num mt-3 text-meta-sm leading-relaxed text-ink-2">{choice.text}</p>}
        </div>
      )}

      {shown.length > 0 && (
        <div>
          <p className="label text-ink-3">Kako će stajati</p>
          <ul className="mt-1 divide-y divide-ink/10 border-y border-ink/10">
            {shown.map((z) => (
              <FitScale key={z.key} zone={z} hemCm={advice.hemCm} />
            ))}
          </ul>
        </div>
      )}

      {change && <p className="num bg-ink/[0.04] px-4 py-3 text-meta leading-relaxed text-ink-2">{change}</p>}

      {stock?.kind === "unavailable" && (
        <div className="grid gap-2 border-t border-ink/10 pt-4 text-meta">
          <p className="flex items-center gap-2">
            <span aria-hidden="true" className="block size-1.5 bg-red" />
            {pickText} trenutno nije dostupna u ovoj boji.
          </p>
          {stock.otherColors.length > 0 && (
            <p className="text-ink-2">
              Dostupno u boji:{" "}
              {stock.otherColors.map((c, i) => (
                <span key={c.colorId}>
                  {i > 0 && ", "}
                  {onPickColor ? (
                    <button type="button" className="link text-ink" onClick={() => onPickColor(c.colorId)}>
                      {c.name}
                    </button>
                  ) : (
                    c.name
                  )}
                </span>
              ))}
            </p>
          )}
          {stock.nearby.map((n) => (
            <p key={`${n.size}-${n.length}`} className="num text-ink-2">
              {onUse ? (
                <button type="button" className="link text-ink" onClick={() => onUse(n)}>
                  {sizeLabel(n.size, n.length, sys)}
                </button>
              ) : (
                <span className="text-ink">{sizeLabel(n.size, n.length, sys)}</span>
              )}{" "}
              je dostupna. {n.note}
            </p>
          ))}
          {stock.otherColors.length === 0 && stock.nearby.length === 0 && (
            <p className="text-ink-2">Trenutno nema bliske zamjene. Pogledajte sličan kroj drugog brenda.</p>
          )}
        </div>
      )}

      <details className="group border-t border-ink/10">
        <summary className="label flex min-h-12 cursor-pointer list-none items-center justify-between">
          Zašto ova veličina?
          <span aria-hidden="true" className="text-[1.125rem] leading-none font-light transition-transform duration-300 group-open:rotate-45">
            +
          </span>
        </summary>
        <div className="grid gap-6 pb-2">
          <ReasonList reasons={advice.reasons.filter((r) => r.key !== "choice")} />
          {details}
        </div>
      </details>
    </div>
  );
}
