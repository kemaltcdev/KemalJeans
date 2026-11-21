"use client";

import { useState, useTransition } from "react";
import type { BrandInput } from "@/lib/admin/brand-input";
import { deleteBrandAction, saveBrandAction } from "@/app/admin/(panel)/admin-actions";

type Brand = BrandInput & { id: string; products: number };

const input = "min-h-11 w-full border border-line bg-paper px-3 text-[0.9375rem] outline-none focus:border-ink";

/** One brand as an inline form; `brand` absent means a new brand. */
export function BrandEditor({ brand, onDone }: { brand?: Brand; onDone?: () => void }) {
  const [b, setB] = useState<BrandInput>(brand ?? { name: "", origin: "", about: "", fitNote: "", labelOffsetCm: 0 });
  const [offset, setOffset] = useState(String(brand?.labelOffsetCm ?? 0));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = brand?.id ?? "nova";
  const set = (k: keyof BrandInput, v: string) => {
    setMsg(null);
    setB((s) => ({ ...s, [k]: v }));
  };

  const field = (k: "name" | "origin", label: string) => (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-${k}`} className="label text-ink-3">
        {label}
      </label>
      <input id={`${id}-${k}`} className={input} value={b[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} />
      {errors[k] && <p className="text-[0.8125rem] text-red">{errors[k]}</p>}
    </div>
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveBrandAction({ ...b, id: brand?.id, labelOffsetCm: offset.trim() === "" ? NaN : Number(offset.replace(",", ".")) });
          if (r.ok) {
            setErrors({});
            setMsg("Sačuvano.");
            if (!brand) {
              setB({ name: "", origin: "", about: "", fitNote: "", labelOffsetCm: 0 });
              setOffset("0");
              onDone?.();
            }
          } else setErrors(r.errors);
        });
      }}
    >
      <div className="grid gap-4 md:grid-cols-3">
        {field("name", "Naziv")}
        {field("origin", "Porijeklo")}
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-offset`} className="label text-ink-3">
            Odstupanje etikete (cm)
          </label>
          <input id={`${id}-offset`} inputMode="decimal" className={`${input} num`} value={offset} onChange={(e) => setOffset(e.target.value)} aria-describedby={`${id}-offset-hint`} />
          {errors.labelOffsetCm ? (
            <p className="text-[0.8125rem] text-red">{errors.labelOffsetCm}</p>
          ) : (
            <p id={`${id}-offset-hint`} className="text-[0.75rem] text-ink-3">
              Koliko je stvarni obim struka veći od broja na etiketi (W × 2,54).
            </p>
          )}
        </div>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-about`} className="label text-ink-3">
          Po čemu se razlikuje (početna stranica)
        </label>
        <input id={`${id}-about`} className={input} value={b.about} onChange={(e) => set("about", e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-fit`} className="label text-ink-3">
          Napomena o veličini (stranica proizvoda)
        </label>
        <input id={`${id}-fit`} className={input} value={b.fitNote} onChange={(e) => set("fitNote", e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn btn-ink">
          {brand ? "Sačuvaj" : "Dodaj brend"}
        </button>
        {brand &&
          (brand.products === 0 ? (
            <button
              type="button"
              disabled={pending}
              className="btn btn-line"
              onClick={() =>
                start(async () => {
                  const r = await deleteBrandAction(brand.id);
                  if (!r.ok) setMsg(r.error);
                })
              }
            >
              Obriši brend
            </button>
          ) : (
            <span className="text-[0.8125rem] text-ink-3">
              {brand.products} {brand.products === 1 ? "proizvod" : "proizvoda"}; brend se ne može obrisati dok ima proizvode.
            </span>
          ))}
        {msg && (
          <span role="status" className={`text-[0.8125rem] ${msg === "Sačuvano." ? "text-ok" : "text-red"}`}>
            {msg}
          </span>
        )}
      </div>
    </form>
  );
}
