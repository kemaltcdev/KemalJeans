import { cutIds, type Product } from "./schema";

/**
 * Similar models for a product page: same category, then the closest cut
 * (by position on the narrow-to-wide ladder), then the same stretch class,
 * then a nearby price. Other brands win ties, so the row shows alternatives
 * rather than the same label again.
 */
export function similarProducts(product: Product, all: Product[], n = 4): Product[] {
  const cutPos = (p: Product) => (p.cut ? cutIds.indexOf(p.cut) : -1);
  const score = (p: Product) => {
    let s = 0;
    if (product.cut && p.cut) s += 6 - Math.min(6, Math.abs(cutPos(p) - cutPos(product)) * 2);
    if (p.fabric.stretch === product.fabric.stretch) s += 2;
    if (p.brandId !== product.brandId) s += 1;
    s -= Math.abs(p.price - product.price) / 100;
    return s;
  };
  return all
    .filter((p) => p.id !== product.id && p.category === product.category)
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.p);
}

/** Belts to pair with jeans or trousers; none for a belt. */
export function pairedBelts(product: Product, all: Product[], n = 2): Product[] {
  if (product.category === "kaisevi") return [];
  return all
    .filter((p) => p.category === "kaisevi" && p.variants.some((v) => v.stock > 0))
    .sort((a, b) => Number(b.images.length > 0) - Number(a.images.length > 0))
    .slice(0, n);
}
