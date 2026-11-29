"use client";

import Link from "next/link";
import { orderQtyIssue, QTY_LIMITS } from "@/lib/checkout/limits";
import { ChatAsk } from "@/components/site/chat-ask";
import type { Brand, Product } from "@/lib/catalog/schema";
import { adviseSize, cm } from "@/lib/fit/engine";
import { formatKM, items, sizeLabel } from "@/lib/format";
import { useCart, type CartLine } from "@/lib/store/cart";
import { useFit } from "@/lib/store/fit-profile";
import { useSettings } from "@/components/site/settings-context";
import { useHydrated } from "@/components/site/hydrate";
import { ProductVisual } from "@/components/product/product-visual";
import { IconCash, IconMinus, IconPlus, IconSwap, IconTape, IconTruck } from "@/components/icons";

export type LineIssue = { kind: "soldout" | "short"; text: string } | null;

export function lineIssue(line: CartLine, product: Product | undefined): LineIssue {
  if (!product) return { kind: "soldout", text: "Ovaj artikal više nije u ponudi." };
  const v = product.variants.find(
    (x) => x.colorId === line.colorId && x.size === line.size && (line.length ? x.length === line.length : true),
  );
  const stock = v?.stock ?? 0;
  if (stock === 0) return { kind: "soldout", text: "Ova veličina u međuvremenu nije dostupna. Izaberite drugu ili uklonite artikal." };
  if (line.qty > stock) return { kind: "short", text: `Dostupno je još ${stock} kom.` };
  if (line.qty > QTY_LIMITS.perLine) return { kind: "short", text: `Najviše ${QTY_LIMITS.perLine} kom. istog artikla po narudžbi. Za veću količinu nas nazovite.` };
  return null;
}

export function CartView({ products, brands }: { products: Product[]; brands: Brand[] }) {
  const hydrated = useHydrated();
  const settings = useSettings();
  const { lines, setQty, changeVariant, remove, removed, undoRemove } = useCart();
  const fit = useFit();
  const profile = hydrated ? fit.profile : null;

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 pt-14 md:px-8" aria-busy="true">
        <div className="h-10 w-40 bg-stone" />
        <div className="mt-10 h-64 bg-stone" />
      </div>
    );
  }

  const rows = lines.map((l) => ({ l, p: products.find((p) => p.id === l.productId) }));
  const subtotal = rows.reduce((n, { l }) => n + l.unitPrice * l.qty, 0);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const issues = rows.map(({ l, p }) => lineIssue(l, p));
  const orderIssue = orderQtyIssue(lines);
  const blocked = issues.some(Boolean) || Boolean(orderIssue);
  const shipping = count > 0 ? settings.shippingKM : 0;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-10 md:px-8 md:pt-14">
      <div className="seam flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-6">
        <h1 className="display t-page">Korpa</h1>
        {count > 0 && <p className="num text-meta-sm text-ink-3">{items(count)}</p>}
      </div>

      {removed && (
        <p role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-stone px-4 py-3 text-meta">
          <span>Artikal je uklonjen iz korpe.</span>
          <button type="button" onClick={undoRemove} className="label link">
            Poništi
          </button>
        </p>
      )}

      {lines.length === 0 ? (
        <div className="py-24 text-center">
          <p className="display text-[1.5rem]">Vaša korpa je prazna</p>
          <p className="mx-auto mt-4 max-w-[42ch] text-ink-2">Izaberite model i veličinu. Ako niste sigurni, vodič za veličine izračunava je iz Vaših mjera.</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/farmerke" className="btn btn-ink">
              Pogledajte farmerke
            </Link>
            <Link href="/mjera" className="btn btn-line">
              Vodič za veličine
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-2 grid gap-12 lg:grid-cols-12 lg:gap-16">
          <ul className="lg:col-span-7" aria-label="Artikli u korpi">
            {rows.map(({ l, p }, i) => {
              const issue = issues[i];
              if (!p) {
                return (
                  <li key={l.id} className="flex items-center justify-between border-b border-rule py-6 text-meta">
                    <span>{issue?.text}</span>
                    <button type="button" className="link" onClick={() => remove(l.id)}>
                      Ukloni
                    </button>
                  </li>
                );
              }
              const brand = brands.find((b) => b.id === p.brandId);
              const color = p.colors.find((c) => c.id === l.colorId)!;
              const isWL = p.sizeSystem === "WL";
              const variantStock = (s: string, len?: string) =>
                p.variants.find((v) => v.colorId === l.colorId && v.size === s && (len ? v.length === len : true))?.stock ?? 0;
              const max = Math.min(variantStock(l.size, l.length), QTY_LIMITS.perLine, l.qty + Math.max(0, QTY_LIMITS.perOrder - count));
              const sizes = [...new Set(p.variants.filter((v) => v.colorId === l.colorId).map((v) => v.size))].sort((a, b) => Number(a) - Number(b));
              const advice = profile ? adviseSize(p, profile, brands) : null;
              const fitNote =
                advice?.status === "ok"
                  ? advice.pick.size === l.size && (!advice.pick.length || advice.pick.length === l.length)
                    ? { ok: true as const, text: "U skladu s Vašom mjerom." }
                    : (() => {
                        const a = p.measurements.find((m) => m.size === l.size);
                        const d = a ? a.waist - advice.garment.waist : 0;
                        return {
                          ok: false as const,
                          text: `Za Vas preporučujemo ${sizeLabel(advice.pick.size, advice.pick.length, p.sizeSystem)}${d ? `; izabrana veličina je ${cm(Math.abs(d))} ${d > 0 ? "šira" : "uža"} u struku` : ""}.`,
                          pick: advice.pick,
                        };
                      })()
                  : null;
              const selectCls = "num min-h-10 border-b border-ink bg-transparent pr-1 text-meta";

              return (
                <li key={l.id} className="grid grid-cols-[96px_1fr] gap-5 border-b border-rule py-6 md:grid-cols-[132px_1fr]">
                  <Link href={`/proizvod/${p.slug}?w=${l.size}${l.length ? `&l=${l.length}` : ""}` as never} className="block aspect-[4/5] overflow-hidden bg-plate">
                    <ProductVisual product={p} colorId={l.colorId} sizes="132px" thumb />
                  </Link>
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="label text-caption-sm text-ink-3">{brand?.name}</p>
                        <p className="mt-1.5 text-body-sm">{p.name}</p>
                        <p className="mt-0.5 text-meta-sm text-ink-3">{color.name}</p>
                      </div>
                      <p className="num text-body-sm font-medium">{formatKM(l.unitPrice * l.qty)}</p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
                      <label className="grid gap-1">
                        <span className="label text-micro text-ink-3">{isWL ? "Struk" : "Dužina"}</span>
                        <select className={selectCls} value={l.size} onChange={(e) => changeVariant(l.id, { size: e.target.value })}>
                          {sizes.map((s) => (
                            <option key={s} value={s}>
                              {isWL ? `W${s}` : `${s} cm`}
                              {variantStock(s, l.length) === 0 ? " (nije dostupno)" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      {isWL && (
                        <label className="grid gap-1">
                          <span className="label text-micro text-ink-3">Dužina</span>
                          <select className={selectCls} value={l.length} onChange={(e) => changeVariant(l.id, { length: e.target.value })}>
                            {p.lengths.map((len) => (
                              <option key={len.length} value={len.length}>
                                L{len.length}
                                {variantStock(l.size, len.length) === 0 ? " (nije dostupno)" : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <div className="grid gap-1">
                        <span className="label text-micro text-ink-3">Količina</span>
                        <div className="flex h-11 items-stretch border border-line">
                          <button type="button" aria-label="Smanji količinu" disabled={l.qty <= 1} onClick={() => setQty(l.id, l.qty - 1)} className="grid w-11 place-items-center disabled:text-ghost">
                            <IconMinus size={14} />
                          </button>
                          <output className="num grid w-7 place-items-center text-meta" aria-live="polite">
                            {l.qty}
                          </output>
                          <button type="button" aria-label="Povećaj količinu" disabled={l.qty >= max} onClick={() => setQty(l.id, l.qty + 1)} className="grid w-11 place-items-center disabled:text-ghost">
                            <IconPlus size={14} />
                          </button>
                        </div>
                      </div>
                      <button type="button" onClick={() => remove(l.id)} className="label link ml-auto self-center text-ink-3" aria-label={`Ukloni ${p.name} iz korpe`}>
                        Ukloni
                      </button>
                    </div>

                    {issue && (
                      <p role="alert" className="mt-4 flex flex-wrap items-center gap-2 text-meta-sm">
                        <span aria-hidden="true" className="block size-1.5 bg-red" />
                        {issue.text}
                        {issue.kind === "short" && (
                          <button type="button" className="link" onClick={() => setQty(l.id, max)}>
                            Postavi na {max}
                          </button>
                        )}
                      </p>
                    )}
                    {fitNote && (
                      <p className="mt-4 flex items-start gap-2 text-meta-sm text-ink-2">
                        <IconTape size={15} className="mt-0.5 shrink-0" />
                        <span>
                          {fitNote.text}{" "}
                          {!fitNote.ok && variantStock(fitNote.pick.size, fitNote.pick.length) > 0 && (
                            <button type="button" className="link text-ink" onClick={() => changeVariant(l.id, { size: fitNote.pick.size, length: fitNote.pick.length })}>
                              Zamijeni
                            </button>
                          )}
                        </span>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <aside aria-labelledby="sazetak" className="lg:col-span-5">
            <div className="bg-stone p-6 lg:sticky lg:top-28 md:p-8">
              <h2 id="sazetak" className="label">
                Pregled narudžbe
              </h2>
              <dl className="num mt-6 grid gap-3 text-meta">
                <div className="flex justify-between">
                  <dt className="text-ink-2">Međuzbir</dt>
                  <dd>{formatKM(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-2">Dostava kurirom</dt>
                  <dd>{formatKM(shipping)}</dd>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-ink/15 pt-4">
                  <dt>Ukupno</dt>
                  <dd className="text-[1.5rem] font-medium">{formatKM(subtotal + shipping)}</dd>
                </div>
              </dl>
              {blocked && (
                <p role="alert" className="mt-5 text-meta-sm">
                  {orderIssue ?? "Prije narudžbe uskladite označene artikle."}
                </p>
              )}
              {blocked ? (
                <button type="button" disabled className="btn btn-ink mt-6 w-full">
                  Nastavi na narudžbu
                </button>
              ) : (
                <Link href="/narudzba" className="btn btn-red mt-6 w-full">
                  Nastavi na narudžbu
                </Link>
              )}
              <ChatAsk about="narudžbu iz korpe" className="mt-5" />
              <ul className="mt-6 grid gap-2.5 text-meta-sm text-ink-2">
                <li className="flex items-center gap-3">
                  <IconCash size={16} className="shrink-0" /> Plaćanje pouzećem, gotovinom kuriru
                </li>
                <li className="flex items-center gap-3">
                  <IconTruck size={16} className="shrink-0" /> Dostava kurirskom službom širom BiH
                </li>
                {settings.exchange && (
                  <li className="flex items-center gap-3">
                    <IconSwap size={16} className="shrink-0" /> {settings.exchange.short}
                  </li>
                )}
              </ul>
            </div>
            <Link href="/farmerke" className="label link mt-6 inline-block text-ink-3">
              Nastavi kupovinu
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
