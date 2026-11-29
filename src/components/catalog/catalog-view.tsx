"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { Brand, CategoryId, Color, Cut, Product, StretchClass } from "@/lib/catalog/schema";
import { cutIds } from "@/lib/catalog/schema";
import { CUT_LABEL, items } from "@/lib/format";
import { adviseSize, hasAnyInput, STRETCH_LABEL } from "@/lib/fit/engine";
import { useFit } from "@/lib/store/fit-profile";
import { useHydrated } from "@/components/site/hydrate";
import { IconChevron, IconClose, IconFilter, IconSearch, IconTape } from "@/components/icons";
import { ProductCard, type CardStatus } from "./product-card";

const CATS: { id: CategoryId | "sve"; label: string }[] = [
  { id: "farmerke", label: "Farmerke" },
  { id: "pantalone", label: "Pantalone" },
  { id: "kaisevi", label: "Kaiševi" },
  { id: "sve", label: "Svi artikli" },
];

const FAMILIES: { id: Color["family"]; label: string; swatch: string }[] = [
  { id: "tamno-plava", label: "Tamno plava", swatch: "#1f2a44" },
  { id: "srednje-plava", label: "Srednje plava", swatch: "#4a6a96" },
  { id: "svijetlo-plava", label: "Svijetlo plava", swatch: "#9db5d3" },
  { id: "crna", label: "Crna", swatch: "#151515" },
  { id: "bez", label: "Bež", swatch: "#c9b48f" },
  { id: "maslinasta", label: "Maslinasta", swatch: "#5b5a3c" },
  { id: "smeda", label: "Smeđa", swatch: "#6b3f22" },
];

const SORTS = [
  { id: "preporuka", label: "Preporučeno" },
  { id: "cijena-rast", label: "Cijena rastuće" },
  { id: "cijena-pad", label: "Cijena opadajuće" },
  { id: "novo", label: "Najnovije" },
] as const;

const LOOK_PRODUCT_ID = "kestrel-loop-relaxed";
const LOOK_AT = 6;

/** A wide on-body frame set into the grid; spans two columns, same image height as a card. */
function LookTile({ product, brand }: { product: Product; brand?: Brand }) {
  return (
    <Link href={`/proizvod/${product.slug}` as never} className="group col-span-2 block">
      <div className="relative aspect-[8/5] overflow-hidden bg-plate">
        <Image
          src="/demo/photos/onbody-stool.jpg"
          alt={`${brand?.name ?? ""} ${product.name} na figuri, noga oslonjena na barsku stolicu`}
          fill
          sizes="(min-width: 1280px) 44vw, (min-width: 768px) 60vw, 100vw"
          quality={75}
          className="object-cover object-[45%_50%] transition-transform duration-[1200ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex items-baseline justify-between gap-4 pt-3">
        <div>
          <p className="label text-ink-3">Na figuri</p>
          <p className="mt-1 text-[1rem] leading-snug">
            {brand?.name} {product.name}
            {product.cut ? <span className="text-ink-3"> · {CUT_LABEL[product.cut]}</span> : null}
          </p>
        </div>
        <span className="label link shrink-0">Pogledajte model</span>
      </div>
    </Link>
  );
}

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
/** Stretch labels are written to sit mid-sentence; as filter options they start with a capital like the rest. */
const stretchName = (s: StretchClass) => STRETCH_LABEL[s].charAt(0).toUpperCase() + STRETCH_LABEL[s].slice(1);

/** Category landing paths: /farmerke, /pantalone, /kaisevi; everything else is /katalog. */
export const categoryPath = (id: CategoryId | "sve") => (id === "sve" ? "/katalog" : `/${id}`);

export function CatalogView({
  products,
  brands,
  category,
  brandPage,
}: {
  products: Product[];
  brands: Brand[];
  /** Set by /farmerke, /pantalone, /kaisevi: the category comes from the path, not the query. */
  category?: CategoryId | "sve";
  /** Set by /brend/[id]: the products are already that brand's; the heading is the brand. */
  brandPage?: Brand;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  // Optimistic query: taps update instantly; the URL follows.
  const [query, setQuery] = useState(urlParams.toString());
  useEffect(() => setQuery(urlParams.toString()), [urlParams]);
  const sp = useMemo(() => new URLSearchParams(query), [query]);
  const [pending, startTransition] = useTransition();
  const hydrated = useHydrated();
  const fit = useFit();
  const filtersRef = useRef<HTMLDialogElement>(null);
  const sizeRef = useRef<HTMLDialogElement>(null);
  // Phones: the size bar slides away while scrolling down and returns on the first scroll up.
  const [barHidden, setBarHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (y < 160 || y < last - 6) setBarHidden(false);
      else if (y > last + 6) setBarHidden(true);
      last = y;
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const searchRef = useRef<HTMLInputElement>(null);

  const cat = category ?? (sp.get("kategorija") as CategoryId | null) ?? "sve";
  const w = sp.get("w");
  const l = sp.get("l");
  const cuts = list(sp.get("kroj")) as Cut[];
  const brandSel = list(sp.get("brend"));
  const stretchSel = list(sp.get("stretch")) as StretchClass[];
  const famSel = list(sp.get("boja")) as Color["family"][];
  const sort = sp.get("sort") ?? "preporuka";
  const q = sp.get("q") ?? "";
  const includeSoldOut = sp.get("sve") === "1";
  const mine = sp.get("moja") === "1";

  const [qDraft, setQDraft] = useState(q);
  useEffect(() => setQDraft(q), [q]);
  useEffect(() => {
    if (sp.get("trazi") === "1") searchRef.current?.focus();
  }, [sp]);

  function setParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(query);
    next.delete("trazi");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    setQuery(qs);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}` as never, { scroll: false }));
  }
  const toggleIn = (key: string, cur: string[], v: string) =>
    setParams({ [key]: (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(",") || null });

  useEffect(() => {
    try {
      sessionStorage.setItem("kj-catalog", `${pathname}${query ? `?${query}` : ""}`);
    } catch {}
  }, [pathname, query]);

  const profile = hydrated ? fit.profile : null;
  const profileOn = Boolean(profile && hasAnyInput(profile));

  const inCat = useMemo(() => products.filter((p) => cat === "sve" || p.category === cat), [products, cat]);
  const isBelt = cat === "kaisevi";
  const sizeSummary = [w && (isBelt ? `${w} cm` : `W${w}`), l && `L${l}`].filter(Boolean).join(" · ");

  const sizeSlots = useMemo(() => {
    const s = new Set<string>();
    for (const p of inCat) for (const v of p.variants) s.add(v.size);
    return [...s].sort((a, b) => Number(a) - Number(b));
  }, [inCat]);
  const lengthSlots = useMemo(() => {
    const s = new Set<string>();
    for (const p of inCat) for (const v of p.variants) if (v.length) s.add(v.length);
    return [...s].sort((a, b) => Number(a) - Number(b));
  }, [inCat]);

  const rows = useMemo(() => {
    const brandName = (id: string) => brands.find((b) => b.id === id)?.name ?? "";
    const needle = q.trim().toLowerCase();
    const out: { p: Product; status: CardStatus; stockInSize: number; colorId?: string; href: string }[] = [];
    for (const p of inCat) {
      if (cuts.length && (!p.cut || !cuts.includes(p.cut))) continue;
      if (brandSel.length && !brandSel.includes(p.brandId)) continue;
      if (stretchSel.length && !stretchSel.includes(p.fabric.stretch)) continue;
      const colorsOk = famSel.length ? p.colors.filter((c) => famSel.includes(c.family)) : p.colors;
      if (!colorsOk.length) continue;
      if (needle) {
        const hay = `${brandName(p.brandId)} ${p.name} ${p.tagline} ${p.cut ?? ""}`.toLowerCase();
        if (!needle.split(/\s+/).every((t) => hay.includes(t))) continue;
      }
      const colorIds = new Set(colorsOk.map((c) => c.id));
      let status: CardStatus = null;
      let stockInSize = -1;
      const params = new URLSearchParams();
      if (famSel.length) params.set("boja", colorsOk[0].id);

      if (w || l) {
        const vs = p.variants.filter(
          (v) => colorIds.has(v.colorId) && (!w || v.size === w) && (!l || !v.length || v.length === l),
        );
        if (!vs.length) continue;
        stockInSize = vs.reduce((n, v) => n + v.stock, 0);
        if (stockInSize === 0 && !includeSoldOut) continue;
        const label = [w && (p.sizeSystem === "BELT" ? `${w} cm` : `W${w}`), l && p.sizeSystem === "WL" ? `L${l}` : null]
          .filter(Boolean)
          .join(" ");
        status = stockInSize > 0 ? { text: `${label} dostupno`, tone: "ok" } : { text: `${label} rasprodano`, tone: "ghost" };
        if (w) params.set("w", w);
        if (l && p.sizeSystem === "WL") params.set("l", l);
      }

      if (profileOn && profile) {
        const a = adviseSize(p, profile, brands);
        let recStock = 0;
        if (a.status === "ok") {
          recStock = p.variants
            .filter((v) => colorIds.has(v.colorId) && v.size === a.pick.size && (!a.pick.length || v.length === a.pick.length))
            .reduce((n, v) => n + v.stock, 0);
          const label = p.sizeSystem === "BELT" ? `${a.pick.size} cm` : `W${a.pick.size}${a.pick.length ? ` L${a.pick.length}` : ""}`;
          if (!w && !l) {
            status =
              recStock > 0
                ? { text: `Vaša veličina: ${label}`, tone: "rec" }
                : { text: `Vaša veličina ${label} je rasprodana`, tone: "ghost" };
            params.set("w", a.pick.size);
            if (a.pick.length) params.set("l", a.pick.length);
          }
        } else if (!w && !l) {
          status =
            a.status === "no-product-data"
              ? { text: "Mjere modela uskoro", tone: "ghost" }
              : a.status === "out-of-range"
                ? { text: "Nije dostupno u Vašoj veličini", tone: "ghost" }
                : null;
        }
        if (mine && recStock <= 0) continue;
      }

      const qs = params.toString();
      out.push({
        p,
        status,
        stockInSize,
        colorId: famSel.length ? colorsOk[0].id : undefined,
        href: `/proizvod/${p.slug}${qs ? `?${qs}` : ""}`,
      });
    }
    const order = (r: (typeof out)[number]) => (r.stockInSize === 0 ? 1 : 0);
    out.sort((a, b) => {
      const o = order(a) - order(b);
      if (o) return o;
      if (sort === "cijena-rast") return a.p.price - b.p.price;
      if (sort === "cijena-pad") return b.p.price - a.p.price;
      if (sort === "novo") return Number(b.p.isNew) - Number(a.p.isNew);
      return 0;
    });
    return out;
  }, [inCat, brands, cuts, brandSel, stretchSel, famSel, q, w, l, includeSoldOut, profileOn, profile, mine, sort]);

  const active: { key: string; label: string; clear: () => void }[] = [
    ...(w ? [{ key: "w", label: isBelt ? `${w} cm` : `W${w}`, clear: () => setParams({ w: null }) }] : []),
    ...(l ? [{ key: "l", label: `L${l}`, clear: () => setParams({ l: null }) }] : []),
    ...cuts.map((c) => ({ key: `k-${c}`, label: CUT_LABEL[c], clear: () => toggleIn("kroj", cuts, c) })),
    ...brandSel.map((b) => ({
      key: `b-${b}`,
      label: brands.find((x) => x.id === b)?.name ?? b,
      clear: () => toggleIn("brend", brandSel, b),
    })),
    ...stretchSel.map((s) => ({ key: `s-${s}`, label: stretchName(s), clear: () => toggleIn("stretch", stretchSel, s) })),
    ...famSel.map((f) => ({
      key: `f-${f}`,
      label: FAMILIES.find((x) => x.id === f)?.label ?? f,
      clear: () => toggleIn("boja", famSel, f),
    })),
    ...(q ? [{ key: "q", label: `„${q}“`, clear: () => setParams({ q: null }) }] : []),
    ...(mine ? [{ key: "moja", label: "Dostupno u mojoj veličini", clear: () => setParams({ moja: null }) }] : []),
  ];
  const clearAll = () =>
    setParams({ w: null, l: null, kroj: null, brend: null, stretch: null, boja: null, q: null, moja: null, sve: null });

  const title = brandPage?.name ?? CATS.find((c) => c.id === cat)?.label ?? "Svi artikli";
  // One on-body frame breaks the grid, only on the unfiltered, default-sorted jeans listing.
  const lookProduct = products.find((p) => p.id === LOOK_PRODUCT_ID);
  const look =
    lookProduct && active.length === 0 && sort === "preporuka" && (cat === "farmerke" || cat === "sve") && rows.length > LOOK_AT
      ? lookProduct
      : null;
  const brandsHere = brands.filter((b) => inCat.some((p) => p.brandId === b.id));
  const cutsHere = cutIds.filter((c) => inCat.some((p) => p.cut === c));

  const filterPanel = (
    <div className="grid gap-9">
      {cutsHere.length > 0 && (
        <FilterGroup title="Kroj">
          {cutsHere.map((c) => (
            <Check key={c} on={cuts.includes(c)} onChange={() => toggleIn("kroj", cuts, c)} label={CUT_LABEL[c]} />
          ))}
        </FilterGroup>
      )}
      <FilterGroup title="Brend">
        {brandsHere.map((b) => (
          <Check key={b.id} on={brandSel.includes(b.id)} onChange={() => toggleIn("brend", brandSel, b.id)} label={b.name} />
        ))}
      </FilterGroup>
      {!isBelt && (
        <FilterGroup title="Rastezljivost">
          {(["rigid", "comfort", "stretch", "super"] as StretchClass[]).map((s) => (
            <Check key={s} on={stretchSel.includes(s)} onChange={() => toggleIn("stretch", stretchSel, s)} label={stretchName(s)} />
          ))}
        </FilterGroup>
      )}
      <FilterGroup title="Boja">
        {FAMILIES.filter((f) => inCat.some((p) => p.colors.some((c) => c.family === f.id))).map((f) => (
          <Check key={f.id} on={famSel.includes(f.id)} onChange={() => toggleIn("boja", famSel, f.id)} label={f.label} swatch={f.swatch} />
        ))}
      </FilterGroup>
      <Check on={includeSoldOut} onChange={() => setParams({ sve: includeSoldOut ? null : "1" })} label="Prikaži i rasprodane veličine" />
    </div>
  );

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-8 md:px-8 md:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="display t-page">{title}</h1>
        <div className="flex items-center gap-8 pb-1">
          <p className="num text-meta-sm text-ink-3" aria-live="polite">
            {items(rows.length)}
            {pending ? " …" : ""}
          </p>
          <label className="hidden items-center gap-3 lg:flex">
            <span className="label text-ink-3">Sortiranje</span>
            <span className="relative">
              <select
                value={sort}
                onChange={(e) => setParams({ sort: e.target.value === "preporuka" ? null : e.target.value })}
                className="min-h-10 cursor-pointer appearance-none border-b border-ink bg-transparent pr-7 text-meta transition-colors hover:border-ink-3"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <IconChevron size={16} className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2" />
            </span>
          </label>
        </div>
      </div>
      {brandPage && (
        <p className="mt-3 max-w-[60ch] text-ink-2">
          {brandPage.about} <span className="text-ink-3">({brandPage.origin})</span>
        </p>
      )}
      <nav aria-label="Kategorije" className={`no-scrollbar -mx-4 mt-6 flex gap-8 overflow-x-auto border-b border-ink px-4 md:mx-0 md:px-0 ${brandPage ? "hidden" : ""}`}>
        {CATS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-current={c.id === cat ? "page" : undefined}
            onClick={() => startTransition(() => router.push(categoryPath(c.id) as never))}
            className={`label -mb-px shrink-0 border-b-2 py-3.5 ${c.id === cat ? "border-red text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}
          >
            {c.label}
          </button>
        ))}
      </nav>

      {/* quick size bar, frosted. Phones: one slim row (size opens a sheet) that hides while scrolling down. */}
      <div
        className={`sticky top-16 z-30 -mx-4 border-b border-ink/15 bg-paper/80 px-4 py-2 backdrop-blur-[22px] backdrop-saturate-[1.6] transition-transform duration-300 ease-[var(--ease-soft)] md:top-[4.5rem] md:mx-0 md:px-0 md:py-3 ${
          barHidden ? "max-md:pointer-events-none max-md:-translate-y-full" : ""
        }`}
      >
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => sizeRef.current?.showModal()}
            className={`label inline-flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 border px-3 ${w || l ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
          >
            <span className="truncate">{sizeSummary || (isBelt ? "Dužina kaiša" : "Veličina")}</span>
            <IconChevron size={16} className="shrink-0" />
          </button>
          {profileOn && (
            <button
              type="button"
              aria-pressed={mine}
              aria-label="Moja veličina"
              onClick={() => setParams({ moja: mine ? null : "1" })}
              className={`inline-grid size-11 shrink-0 place-items-center border ${mine ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
            >
              <IconTape size={18} />
            </button>
          )}
          <button
            type="button"
            onClick={() => filtersRef.current?.showModal()}
            className="label inline-flex min-h-11 shrink-0 items-center gap-2 border border-line px-3 hover:border-ink"
          >
            <IconFilter size={16} /> Filteri
            {active.length > 0 && <span className="num">({active.length})</span>}
          </button>
        </div>
        <div className="hidden flex-wrap items-center gap-x-6 gap-y-3 md:flex">
          <SlotRow label={isBelt ? "Dužina kaiša" : "Struk W"} slots={sizeSlots} value={w} onPick={(v) => setParams({ w: v === w ? null : v })} />
          {!isBelt && lengthSlots.length > 0 && (
            <SlotRow label="Dužina L" slots={lengthSlots} value={l} onPick={(v) => setParams({ l: v === l ? null : v })} />
          )}
          <div className="ml-auto flex items-center gap-2">
            {profileOn && (
              <button
                type="button"
                aria-pressed={mine}
                onClick={() => setParams({ moja: mine ? null : "1" })}
                className={`label inline-flex min-h-10 items-center gap-2 border px-3 ${mine ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
              >
                <IconTape size={16} /> Moja veličina
              </button>
            )}
            <button
              type="button"
              onClick={() => filtersRef.current?.showModal()}
              className="label inline-flex min-h-11 items-center gap-2 border border-line px-3 hover:border-ink lg:hidden"
            >
              <IconFilter size={16} /> Filteri
              {active.length > 0 && <span className="num">({active.length})</span>}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-8 md:mt-8 lg:grid-cols-[220px_1fr] lg:gap-14">
        <aside className="hidden lg:block" aria-label="Filteri">
          <label className="relative block">
            <span className="sr-only">Pretraga</span>
            <IconSearch size={16} className="absolute top-1/2 left-0 -translate-y-1/2 text-ink-3" />
            <input
              ref={searchRef}
              type="search"
              value={qDraft}
              placeholder="Pretraga"
              onChange={(e) => setQDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setParams({ q: qDraft })}
              onBlur={() => qDraft !== q && setParams({ q: qDraft })}
              className="field-input pl-6 text-meta"
            />
          </label>
          <div className="mt-10">{filterPanel}</div>
        </aside>

        <div className="min-w-0">
          <label className={`relative mb-5 ${sp.get("trazi") === "1" || q ? "block" : "hidden"} lg:hidden`}>
            <span className="sr-only">Pretraga</span>
            <IconSearch size={16} className="absolute top-1/2 left-0 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={qDraft}
              placeholder="Pretraga: brend, model, kroj"
              onChange={(e) => setQDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setParams({ q: qDraft })}
              onBlur={() => qDraft !== q && setParams({ q: qDraft })}
              className="field-input pl-6 text-meta"
              autoFocus={sp.get("trazi") === "1"}
            />
          </label>

          {active.length > 0 && (
            <div className="mb-8 flex flex-wrap items-center gap-2">
              {active.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={a.clear}
                  className="inline-flex min-h-9 items-center gap-2 border border-line px-3 text-meta-sm hover:border-ink"
                  aria-label={`Ukloni filter ${a.label}`}
                >
                  {a.label} <IconClose size={12} />
                </button>
              ))}
              <button type="button" onClick={clearAll} className="link ml-2 text-meta-sm text-ink-3">
                Poništi sve
              </button>
            </div>
          )}

          {!profileOn && hydrated && cat !== "kaisevi" && (
            <Link
              href="/mjera"
              className="mb-10 flex flex-col items-start gap-3 border-y border-rule py-4 text-meta transition-colors hover:bg-stone sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <span className="flex items-start gap-3 sm:items-center">
                <IconTape size={18} className="mt-0.5 shrink-0 sm:mt-0" />
                <span>Niste sigurni koja Vam je veličina? Upišite mjere jednom i uz svaki model vidite svoju veličinu.</span>
              </span>
              {/* on phones the link sits under the text, lined up with it, instead of squeezing it */}
              <span className="label link shrink-0 pl-[30px] sm:pl-0">Vodič za veličine</span>
            </Link>
          )}

          <h2 className="sr-only">Proizvodi</h2>
          {rows.length === 0 ? (
            <div className="border-y border-rule py-20 text-center">
              <p className="display text-[1.5rem]">Nema rezultata</p>
              <p className="mx-auto mt-4 max-w-[46ch] text-ink-2">
                {w || l
                  ? `Nijedan model iz ovog izbora trenutno nije dostupan u veličini ${[w && (isBelt ? `${w} cm` : `W${w}`), l && `L${l}`].filter(Boolean).join(" ")}.`
                  : "Nijedan model ne odgovara svim izabranim filterima."}{" "}
                Uklonite jedan filter ili prikažite i rasprodane veličine.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {active.slice(0, 3).map((a) => (
                  <button key={a.key} type="button" onClick={a.clear} className="btn btn-line">
                    Ukloni: {a.label}
                  </button>
                ))}
                {!includeSoldOut && (w || l) && (
                  <button type="button" onClick={() => setParams({ sve: "1" })} className="btn btn-line">
                    Prikaži rasprodane
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              onClickCapture={() => {
                try {
                  sessionStorage.setItem("kj-from-catalog", "1");
                } catch {}
              }}
              className={`grid grid-cols-2 gap-x-3 gap-y-12 transition-opacity md:grid-cols-3 md:gap-x-5 xl:grid-cols-4 ${pending ? "opacity-60" : ""}`}
            >
              {rows.map((r, i) => (
                <Fragment key={r.p.id}>
                  {look && i === LOOK_AT && <LookTile product={look} brand={brands.find((b) => b.id === look.brandId)} />}
                  <ProductCard
                    product={r.p}
                    brand={brands.find((b) => b.id === r.p.brandId)}
                    href={r.href}
                    status={r.status}
                    colorId={r.colorId}
                    preload={i < 2}
                  />
                </Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

      <dialog
        ref={sizeRef}
        aria-label="Veličina"
        className="glass-strong m-0 mt-auto max-h-[85dvh] w-full max-w-none p-0 text-ink open:animate-[sheet-up_420ms_var(--ease-out-expo)] md:hidden"
        onClick={(e) => e.target === sizeRef.current && sizeRef.current?.close()}
      >
        <div className="flex flex-col">
          <div className="flex h-14 items-center justify-between border-b border-ink/10 px-5">
            <span className="label">Veličina</span>
            <button type="button" className="-mr-2 inline-grid size-11 place-items-center" aria-label="Zatvori" onClick={() => sizeRef.current?.close()}>
              <IconClose size={20} />
            </button>
          </div>
          <div className="space-y-6 overflow-y-auto px-5 py-6">
            <SizeGroup label={isBelt ? "Dužina kaiša (cm)" : "Struk W"} slots={sizeSlots} value={w} onPick={(v) => setParams({ w: v === w ? null : v })} />
            {!isBelt && lengthSlots.length > 0 && (
              <SizeGroup label="Dužina L" slots={lengthSlots} value={l} onPick={(v) => setParams({ l: v === l ? null : v })} />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-ink/10 p-5">
            <button type="button" className="btn btn-line" onClick={() => setParams({ w: null, l: null })}>
              Poništi
            </button>
            <button type="button" className="btn btn-ink" onClick={() => sizeRef.current?.close()}>
              Prikaži ({rows.length})
            </button>
          </div>
        </div>
      </dialog>

      <dialog
        ref={filtersRef}
        aria-label="Filteri"
        className="glass-strong m-0 ml-auto h-dvh max-h-none w-[min(90vw,400px)] max-w-none p-0 text-ink open:animate-[panel-right_460ms_var(--ease-out-expo)]"
        onClick={(e) => e.target === filtersRef.current && filtersRef.current?.close()}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-ink/10 px-5">
            <span className="label">Filteri</span>
            <button type="button" className="-mr-2 inline-grid size-11 place-items-center" aria-label="Zatvori filtere" onClick={() => filtersRef.current?.close()}>
              <IconClose size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-7">
            <FilterGroup title="Sortiranje">
              {SORTS.map((s) => (
                <Check key={s.id} radio on={sort === s.id} onChange={() => setParams({ sort: s.id === "preporuka" ? null : s.id })} label={s.label} />
              ))}
            </FilterGroup>
            <div className="mt-9">{filterPanel}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-ink/10 p-5">
            <button type="button" className="btn btn-line" onClick={clearAll}>
              Poništi
            </button>
            <button type="button" className="btn btn-ink" onClick={() => filtersRef.current?.close()}>
              Prikaži ({rows.length})
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function SlotRow({ label, slots, value, onPick }: { label: string; slots: string[]; value: string | null; onPick: (v: string) => void }) {
  // The fade at the right edge says "there is more": the row scrolls sideways on phones.
  return (
    <div role="group" aria-label={label} className="flex w-full min-w-0 items-center gap-3 md:w-auto">
      <span className="label w-[4.5rem] shrink-0 text-ink-3 md:w-auto">{label}</span>
      <div className="no-scrollbar flex min-w-0 gap-1 overflow-x-auto pr-8 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] md:pr-0 md:[mask-image:none]">
        {slots.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={value === s}
            onClick={() => onPick(s)}
            className="cell min-h-11 min-w-11 shrink-0 bg-paper/60 text-meta-sm"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The same two taps as the size bar, laid out on an even grid inside the phone sheet. */
function SizeGroup({ label, slots, value, onPick }: { label: string; slots: string[]; value: string | null; onPick: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="label mb-3 text-ink-3">{label}</p>
      <div className="size-grid">
        {slots.map((s) => (
          <button key={s} type="button" aria-pressed={value === s} onClick={() => onPick(s)} className="cell">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-3 text-ink-3">{title}</legend>
      <div className="grid">{children}</div>
    </fieldset>
  );
}

function Check({
  on,
  onChange,
  label,
  swatch,
  radio = false,
}: {
  on: boolean;
  onChange: () => void;
  label: string;
  swatch?: string;
  radio?: boolean;
}) {
  return (
    <label className="group/check flex min-h-11 cursor-pointer items-center gap-3 text-meta lg:min-h-9">
      <input type={radio ? "radio" : "checkbox"} checked={on} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`grid size-4 shrink-0 place-items-center border border-ink transition-shadow peer-focus-visible:outline-[1.5px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${
          on ? "bg-ink" : "group-hover/check:shadow-[inset_0_0_0_1px_var(--color-ink)]"
        }`}
      >
        {on && <span className="block size-1.5 bg-paper" />}
      </span>
      {swatch && <span aria-hidden="true" className="size-3.5 shrink-0 border border-ink/20" style={{ background: swatch }} />}
      <span className={`transition-colors ${on ? "text-ink" : "text-ink-2 group-hover/check:text-ink"}`}>{label}</span>
    </label>
  );
}
