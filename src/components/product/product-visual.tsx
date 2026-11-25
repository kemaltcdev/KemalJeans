import Image from "next/image";
import { Fragment } from "react";
import type { Product } from "@/lib/catalog/schema";
import { dec } from "@/lib/format";
import { GarmentDrawing } from "./garment-drawing";

/** Representative measured size for drawings: middle of the run. */
export function midSize(product: Product) {
  const ms = product.measurements;
  return ms.find((m) => m.size === "32") ?? ms[Math.floor(ms.length / 2)];
}

/**
 * Only a single-garment packshot of this exact colour may stand for the
 * product. On-body and detail shots belong in the product gallery, never on
 * a card or a cart line.
 */
export function primaryImage(product: Product, colorId?: string) {
  const cid = colorId ?? product.colors[0]?.id;
  return (
    product.images.find((i) => i.kind === "packshot" && i.colorId === cid) ??
    product.images.find((i) => i.kind === "packshot" && !i.colorId)
  );
}

/** A measured flat can stand in for a photo only when the model has sizes and lengths. */
function canDraw(product: Product) {
  return Boolean(midSize(product) && product.lengths.length > 0);
}

/**
 * The photo a card shows. The packshot first; a measured pair without one gets its
 * technical flat (undefined here). Only when no flat can be drawn (belts, a pair not
 * measured yet) does a detail or on-body photo of this colour stand in: a real photo
 * beats a "Fotografija u pripremi" plate that is not true.
 */
export function cardImage(product: Product, colorId?: string) {
  const packshot = primaryImage(product, colorId);
  if (packshot || canDraw(product)) return packshot;
  const cid = colorId ?? product.colors[0]?.id;
  const ours = product.images.filter((i) => !i.colorId || i.colorId === cid);
  return ours.find((i) => i.kind === "detail") ?? ours[0];
}

/**
 * The product's face: its packshot when we have one, otherwise the measured
 * technical flat on a stone plate with the wash named beside it; with neither,
 * the best other photo of this colour (see cardImage).
 */
export function ProductVisual({
  product,
  colorId,
  sizes,
  preload = false,
  className = "",
  thumb = false,
}: {
  product: Product;
  colorId?: string;
  sizes: string;
  preload?: boolean;
  className?: string;
  /** Small thumbnail: drawing only, no wash label. */
  thumb?: boolean;
}) {
  const img = cardImage(product, colorId);
  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];
  if (img) {
    return (
      <Image
        src={img.src}
        alt={img.alt}
        width={img.width}
        height={img.height}
        sizes={sizes}
        quality={75}
        loading={preload ? "eager" : "lazy"}
        fetchPriority={preload ? "high" : undefined}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  const m = midSize(product);
  const len = product.lengths[Math.min(1, product.lengths.length - 1)];
  if (!m || !len) {
    return (
      <div className={`grid h-full w-full place-items-center bg-plate ${className}`}>
        <span className="px-4 text-center text-caption text-ink-3">Fotografija i mjere u pripremi</span>
      </div>
    );
  }
  return (
    <div className={`relative grid h-full w-full place-items-center bg-plate ${thumb ? "p-[12%]" : "px-[18%] pt-[10%] pb-[14%]"} ${className}`}>
      <GarmentDrawing
        m={m}
        inseam={len.inseam}
        wash={color.swatch}
        selvedge={product.fabric.selvedge}
        title={`Tehnički crtež: ${product.name}, ${color.name}`}
        className="h-full w-auto max-w-full"
        animate={false}
      />
      {!thumb && (
        <span className="absolute bottom-[5%] left-[6%] flex items-center gap-1.5 text-caption-sm text-ink-3">
          <span aria-hidden="true" className="block size-2.5 border border-ink/15" style={{ background: color.swatch }} />
          {color.name}
        </span>
      )}
    </div>
  );
}

/**
 * Desktop hover: the packshot gives way to the pair's measured flat with the
 * three numbers that tell cuts apart. Hidden on touch devices.
 */
export function MeasuredOverlay({ product, colorId }: { product: Product; colorId?: string }) {
  const m = midSize(product);
  const len = product.lengths.find((l) => l.length === "32") ?? product.lengths[0];
  if (!m || !len || product.sizeSystem !== "WL" || !primaryImage(product, colorId)) return null;
  const color = product.colors.find((c) => c.id === colorId) ?? product.colors[0];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden bg-plate opacity-0 transition-opacity duration-500 ease-[var(--ease-soft)] [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100"
    >
      <div className="grid h-full grid-rows-[minmax(0,1fr)_auto] pt-[9%] pb-[6%]">
        <div className="min-h-0 px-[16%]">
          <GarmentDrawing
            m={m}
            inseam={len.inseam}
            wash={color.swatch}
            selvedge={product.fabric.selvedge}
            title=""
            className="mx-auto h-full w-auto max-w-full"
            animate={false}
          />
        </div>
        {/* each measure keeps its figure; a narrow card wraps between measures, never inside one */}
        <p className="num mt-3 px-3 text-center text-caption-sm text-balance text-ink-2">
          {[`W${m.size} · struk ${dec(m.waist)}`, m.thigh && `bedro ${dec(m.thigh)}`, m.legOpening && `nogavica ${dec(m.legOpening)}`]
            .filter(Boolean)
            .map((part, i, all) => (
              <Fragment key={i}>
                {i > 0 && " · "}
                <span className="whitespace-nowrap">
                  {part}
                  {i === all.length - 1 ? " cm" : ""}
                </span>
              </Fragment>
            ))}
        </p>
      </div>
    </div>
  );
}
