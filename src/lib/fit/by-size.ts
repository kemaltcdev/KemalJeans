import type { Brand } from "@/lib/catalog/schema";
import { adviseSize, type FitProduct } from "./engine";

/**
 * Which W each brand gives for a waist in cm (the home page's quick answer). A brand whose
 * models land in different sizes is named with the model ("Moro Denim Lino"), so the list
 * never seems to say the same brand is two sizes at once.
 */
export function groupBySize(products: (FitProduct & { name: string })[], brands: Brand[], waist: number) {
  const hits: { size: string; brand: string; model: string }[] = [];
  for (const p of products) {
    const a = adviseSize(p, { preference: "true", body: { waist } }, brands);
    if (a.status !== "ok") continue;
    hits.push({ size: a.pick.size, brand: brands.find((b) => b.id === p.brandId)?.name ?? "", model: p.name });
  }
  const sizesOf = new Map<string, Set<string>>();
  for (const h of hits) sizesOf.set(h.brand, (sizesOf.get(h.brand) ?? new Set<string>()).add(h.size));
  const bySize = new Map<string, string[]>();
  for (const h of hits) {
    const name = (sizesOf.get(h.brand)?.size ?? 0) > 1 ? `${h.brand} ${h.model}` : h.brand;
    const list = bySize.get(h.size) ?? [];
    if (!list.includes(name)) list.push(name);
    bySize.set(h.size, list);
  }
  return [...bySize.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([size, names]) => ({ size, names }));
}
