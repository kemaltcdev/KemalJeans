"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { sizeLabel } from "@/lib/format";
import { setStockAction } from "@/app/admin/(panel)/admin-actions";
import type { StockRow } from "@/server/admin/stock";

/** All variants with inline quantity inputs; only changed rows are saved, in one go. */
export function StockTable({ rows }: { rows: StockRow[] }) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = Object.entries(draft).filter(([sku, v]) => String(rows.find((r) => r.sku === sku)?.stock) !== v);

  function save() {
    // each row carries the quantity it was edited from, so a sale meanwhile is never overwritten
    const updates = dirty.map(([sku, v]) => ({ sku, stock: v.trim() === "" ? NaN : Number(v), expected: rows.find((r) => r.sku === sku)?.stock }));
    start(async () => {
      const r = await setStockAction(updates);
      if (r.ok) {
        setDraft({});
        setMsg({ ok: true, text: `Sačuvano: ${updates.length} ${updates.length === 1 ? "varijanta" : "varijanti"}.` });
      } else setMsg({ ok: false, text: r.error });
    });
  }

  let lastProduct = "";
  return (
    <div className="pb-24">
      {rows.length === 0 ? (
        <p className="border-t border-ink py-12 text-ink-2">Nijedna varijanta ne odgovara ovom filteru.</p>
      ) : (
        <table className="w-full border-collapse text-[0.9375rem]">
          <caption className="sr-only">Zalihe po varijanti</caption>
          <thead>
            <tr className="border-y border-ink text-left text-[0.75rem] text-ink-3">
              <th className="py-2.5 font-normal">Proizvod</th>
              <th className="py-2.5 font-normal max-sm:hidden">Boja</th>
              <th className="py-2.5 font-normal">Veličina</th>
              <th className="py-2.5 text-right font-normal">Komada</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const first = r.productId !== lastProduct;
              lastProduct = r.productId;
              const value = draft[r.sku] ?? String(r.stock);
              const changed = draft[r.sku] !== undefined && draft[r.sku] !== String(r.stock);
              return (
                <tr key={r.sku} className={`border-b ${first ? "border-t border-t-rule" : ""} border-rule/60 ${changed ? "bg-stone" : ""}`}>
                  <td className="py-1.5 pr-3 align-middle">
                    {first ? (
                      <Link href={`/admin/proizvodi/${r.productId}` as never} className="hover:underline">
                        {r.name}
                        {r.status !== "published" && <span className="ml-2 text-[0.75rem] text-ink-3">({r.status === "draft" ? "nacrt" : "arhiviran"})</span>}
                      </Link>
                    ) : (
                      <span className="sr-only">{r.name}</span>
                    )}
                    <span className="block text-[0.8125rem] text-ink-3 sm:hidden">{r.color}</span>
                  </td>
                  <td className="py-1.5 pr-3 max-sm:hidden">
                    <span className="flex items-center gap-2 text-[0.875rem] text-ink-2">
                      <span aria-hidden="true" className="block size-3 shrink-0 border border-ink/20" style={{ background: r.swatch }} />
                      {r.color}
                    </span>
                  </td>
                  <td className="num py-1.5 pr-3 whitespace-nowrap">{sizeLabel(r.size, r.length ?? undefined, r.sizeSystem)}</td>
                  <td className="py-1.5 text-right">
                    <input
                      aria-label={`Komada: ${r.name}, ${r.color}, ${sizeLabel(r.size, r.length ?? undefined, r.sizeSystem)}`}
                      inputMode="numeric"
                      className={`num h-10 w-20 border bg-paper px-2 text-right outline-none focus:border-ink ${r.stock === 0 && !changed ? "border-red/40 text-red" : "border-line"}`}
                      value={value}
                      onChange={(e) => {
                        setMsg(null);
                        setDraft((d) => ({ ...d, [r.sku]: e.target.value.replace(/[^\d]/g, "").slice(0, 6) }));
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-paper/85 px-4 py-3 backdrop-blur-[18px] lg:left-60 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.875rem]" aria-live="polite">
            {pending ? "Čuvanje…" : msg ? <span className={msg.ok ? "text-ok" : "text-red"}>{msg.text}</span> : dirty.length ? `Izmijenjeno: ${dirty.length}` : <span className="text-ink-3">Upišite novu količinu i sačuvajte.</span>}
          </p>
          <div className="flex gap-3">
            {dirty.length > 0 && (
              <button type="button" className="btn btn-line" onClick={() => setDraft({})}>
                Poništi
              </button>
            )}
            <button type="button" disabled={pending || dirty.length === 0} className="btn btn-ink" onClick={save}>
              Sačuvaj izmjene
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
