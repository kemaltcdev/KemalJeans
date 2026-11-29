"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { Brand } from "@/lib/catalog/schema";
import type { FitProduct } from "@/lib/fit/engine";
import { groupBySize } from "@/lib/fit/by-size";
import { useFit } from "@/lib/store/fit-profile";
import { useHydrated } from "@/components/site/hydrate";
import { IconArrow } from "@/components/icons";

const MIN = 60;
const MAX = 140;

/**
 * The home page's size moment: type a waist in cm and see, live, which W each brand
 * gives you. The number is saved to the size guide, so the catalog and product pages
 * already know it when the shopper follows the link.
 */
export function QuickFit({ products, brands }: { products: (FitProduct & { name: string })[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const fit = useFit();
  const stored = hydrated ? fit.profile.body?.waist : undefined;
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (stored ? String(stored) : "");
  const id = useId();

  const waist = Number(text.replace(",", "."));
  const valid = text !== "" && Number.isFinite(waist) && waist >= MIN && waist <= MAX;

  const groups = useMemo(() => (valid ? groupBySize(products, brands, waist) : []), [valid, waist, products, brands]);

  function save(v: string) {
    setDraft(v);
    const n = Number(v.replace(",", "."));
    if (Number.isFinite(n) && n >= MIN && n <= MAX) fit.setBody({ waist: n });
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
      <p id={`${id}-h`} className="mt-2 text-meta-sm text-paper/65">
        Metar ravno oko struka, na mjestu gdje nosite farmerke.
      </p>

      {/* desktop reserves the result height so nothing jumps; on phones an empty result takes no room */}
      <div aria-live="polite" className="mt-8 max-md:empty:mt-0 md:min-h-[7.5rem]">
        {valid && groups.length > 0 && (
          <>
            <p className="text-body-sm text-paper/80">
              {groups.length > 1 ? "Vaš broj nije isti kod svih brendova:" : "Kod svih brendova:"}
            </p>
            <ul className="mt-3 grid gap-3">
              {groups.map((g) => (
                <li key={g.size} className="flex items-baseline gap-4">
                  <span className="num w-[4.5rem] shrink-0 text-[2rem] leading-none font-light tracking-[-0.03em]">W{g.size}</span>
                  <span className="text-body-sm text-paper/80">kod {g.names.join(", ")}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 max-w-[46ch] text-meta-sm text-paper/65">
              Okvirno, samo iz struka. Uz bokove i dužinu nogavice preporuka je preciznija.
            </p>
            <Link href={"/farmerke?moja=1" as never} className="btn btn-light group mt-6">
              Modeli u Vašoj veličini
              <IconArrow size={18} className="transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1" />
            </Link>
          </>
        )}
        {valid && groups.length === 0 && <p className="text-body-sm text-paper/80">Za ovaj obim trenutno nemamo farmerke. Pogledajte kaiševe ili nam se javite.</p>}
        {!valid && text !== "" && <p className="text-body-sm text-paper/80">Upišite obim između {MIN} i {MAX} cm.</p>}
      </div>
    </div>
  );
}
