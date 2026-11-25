"use client";

import { useState } from "react";
import type { Product } from "@/lib/catalog/schema";
import { dec } from "@/lib/format";
import { MEASURE_LABEL } from "@/lib/fit/words";

const f = (n: number | undefined, half: boolean) =>
  n === undefined ? "—" : dec(half ? n / 2 : n);

export function MeasureTable({
  product,
  selected,
  recommended,
  onPick,
}: {
  product: Product;
  selected: string | null;
  recommended: string | null;
  onPick: (size: string) => void;
}) {
  const [flat, setFlat] = useState(false);
  if (product.sizeSystem === "BELT") {
    return (
      <p className="mt-4 text-ink-2">
        Veličina kaiša je dužina od kopče do srednje rupe. Rupe su na razmaku od 2,5 cm, po dvije na svaku stranu: kaiš od 90 cm odgovara struku od 85 do 95 cm preko farmerki.
      </p>
    );
  }
  const cols: [string, keyof Product["measurements"][number], boolean][] = [
    [MEASURE_LABEL.waist, "waist", true],
    [MEASURE_LABEL.hip, "hip", true],
    [MEASURE_LABEL.thigh, "thigh", true],
    [MEASURE_LABEL.knee, "knee", true],
    [MEASURE_LABEL.legOpening, "legOpening", true],
    [MEASURE_LABEL.frontRise, "frontRise", false],
    [MEASURE_LABEL.backRise, "backRise", false],
  ];
  return (
    <div className="mt-6">
      <div role="radiogroup" aria-label="Način mjerenja" className="mb-4 flex gap-1.5">
        <button type="button" role="radio" aria-checked={!flat} className="cell px-3 text-meta-sm" onClick={() => setFlat(false)}>
          Puni obim
        </button>
        <button type="button" role="radio" aria-checked={flat} className="cell px-3 text-meta-sm" onClick={() => setFlat(true)}>
          Položeno ravno
        </button>
      </div>
      {/* seven columns do not fit a phone: say so, the cut-off column alone does not */}
      <p className="mb-2 text-meta-sm text-ink-3 md:hidden">Povucite tabelu u stranu za ostale mjere.</p>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="num w-full min-w-[640px] border-collapse text-left text-meta">
          <caption className="sr-only">
            Mjere modela {product.name} po veličini, u centimetrima, {flat ? "ravno položeno" : "puni obim"}
          </caption>
          <thead>
            <tr className="border-b border-ink">
              {/* the size column stays put while the table scrolls sideways on phones */}
              <th scope="col" className="label sticky left-0 z-[1] bg-paper py-3 pr-3 font-semibold">W</th>
              {cols.map(([label]) => (
                <th key={label} scope="col" className="label py-3 pr-3 text-right font-semibold">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {product.measurements.map((m) => {
              const isSel = m.size === selected;
              const isRec = m.size === recommended;
              return (
                <tr
                  key={m.size}
                  onClick={() => onPick(m.size)}
                  className={`group/row cursor-pointer border-b border-rule ${isSel ? "bg-ink text-paper" : isRec ? "bg-stone" : "hover:bg-stone"}`}
                >
                  <th scope="row" className={`sticky left-0 z-[1] py-0 pr-3 font-normal ${isSel ? "bg-ink" : isRec ? "bg-stone" : "bg-paper group-hover/row:bg-stone"}`}>
                    <button type="button" className="inline-flex min-h-11 min-w-11 items-center gap-2" onClick={() => onPick(m.size)} aria-label={`Izaberi W${m.size}`}>
                      {m.size}
                      {isRec && <span className={`block size-1.5 ${isSel ? "bg-paper" : "bg-red"}`} aria-label="preporuka" />}
                    </button>
                  </th>
                  {cols.map(([label, key, halvable]) => (
                    <td key={label} className="py-2.5 pr-3 text-right">
                      {f(m[key] as number | undefined, flat && halvable)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="num mt-4 text-meta-sm text-ink-3">
        {MEASURE_LABEL.inseam}: {product.lengths.map((l) => `L${l.length} = ${dec(l.inseam)} cm`).join(" · ")}
      </p>
      <p className="mt-2 max-w-[70ch] text-meta-sm text-ink-3">
        {flat ? "Položeno ravno: širina položenog komada s kraja na kraj, kao kad svoje farmerke mjerite na stolu. " : "Puni obim: širina položenog komada puta dva. "}
        Visina sprijeda i straga: od šava u međunožju do gornje ivice pojasa.
      </p>
    </div>
  );
}
