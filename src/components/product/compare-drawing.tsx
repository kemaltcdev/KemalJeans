"use client";

import { useMemo, useState } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { CUT_LABEL, dec } from "@/lib/format";
import { MEASURE_LABEL } from "@/lib/fit/words";
import { GarmentDrawing } from "./garment-drawing";

const fmt = (n: number) => dec(n);

/**
 * This model (filled) against another model (red dashed outline) in the same
 * label size, one scale. Every difference is labeled in centimetres.
 */
export function CompareDrawing({
  product,
  others,
  brands,
  size,
  wash,
  body,
}: {
  product: Product;
  others: Product[];
  brands: Brand[];
  size: string;
  wash: string;
  body?: { waist?: number; hip?: number };
}) {
  const [otherId, setOtherId] = useState(others[0]?.id ?? "");
  const other = others.find((o) => o.id === otherId) ?? others[0];
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name ?? "";

  const here = product.measurements.find((m) => m.size === size) ?? product.measurements[0];
  const there = other.measurements.find((m) => m.size === size);
  const lenHere = product.lengths.find((l) => l.length === "32") ?? product.lengths[0];
  const lenThere = other.lengths.find((l) => l.length === "32") ?? other.lengths[0];

  const rows = useMemo(() => {
    if (!there) return [];
    const keys: [string, keyof typeof here][] = [
      [MEASURE_LABEL.waist, "waist"],
      [MEASURE_LABEL.hip, "hip"],
      [MEASURE_LABEL.thigh, "thigh"],
      [MEASURE_LABEL.knee, "knee"],
      [MEASURE_LABEL.legOpening, "legOpening"],
      [MEASURE_LABEL.frontRise, "frontRise"],
    ];
    return keys
      .map(([label, k]) => {
        const a = here[k] as number | undefined;
        const b = there[k] as number | undefined;
        return a !== undefined && b !== undefined ? { label, a, b, d: a - b } : null;
      })
      .filter((x): x is { label: string; a: number; b: number; d: number } => x !== null);
  }, [here, there]);

  return (
    <div className="mt-6 grid gap-8 md:grid-cols-12">
      <div className="md:col-span-5">
        <label className="field">
          <span className="text-meta-sm text-ink-3">Uporedite sa modelom</span>
          <select className="field-input" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {brandName(o.brandId)} {o.name}
                {o.cut ? ` · ${CUT_LABEL[o.cut]}` : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="num mt-4 text-meta-sm text-ink-2">
          Oba modela u veličini W{size}. Ispunjeno: {product.name}. Isprekidana linija: {other.name}.
        </p>
        {there ? (
          <table className="num mt-8 w-full border-collapse text-meta">
            <caption className="sr-only">Razlika u centimetrima, W{size}</caption>
            <thead>
              <tr className="border-b border-ink text-left">
                <th scope="col" className="label py-2 font-semibold">Mjera</th>
                <th scope="col" className="label py-2 font-semibold text-right">{product.name}</th>
                <th scope="col" className="label py-2 font-semibold text-right">{other.name}</th>
                <th scope="col" className="label py-2 font-semibold text-right">Razlika</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-rule">
                  <th scope="row" className="py-2.5 text-left font-normal">{r.label}</th>
                  <td className="py-2 text-right">{fmt(r.a)}</td>
                  <td className="py-2 text-right">{fmt(r.b)}</td>
                  <td className={`py-2.5 text-right ${Math.abs(r.d) >= 0.5 ? "text-red" : "text-ink-3"}`}>
                    {Math.abs(r.d) < 0.1 ? "isto" : `${r.d > 0 ? "+" : "−"}${fmt(Math.abs(r.d))}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-6 text-ink-2">{other.name} nije dostupan u veličini W{size}.</p>
        )}
      </div>
      <div className="flex aspect-[4/5] items-center justify-center bg-stone p-6 md:col-span-7 md:aspect-auto md:min-h-[600px]">
        <GarmentDrawing
          key={`${product.id}-${other.id}-${size}`}
          m={here}
          inseam={lenHere.inseam}
          wash={wash}
          title={`${product.name} u odnosu na ${other.name}, W${size}`}
          compare={there ? { m: there, inseam: lenThere.inseam, label: other.name } : undefined}
          body={body}
          className="h-full max-h-[620px] w-auto max-w-full"
        />
      </div>
    </div>
  );
}
