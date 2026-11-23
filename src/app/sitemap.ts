import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { siteUrl } from "@/lib/shop/config";
import { HELP_PAGES } from "@/components/site/info-page";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, brands } = await getCatalog();
  const page = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: `${siteUrl}${path}`, priority });
  return [
    page("/", 1),
    page("/farmerke", 0.9),
    page("/pantalone", 0.8),
    page("/kaisevi", 0.7),
    page("/mjera", 0.8),
    ...brands.filter((b) => products.some((p) => p.brandId === b.id)).map((b) => page(`/brend/${b.id}`, 0.7)),
    ...products.map((p) => ({ ...page(`/proizvod/${p.slug}`, 0.8), ...(p.updatedAt ? { lastModified: p.updatedAt } : {}) })),
    ...HELP_PAGES.map((h) => page(h.href, 0.4)),
  ];
}
