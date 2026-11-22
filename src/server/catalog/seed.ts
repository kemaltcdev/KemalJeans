import "server-only";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { Catalog } from "@/lib/catalog/schema";
import type { DB } from "../db/client";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { brands, productColors, productImages, productLengths, productMeasurements, products, settings, variants } from "../db/schema";

/**
 * Fills an empty database with the demo catalog. Never touches a database that
 * already has brands, so running it twice (or against real data) changes nothing.
 */
export async function seedDemo(db: DB): Promise<{ seeded: boolean }> {
  // Default settings, only if no settings row exists yet.
  await db.insert(settings).values({ id: 1, data: DEFAULT_SETTINGS }).onConflictDoNothing();

  const existing = await db.$count(brands);
  if (existing > 0) return { seeded: false };

  const catalog = Catalog.parse(demoCatalog);
  await db.transaction(async (tx) => {
    await tx.insert(brands).values(
      catalog.brands.map((b, i) => ({
        id: b.id,
        name: b.name,
        origin: b.origin,
        about: b.about,
        fitNote: b.fitNote,
        labelOffsetCm: b.labelOffsetCm,
        sort: i,
      })),
    );
    for (const [i, p] of catalog.products.entries()) {
      await tx.insert(products).values({
        id: p.id,
        slug: p.slug,
        brandId: p.brandId,
        category: p.category,
        name: p.name,
        tagline: p.tagline,
        description: p.description,
        cut: p.cut ?? null,
        rise: p.rise ?? null,
        sizeSystem: p.sizeSystem,
        price: p.price,
        compareAtPrice: p.compareAtPrice ?? null,
        isNew: p.isNew,
        status: "published",
        fabric: p.fabric,
        care: p.care ?? null,
        sort: i,
      });
      await tx.insert(productColors).values(p.colors.map((c, j) => ({ productId: p.id, colorId: c.id, name: c.name, swatch: c.swatch, family: c.family, sort: j })));
      if (p.images.length)
        await tx.insert(productImages).values(
          p.images.map((im, j) => ({
            productId: p.id,
            colorId: im.colorId ?? null,
            kind: im.kind,
            src: im.src,
            alt: im.alt,
            width: im.width,
            height: im.height,
            demo: im.demo,
            sort: j,
          })),
        );
      if (p.measurements.length) await tx.insert(productMeasurements).values(p.measurements.map((m, j) => ({ productId: p.id, ...m, sort: j })));
      if (p.lengths.length) await tx.insert(productLengths).values(p.lengths.map((l, j) => ({ productId: p.id, length: l.length, inseam: l.inseam, sort: j })));
      await tx.insert(variants).values(
        p.variants.map((v, j) => ({ sku: v.sku, productId: p.id, colorId: v.colorId, size: v.size, length: v.length ?? null, stock: v.stock, sort: j })),
      );
    }
  });
  return { seeded: true };
}
