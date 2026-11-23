"use client";

import { useState } from "react";
import type { Product } from "@/lib/catalog/schema";
import { dec } from "@/lib/format";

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
        Veličina kaiša je dužina od kopče do srednje rupe. Rupe su na razmaku od 2,5 cm, po dvije sa svake strane: kaiš od 90 cm odgovara obimu od 85 do 95 cm.
      </p>
    );
  }
  const cols: [string, keyof Product["measurements"][number], boolean][] = [
    ["Struk", "waist", true],
    ["Sjedalo", "hip", true],
    ["Bedro", "thigh", true],
    ["Koljeno", "knee", true],
    ["Nogavica", "legOpening", true],
    ["Visina sprijeda", "frontRise", false],
    ["Visina straga", "backRise", false],
  ];
  return (
    <div className="mt-6">
      <div role="radiogroup" aria-label="Način mjerenja" className="mb-4 flex gap-1.5">
        <button type="button" role="radio" aria-checked={!flat} className="cell px-3 text-[0.8125rem]" onClick={() => setFlat(false)}>
          Obim
        </button>
        <button type="button" role="radio" aria-checked={flat} className="cell px-3 text-[0.8125rem]" onClick={() => setFlat(true)}>
          Ravno (pola obima)
        </button>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="num w-full min-w-[640px] border-collapse text-left text-[0.875rem]">
          <caption className="sr-only">
            Mjere modela {product.name} po veličini, u centimetrima, {flat ? "ravno položeno" : "puni obim"}
          </caption>
          <thead>
            <tr className="border-b border-ink">
              <th scope="col" className="label py-3 pr-3 font-semibold">W</th>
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
                  className={`cursor-pointer border-b border-rule ${isSel ? "bg-ink text-paper" : isRec ? "bg-stone" : "hover:bg-stone"}`}
                >
                  <th scope="row" className="py-0 pr-3 font-normal">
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
      <p className="num mt-4 text-[0.8125rem] text-ink-3">
        Unutrašnja dužina: {product.lengths.map((l) => `L${l.length} = ${dec(l.inseam)} cm`).join(" · ")}
      </p>
    </div>
  );
}
