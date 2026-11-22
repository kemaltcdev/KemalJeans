"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { formatKM, sizeLabel } from "@/lib/format";
import { useCart } from "@/lib/store/cart";
import { useUI } from "@/lib/store/ui";
import { useSettings } from "@/components/site/settings-context";
import { activeProfile, useFit } from "@/lib/store/fit-profile";
import { adviseSize, cm } from "@/lib/fit/engine";
import { useHydrated } from "@/components/site/hydrate";
import { ProductVisual } from "@/components/product/product-visual";
import { IconCheck, IconClose } from "@/components/icons";

/** Frosted side panel: opens from the bag icon and after every add. */
export function MiniCart({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { cartOpen, justAdded, closeCart } = useUI();
  const hydrated = useHydrated();
  const settings = useSettings();
  const lines = useCart((s) => s.lines);
  const remove = useCart((s) => s.remove);
  const pathname = usePathname();
  const fit = useFit();
  const profile = hydrated ? activeProfile(fit.profile, fit.method) : null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (cartOpen && !d.open) d.showModal();
    if (!cartOpen && d.open) d.close();
  }, [cartOpen]);
  useEffect(() => {
    closeCart();
  }, [pathname, closeCart]);

  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const added = justAdded ? lines.find((l) => l.id === justAdded) : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="mini-korpa-naslov"
      onClose={closeCart}
      onClick={(e) => e.target === ref.current && closeCart()}
      className="glass-strong m-0 ml-auto h-dvh max-h-none w-[min(92vw,440px)] max-w-none p-0 text-ink open:animate-[panel-right_460ms_var(--ease-out-expo)]"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between border-b border-ink/10 px-5">
          <h2 id="mini-korpa-naslov" className="label">
            Korpa {hydrated && count > 0 ? `(${count})` : ""}
          </h2>
          <button type="button" onClick={closeCart} aria-label="Zatvori korpu" className="-mr-2 inline-grid size-11 place-items-center">
            <IconClose size={20} />
          </button>
        </div>

        {added && (
          <p role="status" className="flex items-center gap-2 border-b border-ink/10 px-5 py-3 text-[0.875rem]">
            <IconCheck size={16} /> Dodano u korpu.
          </p>
        )}

        {!hydrated || lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-5 px-5">
            <p className="display text-[1.5rem]">Korpa je prazna</p>
            <p className="max-w-[32ch] text-ink-2">Izaberite model i veličinu. Vodič za veličine Vam pomaže ako niste sigurni.</p>
            <Link href="/katalog?kategorija=farmerke" onClick={closeCart} className="btn btn-ink">
              Pogledajte farmerke
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-5">
              {lines.map((l) => {
                const p = products.find((x) => x.id === l.productId);
                if (!p) return null;
                const color = p.colors.find((c) => c.id === l.colorId);
                return (
                  <li
                    key={l.id}
                    className={`grid grid-cols-[76px_1fr] gap-4 border-b border-ink/10 py-4 transition-colors ${l.id === justAdded ? "bg-white/50" : ""}`}
                  >
                    <div className="aspect-[4/5] overflow-hidden bg-plate">
                      <ProductVisual product={p} colorId={l.colorId} sizes="80px" thumb />
                    </div>
                    <div className="min-w-0 text-[0.875rem]">
                      <p className="label text-ink-3">{brands.find((b) => b.id === p.brandId)?.name}</p>
                      <p className="mt-1">{p.name}</p>
                      <p className="num mt-1 text-ink-2">
                        {sizeLabel(l.size, l.length, p.sizeSystem)} · {color?.name} · {l.qty} kom.
                      </p>
                      {(() => {
                        const m = p.measurements.find((x) => x.size === l.size);
                        if (!m || p.sizeSystem !== "WL") return null;
                        const len = p.lengths.find((x) => x.length === l.length);
                        const a = profile ? adviseSize(p, profile, brands) : null;
                        const fits = a?.status === "ok" && a.pick.size === l.size && (!a.pick.length || a.pick.length === l.length);
                        return (
                          <>
                            <p className="num mt-1 text-[0.75rem] text-ink-3">
                              struk {cm(m.waist)}
                              {m.hip ? ` · sjedalo ${cm(m.hip)}` : ""}
                              {len ? ` · unutr. dužina ${cm(len.inseam)}` : ""}
                            </p>
                            {fits && (
                              <p className="mt-1 flex items-center gap-2 text-[0.75rem]">
                                <span aria-hidden="true" className="block size-1.5 bg-red" /> U skladu s Vašom mjerom
                              </p>
                            )}
                          </>
                        );
                      })()}
                      <div className="mt-2 flex items-center justify-between">
                        <span className="num">{formatKM(l.unitPrice * l.qty)}</span>
                        <button type="button" onClick={() => remove(l.id)} className="link py-2 text-[0.8125rem] text-ink-3">
                          Ukloni
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-ink/10 px-5 pt-4 pb-6">
              <div className="num flex items-baseline justify-between">
                <span className="label">Međuzbir</span>
                <span className="text-[1.125rem]">{formatKM(subtotal)}</span>
              </div>
              <p className="mt-1 text-[0.8125rem] text-ink-3">
                Dostava se obračunava u sljedećem koraku. Plaćanje pouzećem.
                {settings.exchange ? ` ${settings.exchange.short}.` : ""}
              </p>
              <div className="mt-4 grid gap-2">
                <Link href="/narudzba" onClick={closeCart} className="btn btn-red w-full">
                  Nastavi na narudžbu
                </Link>
                <Link href="/korpa" onClick={closeCart} className="btn btn-line w-full">
                  Pregled korpe
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
