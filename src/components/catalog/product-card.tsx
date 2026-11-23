import Link from "next/link";
import { ViewTransition } from "react";
import type { Brand, Product } from "@/lib/catalog/schema";
import { CUT_LABEL, formatKM, dec } from "@/lib/format";
import { MeasuredOverlay, ProductVisual } from "@/components/product/product-visual";
import { SaveButton } from "@/components/site/save-button";

export type CardStatus = { text: string; tone: "ok" | "ghost" | "rec" } | null;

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
}) {
  const detail = [
    product.cut ? CUT_LABEL[product.cut] : null,
    product.fabric.weightOz ? `${dec(product.fabric.weightOz)} oz` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const colors = product.colors.length;
  const visual = (
    <div className="h-full w-full transition-transform duration-[1200ms] ease-[var(--ease-out-expo)] group-hover:scale-[1.03]">
      <ProductVisual product={product} colorId={colorId} preload={preload} sizes={sizes} />
    </div>
  );

  return (
    <article className="group relative">
      <Link href={href as never} className="block">
        <div className="relative aspect-[4/5] overflow-hidden bg-plate">
          {morph ? <ViewTransition name={`p-${product.id}`} share="morph" default="none">{visual}</ViewTransition> : visual}
          <MeasuredOverlay product={product} colorId={colorId} />
          {(product.isNew || product.compareAtPrice) && (
            <span className={`label absolute top-3 left-3 px-2.5 py-1.5 ${product.compareAtPrice ? "bg-red text-white" : "bg-ink text-paper"}`}>
              {product.compareAtPrice ? "Sniženo" : "Novo"}
            </span>
          )}
        </div>
        <div className="pt-3">
          <p className="label text-ink">{brand?.name}</p>
          <h3 className="mt-1 text-[1rem] leading-snug text-ink">{product.name}</h3>
          {detail && <p className="mt-0.5 text-[0.8125rem] text-ink-3">{detail}</p>}
          <p className="num mt-2.5 text-[1rem] font-semibold">
            {product.compareAtPrice ? (
              <>
                <span className="text-red">{formatKM(product.price)}</span>
                <s className="ml-2 font-normal text-ink-3">{formatKM(product.compareAtPrice)}</s>
              </>
            ) : (
              formatKM(product.price)
            )}
            {colors > 1 && <span className="ml-2 text-[0.75rem] font-normal text-ink-3">· {colors} boje</span>}
          </p>
          {note && <p className="num mt-1.5 text-[0.8125rem] text-ink-2">{note}</p>}
        </div>
      </Link>
      <SaveButton productId={product.id} name={`${brand?.name ?? ""} ${product.name}`.trim()} />
      {status && (
        <p
          className={`num mt-2 flex items-center gap-2 text-[0.75rem] ${status.tone === "ghost" ? "text-ink-3" : "text-ink"}`}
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
