"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Color as ColorSchema, cutIds, type Fabric, type SizeMeasurements } from "@/lib/catalog/schema";
import { variantSku, type ProductInput } from "@/lib/admin/product-input";
import { CUT_LABEL, RISE_LABEL } from "@/lib/format";
import { STRETCH_LABEL } from "@/lib/fit/engine";
import { removeProductAction, saveProductAction } from "@/app/admin/(panel)/proizvodi/actions";
import type { SaveResult } from "@/server/admin/products";
import { IconClose, IconMinus } from "@/components/icons";
import { ImagesEditor, UploadButton } from "./images";
import { slugify } from "@/lib/admin/slug";

type Brand = { id: string; name: string };
type Removal = Extract<SaveResult, { reason: "needs_confirm" }>["removals"][number];

const FAMILY: Record<ProductInput["colors"][number]["family"], string> = {
  "tamno-plava": "Tamno plava",
  "srednje-plava": "Srednje plava",
  "svijetlo-plava": "Svijetlo plava",
  crna: "Crna",
  siva: "Siva",
  bez: "Bež",
  smeda: "Smeđa",
  maslinasta: "Maslinasta",
};
const MEASURES: [keyof SizeMeasurements, string][] = [
  ["waist", "Struk"],
  ["hip", "Sjedalo"],
  ["thigh", "Bedro"],
  ["knee", "Koljeno"],
  ["legOpening", "Nogavica"],
  ["frontRise", "Visina sprijeda"],
  ["backRise", "Visina straga"],
];

const num = (v: string) => (v.trim() === "" ? undefined : Number(v.replace(",", ".")));

function Field({ label, error, hint, children, id }: { label: string; error?: string; hint?: string; children: React.ReactNode; id: string }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="label text-ink-3">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-[0.75rem] text-ink-3">{hint}</p>}
      {error && (
        <p role="alert" className="text-[0.8125rem] text-red">
          {error}
        </p>
      )}
    </div>
  );
}

const inputCls = "min-h-11 w-full border border-line bg-paper px-3 text-[0.9375rem] outline-none focus:border-ink aria-[invalid=true]:border-red";

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-ink pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[1.125rem] font-medium">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ProductForm({ initial, brands, isNew }: { initial: ProductInput; brands: Brand[]; isNew: boolean }) {
  const router = useRouter();
  const [p, setP] = useState<ProductInput>(initial);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [removals, setRemovals] = useState<Removal[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => {
    setSaved(false);
    setP((s) => ({ ...s, [k]: v }));
  };
  const setFabric = <K extends keyof Fabric>(k: K, v: Fabric[K]) => set("fabric", { ...p.fabric, [k]: v });
  const isWL = p.sizeSystem === "WL";
  const err = (k: string) => errors[k];

  // Stock as the form last saw it (baseline) plus only the cells the owner changed. Saving sends
  // just the changes with the value they were based on, so a sale meanwhile is never overwritten.
  const keyOf = (colorId: string, size: string, length?: string | null) => `${colorId}|${size}|${length ?? ""}`;
  const baseline = useMemo(() => new Map(p.stock.map((s) => [keyOf(s.colorId, s.size, s.length), s.stock])), [p.stock]);
  const changed = useMemo(() => new Map(p.stockChanges.map((c) => [keyOf(c.colorId, c.size, c.length), c.next])), [p.stockChanges]);
  const stockMap = useMemo(() => new Map([...baseline, ...changed]), [baseline, changed]);
  const setStock = (colorId: string, size: string, length: string | undefined, next: number) => {
    const key = keyOf(colorId, size, length);
    const expected = baseline.has(key) ? baseline.get(key)! : null;
    const rest = p.stockChanges.filter((c) => keyOf(c.colorId, c.size, c.length) !== key);
    set("stockChanges", expected === next ? rest : [...rest, { colorId, size, ...(length ? { length } : {}), expected, next }]);
  };

  function submit(confirm: boolean) {
    start(async () => {
      const r = await saveProductAction(p, confirm);
      if (r.ok) {
        setErrors({});
        setRemovals(null);
        setSaved(true);
        // The saved cells are the new baseline for the next edit.
        setP((s) => {
          const applied = new Map(s.stockChanges.map((c) => [keyOf(c.colorId, c.size, c.length), c]));
          const kept = s.stock.filter((x) => !applied.has(keyOf(x.colorId, x.size, x.length)));
          return { ...s, stock: [...kept, ...s.stockChanges.map(({ expected: _e, next, ...c }) => ({ ...c, stock: next }))], stockChanges: [] };
        });
        if (isNew) router.replace(`/admin/proizvodi/${r.id}` as never);
      } else if (r.reason === "needs_confirm") {
        setRemovals(r.removals);
      } else {
        setErrors(r.errors);
        requestAnimationFrame(() => document.querySelector<HTMLElement>("[role=alert]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
      }
    });
  }

  const errorCount = Object.keys(errors).length;

  return (
    <form
      className="grid gap-10 pb-28"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      noValidate
    >
      {/* ---------- basics ---------- */}
      <Section title="Osnovno">
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="name" label="Naziv modela" error={err("name")}>
            <input
              id="name"
              className={inputCls}
              aria-invalid={!!err("name")}
              value={p.name}
              onChange={(e) => {
                set("name", e.target.value);
                if (!slugTouched) set("slug", slugify(`${p.brandId} ${e.target.value} ${p.cut ?? ""}`));
              }}
            />
          </Field>
          <Field id="slug" label="Adresa u shopu" error={err("slug")} hint={`kemaljeans.ba/proizvod/${p.slug || "…"}`}>
            <input
              id="slug"
              className={inputCls}
              aria-invalid={!!err("slug")}
              value={p.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value);
              }}
            />
          </Field>
          <Field id="brand" label="Brend" error={err("brandId")}>
            <select id="brand" className={inputCls} value={p.brandId} onChange={(e) => set("brandId", e.target.value)}>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="category" label="Kategorija">
            <select
              id="category"
              className={inputCls}
              value={p.category}
              onChange={(e) => {
                const c = e.target.value as ProductInput["category"];
                set("category", c);
                if (c === "kaisevi") {
                  setP((s) => ({ ...s, category: c, sizeSystem: "BELT", lengths: [], cut: null, rise: null }));
                } else if (p.sizeSystem === "BELT") setP((s) => ({ ...s, category: c, sizeSystem: "WL" }));
              }}
            >
              <option value="farmerke">Farmerke</option>
              <option value="pantalone">Pantalone</option>
              <option value="kaisevi">Kaiševi</option>
            </select>
          </Field>
          {isWL && (
            <>
              <Field id="cut" label="Kroj">
                <select id="cut" className={inputCls} value={p.cut ?? ""} onChange={(e) => set("cut", (e.target.value || null) as ProductInput["cut"])}>
                  <option value="">Bez kroja</option>
                  {cutIds.map((c) => (
                    <option key={c} value={c}>
                      {CUT_LABEL[c]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="rise" label="Visina struka">
                <select id="rise" className={inputCls} value={p.rise ?? ""} onChange={(e) => set("rise", (e.target.value || null) as ProductInput["rise"])}>
                  <option value="">Nije navedeno</option>
                  {Object.entries(RISE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <div className="md:col-span-2">
            <Field id="tagline" label="Kratki opis (na kartici)" error={err("tagline")}>
              <input id="tagline" className={inputCls} value={p.tagline} onChange={(e) => set("tagline", e.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field id="description" label="Opis" error={err("description")}>
              <textarea id="description" rows={4} className={`${inputCls} py-2.5`} value={p.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
          </div>
        </div>
      </Section>

      {/* ---------- price & visibility ---------- */}
      <Section title="Cijena i objava">
        <div className="grid gap-5 md:grid-cols-4">
          <Field id="price" label="Cijena (KM)" error={err("price")}>
            <input id="price" inputMode="decimal" className={`${inputCls} num`} aria-invalid={!!err("price")} value={Number.isNaN(p.price) ? "" : String(p.price)} onChange={(e) => set("price", num(e.target.value) ?? NaN)} />
          </Field>
          <Field id="compare" label="Stara cijena (akcija)" error={err("compareAtPrice")} hint="Prazno = nije na akciji.">
            <input id="compare" inputMode="decimal" className={`${inputCls} num`} value={p.compareAtPrice ?? ""} onChange={(e) => set("compareAtPrice", num(e.target.value) ?? null)} />
          </Field>
          <Field id="status" label="Status">
            <select id="status" className={inputCls} value={p.status} onChange={(e) => set("status", e.target.value as ProductInput["status"])}>
              <option value="published">Objavljen (vidljiv u shopu)</option>
              <option value="draft">Nacrt (skriven)</option>
              <option value="archived">Arhiviran (skriven)</option>
            </select>
          </Field>
          <label className="flex items-center gap-3 self-end pb-3 text-[0.9375rem]">
            <input type="checkbox" checked={p.isNew} onChange={(e) => set("isNew", e.target.checked)} className="size-4 accent-ink" />
            Oznaka „Novo“
          </label>
        </div>
      </Section>

      {/* ---------- fabric ---------- */}
      <Section title="Tkanina">
        <div className="grid gap-5 md:grid-cols-4">
          <div className="grid gap-2 md:col-span-2">
            <span className="label text-ink-3">Sastav</span>
            {p.fabric.composition.map((c, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2">
                <input aria-label={`Vlakno ${i + 1}`} className={inputCls} value={c.fiber} onChange={(e) => setFabric("composition", p.fabric.composition.map((x, j) => (j === i ? { ...x, fiber: e.target.value } : x)))} />
                <input aria-label={`Udio vlakna ${i + 1} u %`} inputMode="decimal" className={`${inputCls} num`} value={c.pct} onChange={(e) => setFabric("composition", p.fabric.composition.map((x, j) => (j === i ? { ...x, pct: num(e.target.value) ?? 0 } : x)))} />
                <button type="button" aria-label="Ukloni vlakno" className="inline-grid size-11 place-items-center border border-line hover:border-ink" onClick={() => setFabric("composition", p.fabric.composition.filter((_, j) => j !== i))}>
                  <IconMinus size={16} />
                </button>
              </div>
            ))}
            <button type="button" className="label link justify-self-start" onClick={() => setFabric("composition", [...p.fabric.composition, { fiber: "", pct: 0 }])}>
              Dodaj vlakno
            </button>
            {err("fabric.composition") && <p className="text-[0.8125rem] text-red">{err("fabric.composition")}</p>}
          </div>
          <Field id="stretch" label="Rastezljivost">
            <select id="stretch" className={inputCls} value={p.fabric.stretch} onChange={(e) => setFabric("stretch", e.target.value as Fabric["stretch"])}>
              {Object.entries(STRETCH_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="oz" label="Težina (oz)" hint="Prazno za ne-denim.">
            <input id="oz" inputMode="decimal" className={`${inputCls} num`} value={p.fabric.weightOz ?? ""} onChange={(e) => setFabric("weightOz", num(e.target.value))} />
          </Field>
          <Field id="relax" label="Popusti u struku (cm)" hint="Rigid pamuk obično 1–2." error={err("fabric.relaxCm")}>
            <input id="relax" inputMode="decimal" className={`${inputCls} num`} value={p.fabric.relaxCm} onChange={(e) => setFabric("relaxCm", num(e.target.value) ?? 0)} />
          </Field>
          <div className="flex flex-wrap items-end gap-5 pb-3 md:col-span-3">
            <label className="flex items-center gap-3 text-[0.9375rem]">
              <input type="checkbox" checked={p.fabric.sanforized} onChange={(e) => setFabric("sanforized", e.target.checked)} className="size-4 accent-ink" />
              Sanforizirano
            </label>
            <label className="flex items-center gap-3 text-[0.9375rem]">
              <input type="checkbox" checked={!!p.fabric.selvedge} onChange={(e) => setFabric("selvedge", e.target.checked)} className="size-4 accent-ink" />
              Selvedge
            </label>
          </div>
          <div className="md:col-span-2">
            <Field id="fnote" label="Napomena o tkanini">
              <input id="fnote" className={inputCls} value={p.fabric.note ?? ""} onChange={(e) => setFabric("note", e.target.value || undefined)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field id="care" label="Održavanje">
              <input id="care" className={inputCls} value={p.care ?? ""} onChange={(e) => set("care", e.target.value || null)} />
            </Field>
          </div>
        </div>
      </Section>

      {/* ---------- colours ---------- */}
      <Section title="Boje" aside={err("colors") && <p className="text-[0.8125rem] text-red">{err("colors")}</p>}>
        <div className="grid gap-2">
          {p.colors.map((c, i) => (
            <div key={i} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] gap-2 sm:grid-cols-[3rem_minmax(0,1fr)_12rem_auto]">
              <input
                type="color"
                aria-label={`Ton boje ${c.name || i + 1}`}
                className="h-11 w-12 cursor-pointer border border-line bg-paper p-1"
                value={c.swatch}
                onChange={(e) => set("colors", p.colors.map((x, j) => (j === i ? { ...x, swatch: e.target.value } : x)))}
              />
              <input
                aria-label={`Naziv boje ${i + 1}`}
                className={inputCls}
                value={c.name}
                onChange={(e) =>
                  set(
                    "colors",
                    p.colors.map((x, j) => (j === i ? { ...x, name: e.target.value, id: initial.colors.some((o) => o.id === x.id) ? x.id : slugify(e.target.value) || x.id } : x)),
                  )
                }
              />
              <select
                aria-label={`Porodica boje ${c.name || i + 1}`}
                className={`${inputCls} max-sm:col-span-2 max-sm:col-start-2`}
                value={c.family}
                onChange={(e) => set("colors", p.colors.map((x, j) => (j === i ? { ...x, family: e.target.value as typeof c.family } : x)))}
              >
                {ColorSchema.shape.family.options.map((f) => (
                  <option key={f} value={f}>
                    {FAMILY[f]}
                  </option>
                ))}
              </select>
              <button type="button" aria-label={`Ukloni boju ${c.name}`} className="inline-grid size-11 place-items-center border border-line hover:border-ink max-sm:col-start-3 max-sm:row-start-1" onClick={() => set("colors", p.colors.filter((_, j) => j !== i))}>
                <IconMinus size={16} />
              </button>
            </div>
          ))}
          <button type="button" className="label link justify-self-start" onClick={() => set("colors", [...p.colors, { id: `boja-${p.colors.length + 1}`, name: "", swatch: "#1f2a44", family: "tamno-plava" }])}>
            Dodaj boju
          </button>
        </div>
      </Section>

      {/* ---------- sizes & measurements ---------- */}
      <Section title={isWL ? "Veličine (W) i mjere u cm" : "Dužine kaiša (cm)"} aside={(err("sizes") || err("measurements")) && <p className="text-[0.8125rem] text-red">{err("sizes") ?? err("measurements")}</p>}>
        <p className="-mt-2 max-w-[70ch] text-[0.8125rem] text-ink-3">
          {isWL ? "Puni obim, izmjeren na položenom komadu. Ostavite mjere prazne ako model još nije izmjeren: shop tada ne daje preporuku." : "Veličina je dužina do srednje rupe; struk je ista vrijednost u cm."}
        </p>
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="w-full min-w-[640px] border-collapse text-[0.875rem]">
            <thead>
              <tr className="border-b border-rule text-left text-[0.75rem] text-ink-3">
                <th className="py-2 pr-2 font-normal">{isWL ? "W" : "cm"}</th>
                {(isWL ? MEASURES : MEASURES.slice(0, 1)).map(([, l]) => (
                  <th key={l} className="px-1 py-2 font-normal">
                    {l}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {p.sizes.map((size, i) => {
                const m = p.measurements.find((x) => x.size === size);
                const setM = (k: keyof SizeMeasurements, v: number | undefined) => {
                  const base: SizeMeasurements = m ?? { size, waist: NaN };
                  const next = { ...base, [k]: v } as SizeMeasurements;
                  const filled = next.waist !== undefined && !Number.isNaN(next.waist);
                  const others = p.measurements.filter((x) => x.size !== size);
                  set("measurements", filled ? [...others, next] : others);
                };
                return (
                  <tr key={i} className="border-b border-rule">
                    <td className="py-1.5 pr-2">
                      <input
                        aria-label={`Veličina ${i + 1}`}
                        inputMode="numeric"
                        className={`${inputCls} num w-20`}
                        value={size}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 3);
                          set("sizes", p.sizes.map((s, j) => (j === i ? v : s)));
                          if (m) set("measurements", p.measurements.map((x) => (x.size === size ? { ...x, size: v } : x)));
                        }}
                      />
                    </td>
                    {(isWL ? MEASURES : MEASURES.slice(0, 1)).map(([k, l]) => (
                      <td key={k} className="px-1 py-1.5">
                        <input
                          aria-label={`${l}, veličina ${size}`}
                          inputMode="decimal"
                          className={`${inputCls} num`}
                          value={m && m[k] !== undefined && !Number.isNaN(m[k] as number) ? String(m[k]) : ""}
                          onChange={(e) => setM(k, num(e.target.value))}
                        />
                      </td>
                    ))}
                    <td className="py-1.5 pl-1">
                      <button
                        type="button"
                        aria-label={`Ukloni veličinu ${size}`}
                        className="inline-grid size-11 place-items-center border border-line hover:border-ink"
                        onClick={() => {
                          set("sizes", p.sizes.filter((_, j) => j !== i));
                          set("measurements", p.measurements.filter((x) => x.size !== size));
                        }}
                      >
                        <IconMinus size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          className="label link justify-self-start"
          onClick={() => {
            const last = Number(p.sizes[p.sizes.length - 1] ?? (isWL ? 30 : 85));
            set("sizes", [...p.sizes, String(last + (isWL ? 1 : 5))]);
          }}
        >
          Dodaj veličinu
        </button>
      </Section>

      {isWL && (
        <Section title="Dužine (L)" aside={err("lengths") && <p className="text-[0.8125rem] text-red">{err("lengths")}</p>}>
          <div className="grid max-w-md gap-2">
            {p.lengths.map((l, i) => (
              <div key={i} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-2">
                <input aria-label={`L oznaka ${i + 1}`} inputMode="numeric" className={`${inputCls} num`} value={l.length} onChange={(e) => set("lengths", p.lengths.map((x, j) => (j === i ? { ...x, length: e.target.value.replace(/\D/g, "").slice(0, 2) } : x)))} />
                <input aria-label={`Unutrašnja dužina za L${l.length} u cm`} inputMode="decimal" className={`${inputCls} num`} value={Number.isNaN(l.inseam) ? "" : l.inseam} onChange={(e) => set("lengths", p.lengths.map((x, j) => (j === i ? { ...x, inseam: num(e.target.value) ?? NaN } : x)))} />
                <button type="button" aria-label={`Ukloni L${l.length}`} className="inline-grid size-11 place-items-center border border-line hover:border-ink" onClick={() => set("lengths", p.lengths.filter((_, j) => j !== i))}>
                  <IconMinus size={16} />
                </button>
              </div>
            ))}
            <p className="text-[0.75rem] text-ink-3">L oznaka · unutrašnja dužina u cm</p>
            <button
              type="button"
              className="label link justify-self-start"
              onClick={() => {
                const last = Number(p.lengths[p.lengths.length - 1]?.length ?? 30);
                set("lengths", [...p.lengths, { length: String(last + 2), inseam: Math.round((last + 2) * 2.54 * 10) / 10 }]);
              }}
            >
              Dodaj dužinu
            </button>
          </div>
        </Section>
      )}

      {/* ---------- stock ---------- */}
      <Section title="Zalihe po varijanti" aside={err("stock") && <p role="alert" className="max-w-[60ch] text-[0.8125rem] text-red">{err("stock")}</p>}>
        {p.colors.length === 0 || p.sizes.length === 0 ? (
          <p className="text-[0.875rem] text-ink-3">Dodajte boju i veličinu da biste unijeli zalihe.</p>
        ) : (
          p.colors.map((c) => (
            <div key={c.id} className="grid gap-2">
              <p className="flex items-center gap-2 text-[0.9375rem]">
                <span aria-hidden="true" className="block size-3 border border-ink/20" style={{ background: c.swatch }} />
                {c.name || "Nova boja"}
              </p>
              <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <table className="border-collapse text-[0.875rem]">
                  <thead>
                    <tr className="text-[0.75rem] text-ink-3">
                      <th className="py-1 pr-3 text-left font-normal">{isWL ? "W \\ L" : "cm"}</th>
                      {(isWL ? p.lengths.map((l) => l.length) : [""]).map((l) => (
                        <th key={l} className="px-1 py-1 font-normal">
                          {isWL ? `L${l}` : "kom."}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.sizes.map((s) => (
                      <tr key={s}>
                        <th className="num py-1 pr-3 text-left font-normal">{isWL ? `W${s}` : s}</th>
                        {(isWL ? p.lengths.map((l) => l.length) : [undefined]).map((l) => {
                          const v = stockMap.get(`${c.id}|${s}|${l ?? ""}`) ?? 0;
                          return (
                            <td key={l ?? "x"} className="px-1 py-1">
                              <input
                                aria-label={`Zalihe ${c.name} ${isWL ? `W${s} L${l}` : `${s} cm`}`}
                                title={variantSku(p.id ?? p.slug, c.id, s, l)}
                                inputMode="numeric"
                                className={`num h-10 w-16 border bg-paper px-2 text-right outline-none focus:border-ink ${v === 0 ? "border-rule text-ink-3" : "border-line"}`}
                                value={v}
                                onChange={(e) => setStock(c.id, s, l, Math.max(0, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 0)))}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </Section>

      {/* ---------- images ---------- */}
      <ImagesEditor
        productId={p.id}
        images={p.images}
        colors={p.colors}
        onChange={(images) => set("images", images)}
        upload={
          p.id ? (
            <UploadButton productId={p.id} onUploaded={(image) => setP((s) => ({ ...s, images: [...s.images, image] }))} />
          ) : (
            <p className="text-[0.875rem] text-ink-3">Fotografije dodajete nakon što prvi put sačuvate proizvod.</p>
          )
        }
      />

      {/* ---------- delete ---------- */}
      {!isNew && (
        <section className="grid gap-3 border-t border-rule pt-5">
          {!confirmDelete ? (
            <button type="button" className="label link justify-self-start text-ink-3 hover:text-red" onClick={() => setConfirmDelete(true)}>
              Ukloni proizvod
            </button>
          ) : (
            <div className="grid gap-3 border border-red/40 bg-stone p-4">
              <p className="text-[0.9375rem]">Proizvod koji ima narudžbe se arhivira (nestaje iz shopa, ostaje u istoriji). Proizvod bez narudžbi se briše zauvijek.</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={pending} className="btn btn-ink" onClick={() => start(() => removeProductAction(p.id!))}>
                  Da, ukloni
                </button>
                <button type="button" className="btn btn-line" onClick={() => setConfirmDelete(false)}>
                  Odustani
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ---------- removals that need a yes ---------- */}
      {removals && (
        <div role="alertdialog" aria-labelledby="rem-title" className="fixed inset-x-0 bottom-20 z-40 mx-auto w-[min(640px,calc(100%-2rem))] glass-strong p-5">
          <div className="flex items-start justify-between gap-4">
            <p id="rem-title" className="text-[1rem] font-medium">
              Ove varijante imaju zalihe ili narudžbe
            </p>
            <button type="button" aria-label="Zatvori" className="-mt-2 -mr-2 inline-grid size-11 place-items-center" onClick={() => setRemovals(null)}>
              <IconClose size={18} />
            </button>
          </div>
          <ul className="num mt-3 max-h-48 overflow-y-auto text-[0.875rem] text-ink-2">
            {removals.map((r) => (
              <li key={r.sku} className="flex justify-between gap-4 border-b border-ink/10 py-1.5">
                <span>{r.label}</span>
                <span>
                  {r.stock} kom.{r.hasOrders ? " · ima narudžbe, bit će isključena" : ""}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[0.8125rem] text-ink-3">Varijante bez narudžbi se brišu; one s narudžbama se isključuju i ostaju u istoriji.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={pending} className="btn btn-ink" onClick={() => submit(true)}>
              Ukloni i sačuvaj
            </button>
            <button type="button" className="btn btn-line" onClick={() => setRemovals(null)}>
              Odustani
            </button>
          </div>
        </div>
      )}

      {/* ---------- sticky save bar ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-paper/85 px-4 py-3 backdrop-blur-[18px] lg:left-60 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.875rem]" aria-live="polite">
            {pending ? (
              "Čuvanje…"
            ) : errorCount ? (
              <span className="flex items-center gap-2 text-red">
                <span aria-hidden="true" className="block size-1.5 bg-red" />
                {errorCount === 1 ? "Jedno polje treba ispraviti." : `Polja koja treba ispraviti: ${errorCount}.`}
              </span>
            ) : saved ? (
              <span className="text-ok">Sačuvano. Kupci vide izmjene pri sljedećem otvaranju stranice.</span>
            ) : (
              <span className="text-ink-3">{isNew ? "Novi proizvod" : "Izmjene se primjenjuju tek kad sačuvate."}</span>
            )}
          </p>
          <div className="flex items-center gap-3">
            {!isNew && p.status === "published" && (
              <Link href={`/proizvod/${initial.slug}` as never} target="_blank" className="label link max-sm:hidden">
                Pogledaj u shopu
              </Link>
            )}
            <button type="submit" disabled={pending} className="btn btn-ink">
              {isNew ? "Napravi proizvod" : "Sačuvaj"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

