import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/catalog/repository";
import { siteUrl } from "@/lib/shop/config";
import { HELP_PAGES } from "@/components/site/info-page";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getProducts();
  const page = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: `${siteUrl}${path}`, priority });
  return [
    page("/", 1),
    page("/katalog?kategorija=farmerke", 0.9),
    page("/katalog?kategorija=pantalone", 0.8),
    page("/katalog?kategorija=kaisevi", 0.7),
    page("/mjera", 0.8),
    ...products.map((p) => page(`/proizvod/${p.slug}`, 0.8)),
    ...HELP_PAGES.map((h) => page(h.href, 0.4)),
  ];
}
