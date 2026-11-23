"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { adviseSize } from "@/lib/fit/engine";
import { useFit } from "@/lib/store/fit-profile";
import { useHydrated } from "@/components/site/hydrate";
import { IconArrow } from "@/components/icons";

const MIN = 60;
const MAX = 140;

/**
 * The home page's size moment: type a waist in cm and see, live, which W each brand
 * gives you. The number is saved to "Moja mjera", so the catalog and product pages
 * already know it when the shopper follows the link.
 */
export function QuickFit({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const fit = useFit();
  const stored = hydrated ? fit.profile.body?.waist : undefined;
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (stored ? String(stored) : "");
  const id = useId();

  const waist = Number(text.replace(",", "."));
  const valid = text !== "" && Number.isFinite(waist) && waist >= MIN && waist <= MAX;

  const groups = useMemo(() => {
    if (!valid) return [];
    const bySize = new Map<string, Set<string>>();
    for (const p of products) {
      const a = adviseSize(p, { preference: "true", body: { waist } }, brands);
      if (a.status !== "ok") continue;
      const name = brands.find((b) => b.id === p.brandId)?.name ?? "";
      const set = bySize.get(a.pick.size) ?? new Set<string>();
      set.add(name);
      bySize.set(a.pick.size, set);
    }
    return [...bySize.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([size, names]) => ({ size, brands: [...names] }));
  }, [valid, waist, products, brands]);

  function save(v: string) {
    setDraft(v);
    const n = Number(v.replace(",", "."));
    if (Number.isFinite(n) && n >= MIN && n <= MAX) {
      fit.setMethod("mjere");
      fit.setBody({ waist: n });
    }
  }

  return (
    <div>
      <label htmlFor={`${id}-w`} className="label text-paper/80">
        Vaš obim struka
      </label>
      <div className="mt-3 flex max-w-[16rem] items-baseline border-b border-paper/70 focus-within:border-paper">
        <input
          id={`${id}-w`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="npr. 86"
          value={text}
          onChange={(e) => save(e.target.value.slice(0, 5))}
          aria-describedby={`${id}-h`}
          className="num w-full bg-transparent py-2 text-[2.5rem] leading-none font-light tracking-[-0.03em] text-paper outline-offset-4 placeholder:text-paper/30"
        />
        <span className="num pl-2 text-[1rem] text-paper/65">cm</span>
      </div>
      <p id={`${id}-h`} className="mt-2 text-[0.8125rem] text-paper/65">
        Metar ravno oko struka, na mjestu gdje nosite farmerke.
      </p>

      <div aria-live="polite" className="mt-8 min-h-[7.5rem]">
        {valid && groups.length > 0 && (
          <>
            <p className="text-[0.9375rem] text-paper/80">
              {groups.length > 1 ? "Vaš broj nije isti kod svih brendova:" : "Kod svih brendova:"}
            </p>
            <ul className="mt-3 grid gap-3">
              {groups.map((g) => (
                <li key={g.size} className="flex items-baseline gap-4">
                  <span className="num w-[4.5rem] shrink-0 text-[2rem] leading-none font-light tracking-[-0.03em]">W{g.size}</span>
                  <span className="text-[0.9375rem] text-paper/80">kod {g.brands.join(", ")}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 max-w-[46ch] text-[0.8125rem] text-paper/65">
              Okvirno, samo iz struka. Uz bokove i dužinu nogavice preporuka je preciznija.
            </p>
            <Link href={"/katalog?kategorija=farmerke&moja=1" as never} className="btn btn-light group mt-6">
              Modeli u Vašoj veličini
              <IconArrow size={18} className="transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
            </Link>
          </>
        )}
        {valid && groups.length === 0 && <p className="text-[0.9375rem] text-paper/80">Za ovaj obim trenutno nemamo farmerke. Pogledajte kaiševe ili nam se javite.</p>}
        {!valid && text !== "" && <p className="text-[0.9375rem] text-paper/80">Upišite obim između {MIN} i {MAX} cm.</p>}
      </div>
    </div>
  );
}
