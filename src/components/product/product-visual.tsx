import Image from "next/image";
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

/**
 * The product's face: its packshot when we have one, otherwise the measured
 * technical flat on a stone plate with the wash named beside it.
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
  const img = primaryImage(product, colorId);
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
        <span className="px-4 text-center text-[0.75rem] text-ink-3">Fotografija i mjere u pripremi</span>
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
        <span className="absolute bottom-[5%] left-[6%] flex items-center gap-1.5 text-[0.6875rem] text-ink-3">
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
      className="pointer-events-none absolute inset-0 hidden bg-plate opacity-0 transition-opacity duration-500 ease-[var(--ease-soft)] [@media(hover:hover)]:grid [@media(hover:hover)]:group-hover:opacity-100"
    >
      <div className="grid h-full grid-rows-[1fr_auto] px-[16%] pt-[9%] pb-[6%]">
        <GarmentDrawing
          m={m}
          inseam={len.inseam}
          wash={color.swatch}
          selvedge={product.fabric.selvedge}
          title=""
          className="mx-auto h-full w-auto max-w-full"
          animate={false}
        />
        <p className="num mt-3 text-center text-[0.6875rem] whitespace-nowrap text-ink-2">
          W{m.size} · struk {dec(m.waist)}
          {m.thigh ? ` · bedro ${dec(m.thigh)}` : ""}
          {m.legOpening ? ` · nogavica ${dec(m.legOpening)}` : ""} cm
        </p>
      </div>
    </div>
  );
}
