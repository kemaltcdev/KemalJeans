/**
 * Catalog repository: the only module that knows where catalog data lives.
 *
 * Today it validates and serves the local demo catalog. To connect a real
 * catalog, replace `load()` with a fetch to your API / CMS / ERP export and
 * keep the return shapes (they are validated by ./schema.ts either way).
 * The functions are async on purpose so callers do not change.
 */
import { Catalog, type Brand, type CategoryId, type Product } from "./schema";
import { demoCatalog } from "./demo-data";

let cache: Catalog | null = null;

function load(): Catalog {
  if (!cache) cache = Catalog.parse(demoCatalog);
  return cache;
}

export async function getCatalog(): Promise<Catalog> {
  return load();
}

export async function getProducts(category?: CategoryId): Promise<Product[]> {
  const { products } = load();
  return category ? products.filter((p) => p.category === category) : products;
}

export async function getProduct(slug: string): Promise<Product | undefined> {
  return load().products.find((p) => p.slug === slug);
}

export async function getBrands(): Promise<Brand[]> {
  return load().brands;
}
