/**
 * Catalog repository: the only module the storefront uses to read the catalog.
 *
 * Reads published products from PostgreSQL (src/server/catalog/load.ts) and
 * caches the result under the "catalog" tag. Admin Server Actions and order
 * placement call revalidateTag("catalog", "max"): the next visit refreshes it (stale-while-revalidate;
 * immediate expiry made the next product prefetch come back truncated in Next 16.4.6).
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/server/db/client";
import { loadCatalog } from "@/server/catalog/load";
import { CATALOG_TAG } from "@/server/cache-tags";
import type { Brand, Catalog, CategoryId, Product } from "./schema";

export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("hours");
  return loadCatalog(db);
}

export async function getProducts(category?: CategoryId): Promise<Product[]> {
  const { products } = await getCatalog();
  return category ? products.filter((p) => p.category === category) : products;
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  return (await getCatalog()).products.find((p) => p.slug === slug);
}

export async function getBrands(): Promise<Brand[]> {
  return (await getCatalog()).brands;
}
