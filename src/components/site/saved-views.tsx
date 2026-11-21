"use client";

import Link from "next/link";
import { useEffect } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { useRecent, useSaved } from "@/lib/store/saved";
import { ProductCard } from "@/components/catalog/product-card";
import { IconHeart } from "@/components/icons";
import { useHydrated } from "./hydrate";

const pick = (ids: string[], products: Product[]) =>
  ids.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));

/** The saved-items page body. */
export function SavedView({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const ids = useSaved((s) => s.ids);
  const items = hydrated ? pick(ids, products) : [];
  const brandOf = (id: string) => brands.find((b) => b.id === id);

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 md:px-8 md:pt-14">
      <div className="seam flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-6">
        <h1 className="display t-page">Sačuvano</h1>
        {items.length > 0 && (
          <p className="num text-[0.875rem] text-ink-3">
            {items.length} {items.length === 1 ? "artikal" : items.length < 5 ? "artikla" : "artikala"}
          </p>
        )}
      </div>

      {!hydrated ? (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="aspect-[4/5] bg-stone" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="grid gap-5 py-20 md:py-28">
          <IconHeart size={28} className="text-ink-3" />
          <p className="heading max-w-[28ch] text-[1.375rem]">Još niste ništa sačuvali.</p>
          <p className="max-w-[52ch] text-ink-2">
            Dodirnite srce na modelu koji Vam se sviđa i ovdje ćete ga naći kasnije, da uporedite modele prije nego što odlučite. Lista ostaje u ovom pregledniku.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link href="/katalog?kategorija=farmerke" className="btn btn-ink">
              Pogledajte farmerke
            </Link>
            <Link href="/katalog" className="btn btn-line">
              Svi artikli
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} brand={brandOf(p.brandId)} href={`/proizvod/${p.slug}`} />
          ))}
        </div>
      )}

      <RecentRow products={products} brands={brands} title="Nedavno pregledano" />
    </div>
  );
}

/** Records a product view; renders nothing. */
export function SeenTracker({ productId }: { productId: string }) {
  const hydrated = useHydrated();
  const seen = useRecent((s) => s.seen);
  useEffect(() => {
    if (hydrated) seen(productId);
  }, [hydrated, productId, seen]);
  return null;
}

/** A row of recently viewed products, optionally without the current one; hidden when empty. */
export function RecentRow({
  products,
  brands,
  exclude,
  title = "Nedavno pregledano",
}: {
  products: Product[];
  brands: Brand[];
  exclude?: string;
  title?: string;
}) {
  const hydrated = useHydrated();
  const ids = useRecent((s) => s.ids);
  if (!hydrated) return null;
  const items = pick(ids.filter((id) => id !== exclude), products).slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="nedavno" className="mt-24 md:mt-28">
      <h2 id="nedavno" className="seam display t-section border-b border-ink pb-5">
        {title}
      </h2>
      <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-12 md:grid-cols-4 md:gap-x-5">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} brand={brands.find((b) => b.id === p.brandId)} href={`/proizvod/${p.slug}`} morph={false} />
        ))}
      </div>
    </section>
  );
}
