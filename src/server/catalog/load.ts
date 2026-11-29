import "server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { Catalog } from "@/lib/catalog/schema";
import type { DbOrTx } from "../db/client";
import { brands, fitReports, orderExchanges, orderLines, orders, productColors, productImages, productLengths, productMeasurements, products, variants } from "../db/schema";

/** Drops nulls so optional fields come out as "absent", the way the Catalog contract has them. */
function compact<T extends Record<string, unknown>>(o: T) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
}

function groupBy<T, K>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/**
 * Reads the catalog from the database in a fixed number of queries and returns
 * it in the storefront's Catalog shape (validated). By default only published
 * products and active variants are included.
 */
/**
 * The shop (and so every visitor's browser) sees at most this many pieces per size. Enough for
 * the cart limit (5) and "još 2 kom." hints; the real count stays in the database, so a
 * competitor cannot track inventory. Orders always check the real stock.
 */
export const VISIBLE_STOCK = 10;

export async function loadCatalog(db: DbOrTx, opts: { includeUnpublished?: boolean } = {}): Promise<Catalog> {
  const brandRows = await db.select().from(brands).orderBy(asc(brands.sort), asc(brands.name));
  const productRows = await db
    .select()
    .from(products)
    .where(opts.includeUnpublished ? undefined : eq(products.status, "published"))
    .orderBy(asc(products.sort), asc(products.name));
  const ids = productRows.map((p) => p.id);
  if (ids.length === 0) return Catalog.parse({ brands: brandRows.map(toBrand), products: [] });

  const [colors, images, measures, lengths, variantRows, feedback] = await Promise.all([
    db.select().from(productColors).where(inArray(productColors.productId, ids)).orderBy(asc(productColors.sort)),
    // photos uploaded in the editor but not yet saved with the product stay out of the shop
    db.select().from(productImages).where(and(inArray(productImages.productId, ids), eq(productImages.pending, false))).orderBy(asc(productImages.sort)),
    db.select().from(productMeasurements).where(inArray(productMeasurements.productId, ids)).orderBy(asc(productMeasurements.sort)),
    db.select().from(productLengths).where(inArray(productLengths.productId, ids)).orderBy(asc(productLengths.sort)),
    db.select().from(variants).where(inArray(variants.productId, ids)).orderBy(asc(variants.sort)),
    // Real fit feedback, one row per sold line (not cancelled): its size exchanges and the
    // customer's "Kako Vam stoji?" answer.
    db
      .select({
        productId: orderLines.productId,
        small: sql<boolean | null>`bool_or(${orderExchanges.reason} = 'premalo')`,
        large: sql<boolean | null>`bool_or(${orderExchanges.reason} = 'preveliko')`,
        feel: fitReports.feel,
      })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .leftJoin(orderExchanges, eq(orderExchanges.orderLineId, orderLines.id))
      .leftJoin(fitReports, eq(fitReports.orderLineId, orderLines.id))
      .where(and(inArray(orderLines.productId, ids), ne(orders.status, "otkazana")))
      .groupBy(orderLines.productId, orderLines.id, fitReports.feel),
  ]);
  const fit = fitFeedback(feedback);
  const by = {
    colors: groupBy(colors, (r) => r.productId),
    images: groupBy(images, (r) => r.productId),
    measures: groupBy(measures, (r) => r.productId),
    lengths: groupBy(lengths, (r) => r.productId),
    variants: groupBy(
      variantRows.filter((v) => v.active),
      (r) => r.productId,
    ),
  };

  return Catalog.parse({
    brands: brandRows.map(toBrand),
    products: productRows.map((p) =>
      compact({
        id: p.id,
        slug: p.slug,
        brandId: p.brandId,
        category: p.category,
        name: p.name,
        tagline: p.tagline,
        description: p.description,
        cut: p.cut,
        rise: p.rise,
        fabric: p.fabric,
        sizeSystem: p.sizeSystem,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        isNew: p.isNew,
        updatedAt: p.updatedAt.toISOString(),
        care: p.care,
        fitFeedback: fit.get(p.id),
        colors: (by.colors.get(p.id) ?? []).map((c) => ({ id: c.colorId, name: c.name, swatch: c.swatch, family: c.family })),
        images: (by.images.get(p.id) ?? []).map((im) =>
          compact({ src: im.src, alt: im.alt, width: im.width, height: im.height, colorId: im.colorId, kind: im.kind, demo: im.demo }),
        ),
        measurements: (by.measures.get(p.id) ?? []).map((m) =>
          compact({ size: m.size, waist: m.waist, hip: m.hip, thigh: m.thigh, knee: m.knee, legOpening: m.legOpening, frontRise: m.frontRise, backRise: m.backRise }),
        ),
        lengths: (by.lengths.get(p.id) ?? []).map((l) => ({ length: l.length, inseam: l.inseam })),
        variants: (by.variants.get(p.id) ?? []).map((v) => compact({ sku: v.sku, colorId: v.colorId, size: v.size, length: v.length, stock: Math.min(v.stock, VISIBLE_STOCK) })),
      }),
    ),
  });
}

type FeedbackRow = { productId: string | null; small: boolean | null; large: boolean | null; feel: "usko" | "taman" | "siroko" | null };

/** Per model: sold lines, lines whose fit is known, too small, too large. An exchange outranks the answer. */
function fitFeedback(rows: FeedbackRow[]) {
  const out = new Map<string, { orders: number; answers: number; tooSmall: number; tooLarge: number }>();
  for (const r of rows) {
    if (!r.productId) continue;
    const f = out.get(r.productId) ?? { orders: 0, answers: 0, tooSmall: 0, tooLarge: 0 };
    f.orders++;
    const small = r.small ? true : r.large ? false : r.feel === "usko";
    const large = r.small ? false : r.large ? true : r.feel === "siroko";
    if (r.small || r.large || r.feel) f.answers++;
    if (small) f.tooSmall++;
    if (large) f.tooLarge++;
    out.set(r.productId, f);
  }
  return out;
}

function toBrand(b: typeof brands.$inferSelect) {
  return { id: b.id, name: b.name, origin: b.origin, about: b.about, fitNote: b.fitNote, labelOffsetCm: b.labelOffsetCm };
}
