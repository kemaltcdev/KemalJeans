import Link from "next/link";
import { ViewTransition } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { CUT_LABEL, formatKM, dec, plural } from "@/lib/format";
import { MeasuredOverlay, ProductVisual } from "@/components/product/product-visual";
import { SaveButton } from "@/components/site/save-button";

export type CardStatus = { text: string; tone: "ok" | "ghost" | "rec" } | null;

/** Swatches shown on a card before the rest collapse into "+n". */
const SWATCHES = 4;

export function ProductCard({
  product,
  brand,
  href,
  status = null,
  colorId,
  preload = false,
  morph = true,
  note,
  sizes = "(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 50vw",
  fill = false,
}: {
  product: Product;
  brand?: Brand;
  href: string;
  status?: CardStatus;
  colorId?: string;
  preload?: boolean;
  /** Shared image morph into the product page; off for rows that may repeat a product already on the page. */
  morph?: boolean;
  /** One measured fact under the price, e.g. sizes in stock and the thigh in cm. */
  note?: string;
  /** Image `sizes` when the card is not a regular grid cell (e.g. the large lead card). */
  sizes?: string;
  /** From md up the image grows to fill the grid cell's height (a lead card spanning two rows). */
  fill?: boolean;
}) {
  const detail = [
    product.cut ? CUT_LABEL[product.cut] : null,
    product.fabric.weightOz ? `${dec(product.fabric.weightOz)} oz` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const colors = product.colors;
  const shown = colorId ? colors.find((c) => c.id === colorId) : undefined;
  const visual = (
    <div className="h-full w-full transition-transform duration-[1200ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]">
      <ProductVisual product={product} colorId={colorId} preload={preload} sizes={sizes} />
    </div>
  );

  return (
    <article className={`group relative ${fill ? "md:flex md:h-full md:flex-col" : ""}`}>
      <Link href={href as never} className={`block ${fill ? "md:flex md:flex-1 md:flex-col" : ""}`}>
        <div className={`relative overflow-hidden bg-plate ${fill ? "aspect-[4/5] md:aspect-auto md:min-h-0 md:flex-1" : "aspect-[4/5]"}`}>
          {morph ? <ViewTransition name={`p-${product.id}`} share="morph" default="none">{visual}</ViewTransition> : visual}
          <MeasuredOverlay product={product} colorId={colorId} />
          {(product.isNew || product.compareAtPrice) && (
            <span
              className={`label absolute top-2 left-2 px-2 py-1 text-micro md:top-3 md:left-3 md:px-2.5 md:py-1.5 md:text-caption-sm ${
                product.compareAtPrice ? "bg-red text-white" : "bg-ink text-paper"
              }`}
            >
              {product.compareAtPrice ? "Sniženo" : "Novo"}
            </span>
          )}
        </div>
        <div className="pt-3 md:pt-4">
          <p className="label text-ink">{brand?.name}</p>
          <h3 className="mt-1 text-body-sm leading-snug text-ink md:text-[1rem]">{product.name}</h3>
          {detail && <p className="mt-0.5 text-meta-sm text-ink-3">{detail}</p>}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <p className="num flex flex-wrap items-baseline gap-x-2 text-body-sm font-medium md:text-[1rem]">
              {product.compareAtPrice ? (
                <>
                  <span className="whitespace-nowrap text-red">{formatKM(product.price)}</span>
                  <s className="text-meta-sm font-normal whitespace-nowrap text-ink-3">
                    <span className="sr-only">Prije: </span>
                    {formatKM(product.compareAtPrice)}
                  </s>
                </>
              ) : (
                <span className="whitespace-nowrap">{formatKM(product.price)}</span>
              )}
            </p>
            {colors.length > 1 && (
              <p className="flex shrink-0 items-center gap-1" title={colors.map((c) => c.name).join(", ")}>
                <span className="sr-only">
                  {colors.length} {plural(colors.length, "boja", "boje", "boja")}
                </span>
                {colors.slice(0, SWATCHES).map((c) => (
                  <span
                    key={c.id}
                    aria-hidden="true"
                    className={`block size-2.5 border ${shown?.id === c.id ? "border-ink" : "border-ink/15"}`}
                    style={{ background: c.swatch }}
                  />
                ))}
                {colors.length > SWATCHES && (
                  <span aria-hidden="true" className="num ml-0.5 text-caption-sm text-ink-3">
                    +{colors.length - SWATCHES}
                  </span>
                )}
              </p>
            )}
          </div>
          {note && <p className="num mt-1.5 text-meta-sm text-ink-2">{note}</p>}
        </div>
      </Link>
      <SaveButton productId={product.id} name={`${brand?.name ?? ""} ${product.name}`.trim()} />
      {status && (
        <p
          className={`num mt-2 flex items-center gap-2 text-caption ${status.tone === "ghost" ? "text-ink-3" : "text-ink"}`}
        >
          <span
            aria-hidden="true"
            className={`block size-[5px] shrink-0 ${status.tone === "rec" ? "bg-red" : status.tone === "ok" ? "bg-ok" : "bg-ghost"}`}
          />
          {status.text}
        </p>
      )}
    </article>
  );
}
