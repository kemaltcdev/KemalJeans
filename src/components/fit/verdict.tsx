"use client";

import Link from "next/link";
import type { Product } from "@/lib/catalog/schema";
import type { Advice, Confidence, Reason, SizePick, StockOutcome } from "@/lib/fit/engine";
import { sizeLabel } from "@/lib/format";
import { IconCheck, IconInfo, IconWarn } from "@/components/icons";
import { MeasureGuide } from "@/components/product/garment-drawing";

const CONF: Record<Confidence, { ticks: number; text: string }> = {
  visoka: { ticks: 3, text: "Visoka pouzdanost" },
  srednja: { ticks: 2, text: "Srednja pouzdanost" },
  niska: { ticks: 1, text: "Okvirna procjena" },
};

export function ConfidenceTicks({ level }: { level: Confidence }) {
  const c = CONF[level];
  return (
    <span className="inline-flex items-center gap-2.5 text-[0.8125rem] text-ink-2">
      <span aria-hidden="true" className="inline-flex gap-[3px]">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`block h-[3px] w-4 ${i <= c.ticks ? "bg-ink" : "bg-ink/15"}`} />
        ))}
      </span>
      {c.text}
    </span>
  );
}

export function ReasonList({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="grid gap-3">
      {reasons.map((r) => (
        <li key={r.key} className="flex gap-3 text-[0.875rem] leading-relaxed text-ink-2">
          <span className={`mt-[3px] shrink-0 ${r.tone === "warn" ? "text-red" : r.tone === "ok" ? "text-ink" : "text-ink-3"}`}>
            {r.tone === "ok" ? <IconCheck size={15} /> : r.tone === "warn" ? <IconWarn size={15} /> : <IconInfo size={15} />}
          </span>
          <span className="num">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function Verdict({
  product,
  advice,
  change,
  stock,
  onUse,
  onPickColor,
  onAskMore,
  selected,
}: {
  product: Product;
  advice: Advice;
  change?: string | null;
  stock?: StockOutcome | null;
  onUse?: (pick: SizePick) => void;
  onPickColor?: (colorId: string) => void;
  onAskMore?: () => void;
  selected?: SizePick | null;
}) {
  if (advice.status === "no-profile") {
    const m = product.measurements.find((x) => x.size === "32") ?? product.measurements[0];
    const len = product.lengths.find((l) => l.length === "32") ?? product.lengths[0];
    return (
      <div className="grid gap-6">
        <p className="text-[0.9375rem] text-ink-2">
          Upišite barem obim struka. Preporuka za model {product.name} pojavit će se ovdje, s obrazloženjem u centimetrima.
        </p>
        {m && len && product.sizeSystem === "WL" && (
          <figure className="flex items-center gap-6 bg-white/45 p-4">
            <MeasureGuide m={m} inseam={len.inseam} className="h-[200px] w-auto shrink-0" />
            <figcaption className="grid gap-2 text-[0.8125rem] text-ink-2">
              <span className="label text-ink">Gdje mjeriti</span>
              <span><span className="num mr-2 text-red">1</span>Struk, gdje nosite farmerke</span>
              <span><span className="num mr-2 text-red">2</span>Bokovi, najširi dio sjedala</span>
              <span><span className="num mr-2 text-red">3</span>Unutrašnja dužina, od međunožja do poda</span>
            </figcaption>
          </figure>
        )}
      </div>
    );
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
        <Link href="/katalog?kategorija=farmerke&moja=1" className="label link justify-self-start">
          Modeli dostupni u mojoj veličini
        </Link>
      </div>
    );
  }

  const sys = product.sizeSystem;
  const pickText = sizeLabel(advice.pick.size, advice.pick.length, sys);
  const isSelected = selected && selected.size === advice.pick.size && (selected.length ?? "") === (advice.pick.length ?? "");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2" role="status" aria-label={`Preporučena veličina ${pickText}`}>
        <span className="label text-ink-3">{advice.confidence === "niska" ? "Vjerovatna veličina" : "Preporučena veličina"}</span>
        <span key={pickText} className="num rise-in flex items-center gap-3 text-[2.5rem] leading-none font-light">
          <span aria-hidden="true" className="block size-2 bg-red" />
          {pickText}
        </span>
        <ConfidenceTicks level={advice.confidence} />
      </div>

      {advice.between && advice.alternate && (
        <p className="border-y border-ink/10 py-3 text-[0.875rem] text-ink-2">
          Nalazite se između dvije veličine. {advice.alternate.why}{" "}
          {onUse && (
            <button type="button" className="link text-ink" onClick={() => onUse(advice.alternate!)}>
              Izaberi {sizeLabel(advice.alternate.size, advice.alternate.length, sys)}
            </button>
          )}
        </p>
      )}

      {change && <p className="bg-ink/[0.04] px-4 py-3 text-[0.875rem] leading-relaxed text-ink-2">{change}</p>}

      <ReasonList reasons={advice.reasons.filter((r) => r.key !== "choice")} />

      {advice.confidence === "niska" && onAskMore && (
        <button type="button" onClick={onAskMore} className="label link justify-self-start">
          Dodajte obim struka za pouzdanu preporuku
        </button>
      )}

      {stock?.kind === "unavailable" && (
        <div className="grid gap-2 border-t border-ink/10 pt-4 text-[0.875rem]">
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
            <p key={`${n.size}-${n.length}`} className="text-ink-2">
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

      {onUse && stock?.kind === "available" && (
        <button type="button" onClick={() => onUse(advice.pick)} disabled={Boolean(isSelected)} className="btn btn-ink justify-self-start disabled:bg-ink/70">
          {isSelected ? (
            <>
              <IconCheck size={16} /> Izabrano: {pickText}
            </>
          ) : (
            <>Izaberi {pickText}</>
          )}
        </button>
      )}
    </div>
  );
}
