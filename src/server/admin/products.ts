import "server-only";
import { likeTerm } from "@/lib/admin/like";
import { and, asc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { ProductInput, productErrors, variantSku, type ProductInputRaw } from "@/lib/admin/product-input";
import type { DbOrTx } from "../db/client";
import { brands, orderLines, productColors, productImages, productLengths, productMeasurements, products, variants } from "../db/schema";

export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; reason: "needs_confirm"; removals: { sku: string; label: string; stock: number; hasOrders: boolean }[] }
  | { ok: false; reason: "invalid"; errors: Record<string, string> };

const comboKey = (colorId: string, size: string, length?: string | null) => `${colorId}|${size}|${length ?? ""}`;

/** Everything the edit form needs, in the form's own shape. */
export async function getProductForEdit(db: DbOrTx, id: string): Promise<ProductInput | null> {
  const [p] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!p) return null;
  const [colors, images, measures, lengths, vs] = await Promise.all([
    db.select().from(productColors).where(eq(productColors.productId, id)).orderBy(asc(productColors.sort)),
    db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.sort)),
    db.select().from(productMeasurements).where(eq(productMeasurements.productId, id)).orderBy(asc(productMeasurements.sort)),
    db.select().from(productLengths).where(eq(productLengths.productId, id)).orderBy(asc(productLengths.sort)),
    db.select().from(variants).where(and(eq(variants.productId, id), eq(variants.active, true))).orderBy(asc(variants.sort)),
  ]);
  const nn = <T,>(v: T | null) => (v === null ? undefined : v);
  return {
    id: p.id,
    slug: p.slug,
    brandId: p.brandId,
    category: p.category,
    name: p.name,
    tagline: p.tagline,
    description: p.description,
    cut: p.cut,
    rise: p.rise,
    sizeSystem: p.sizeSystem,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    isNew: p.isNew,
    status: p.status,
    fabric: p.fabric,
    care: p.care,
    colors: colors.map((c) => ({ id: c.colorId, name: c.name, swatch: c.swatch, family: c.family as ProductInput["colors"][number]["family"] })),
    sizes: [...new Set(vs.map((v) => v.size))].sort((a, b) => Number(a) - Number(b)),
    measurements: measures.map((m) => ({
      size: m.size,
      waist: m.waist,
      hip: nn(m.hip),
      thigh: nn(m.thigh),
      knee: nn(m.knee),
      legOpening: nn(m.legOpening),
      frontRise: nn(m.frontRise),
      backRise: nn(m.backRise),
    })),
    lengths: lengths.map((l) => ({ length: l.length, inseam: l.inseam })),
    stock: vs.map((v) => ({ colorId: v.colorId, size: v.size, ...(v.length ? { length: v.length } : {}), stock: v.stock })),
    stockChanges: [],
    images: images.map((im) => ({
      id: im.id,
      src: im.src,
      alt: im.alt,
      width: im.width,
      height: im.height,
      kind: im.kind,
      demo: im.demo,
      ...(im.colorId ? { colorId: im.colorId } : {}),
    })),
  };
}

/**
 * Validates and stores a product with its colours, sizes, measurements, lengths, images and
 * variants. Variants follow colours × sizes × lengths: new combinations start at 0 pieces;
 * removing combinations that hold stock or have been sold needs `confirmRemovals`, after which
 * unsold ones are deleted and sold ones are disabled (kept for order history, never sold again).
 */
export async function saveProduct(db: DbOrTx, raw: ProductInputRaw, opts: { confirmRemovals: boolean }): Promise<SaveResult> {
  const parsed = ProductInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid", errors: productErrors(parsed.error) };
  const input = parsed.data;
  const id = input.id ?? input.slug;

  const [taken] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(or(eq(products.slug, input.slug), eq(products.id, input.slug)), ne(products.id, id)))
    .limit(1);
  if (taken) return { ok: false, reason: "invalid", errors: { slug: "Ova adresa je već zauzeta." } };
  if (!input.id) {
    const [exists] = await db.select({ id: products.id }).from(products).where(eq(products.id, id)).limit(1);
    if (exists) return { ok: false, reason: "invalid", errors: { slug: "Ova adresa je već zauzeta." } };
  }
  const [brand] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, input.brandId)).limit(1);
  if (!brand) return { ok: false, reason: "invalid", errors: { brandId: "Izabrani brend ne postoji." } };

  const lengths: (string | null)[] = input.sizeSystem === "WL" ? input.lengths.map((l) => l.length) : [null];
  const wanted = input.colors.flatMap((c) => input.sizes.flatMap((s) => lengths.map((l) => ({ colorId: c.id, size: s, length: l }))));
  const wantedKeys = new Set(wanted.map((w) => comboKey(w.colorId, w.size, w.length)));
  const changes = new Map(input.stockChanges.map((c) => [comboKey(c.colorId, c.size, c.length), c]));
  const colorName = (id: string) => input.colors.find((c) => c.id === id)?.name ?? id;

  try {
  return await db.transaction(async (tx) => {
    const existing = input.id ? await tx.select().from(variants).where(eq(variants.productId, id)) : [];
    const removed = existing.filter((v) => v.active && !wantedKeys.has(comboKey(v.colorId, v.size, v.length)));
    const sold = new Set(
      removed.length
        ? (
            await tx
              .selectDistinct({ sku: orderLines.sku })
              .from(orderLines)
              .where(
                inArray(
                  orderLines.sku,
                  removed.map((r) => r.sku),
                ),
              )
          ).map((r) => r.sku)
        : [],
    );
    const risky = removed.filter((v) => v.stock > 0 || sold.has(v.sku));
    if (risky.length && !opts.confirmRemovals) {
      return {
        ok: false as const,
        reason: "needs_confirm" as const,
        removals: risky.map((v) => ({
          sku: v.sku,
          label: `${input.colors.find((c) => c.id === v.colorId)?.name ?? v.colorId} · W${v.size}${v.length ? ` L${v.length}` : ""}`,
          stock: v.stock,
          hasOrders: sold.has(v.sku),
        })),
      };
    }

    const row = {
      slug: input.slug,
      brandId: input.brandId,
      category: input.category,
      name: input.name,
      tagline: input.tagline,
      description: input.description,
      cut: input.cut ?? null,
      rise: input.rise ?? null,
      sizeSystem: input.sizeSystem,
      price: input.price,
      compareAtPrice: input.compareAtPrice ?? null,
      isNew: input.isNew,
      status: input.status,
      fabric: input.fabric,
      care: input.care || null,
      updatedAt: new Date(),
    };
    if (input.id) await tx.update(products).set(row).where(eq(products.id, id));
    else {
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${products.sort}), 0)`.mapWith(Number) }).from(products);
      await tx.insert(products).values({ id, ...row, sort: max + 1 });
    }

    await tx.delete(productColors).where(eq(productColors.productId, id));
    await tx.insert(productColors).values(input.colors.map((c, i) => ({ productId: id, colorId: c.id, name: c.name, swatch: c.swatch, family: c.family, sort: i })));
    await tx.delete(productMeasurements).where(eq(productMeasurements.productId, id));
    if (input.measurements.length) await tx.insert(productMeasurements).values(input.measurements.map((m, i) => ({ productId: id, ...m, sort: i })));
    await tx.delete(productLengths).where(eq(productLengths.productId, id));
    if (input.sizeSystem === "WL" && input.lengths.length)
      await tx.insert(productLengths).values(input.lengths.map((l, i) => ({ productId: id, length: l.length, inseam: l.inseam, sort: i })));

    // Images: keep the ones still listed (new order, colour, kind, alt), drop the rest.
    const keepIds = input.images.map((im) => im.id);
    await tx
      .delete(productImages)
      .where(keepIds.length ? and(eq(productImages.productId, id), notInArray(productImages.id, keepIds)) : eq(productImages.productId, id));
    for (const [i, im] of input.images.entries()) {
      await tx
        .update(productImages)
        .set({ sort: i, alt: im.alt, kind: im.kind, colorId: im.colorId ?? null, pending: false })
        .where(and(eq(productImages.id, im.id), eq(productImages.productId, id)));
    }

    // Variants: removals first, then update kept ones, then add new ones after the current last position.
    for (const v of removed) {
      if (sold.has(v.sku)) await tx.update(variants).set({ active: false, stock: 0 }).where(eq(variants.sku, v.sku));
      else await tx.delete(variants).where(eq(variants.sku, v.sku));
    }
    let nextSort = existing.reduce((m, v) => Math.max(m, v.sort), -1) + 1;
    for (const w of wanted) {
      const key = comboKey(w.colorId, w.size, w.length);
      const found = existing.find((v) => comboKey(v.colorId, v.size, v.length) === key);
      const change = changes.get(key);
      if (found) {
        if (!found.active) await tx.update(variants).set({ active: true }).where(eq(variants.sku, found.sku));
        if (change) {
          // Compare-and-set: only if the stock is still what the owner saw (a sale may have changed it).
          const done = await tx
            .update(variants)
            .set({ stock: change.next })
            .where(change.expected === null ? eq(variants.sku, found.sku) : and(eq(variants.sku, found.sku), eq(variants.stock, change.expected)))
            .returning({ sku: variants.sku });
          if (done.length === 0) throw new StockConflict(`${colorName(w.colorId)} · W${w.size}${w.length ? ` L${w.length}` : ""}`);
        }
      } else {
        await tx.insert(variants).values({ sku: variantSku(id, w.colorId, w.size, w.length), productId: id, colorId: w.colorId, size: w.size, length: w.length, stock: change?.next ?? 0, sort: nextSort++ });
      }
    }
    return { ok: true as const, id };
  });
  } catch (e) {
    if (e instanceof StockConflict)
      return { ok: false, reason: "invalid", errors: { stock: `Zalihe za ${e.message} su se u međuvremenu promijenile (npr. prodaja). Osvježite stranicu i unesite količinu ponovo.` } };
    throw e;
  }
}

class StockConflict extends Error {}

/** Deletes a product that was never sold; archives one that was (kept for order history). */
export async function removeProduct(db: DbOrTx, id: string): Promise<"deleted" | "archived"> {
  const [line] = await db.select({ id: orderLines.id }).from(orderLines).where(eq(orderLines.productId, id)).limit(1);
  if (line) {
    await db.update(products).set({ status: "archived", updatedAt: new Date() }).where(eq(products.id, id));
    return "archived";
  }
  await db.delete(products).where(eq(products.id, id));
  return "deleted";
}

export type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  category: string;
  price: number;
  compareAtPrice: number | null;
  status: "draft" | "published" | "archived";
  stock: number;
  image: string | null;
};

export async function listProductsAdmin(db: DbOrTx, opts: { q?: string; category?: string; status?: string } = {}): Promise<AdminProductRow[]> {
  const conds: SQL[] = [];
  if (opts.category === "farmerke" || opts.category === "pantalone" || opts.category === "kaisevi") conds.push(eq(products.category, opts.category));
  if (opts.status === "draft" || opts.status === "published" || opts.status === "archived") conds.push(eq(products.status, opts.status));
  const q = opts.q?.trim().slice(0, 80);
  if (q) conds.push(or(ilike(products.name, likeTerm(q)), ilike(brands.name, likeTerm(q)), ilike(products.slug, likeTerm(q)))!);
  return db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      brandName: brands.name,
      category: products.category,
      price: products.price,
      compareAtPrice: products.compareAtPrice,
      status: products.status,
      stock: sql<number>`coalesce((select sum(${variants.stock}) from ${variants} where ${variants.productId} = ${products.id} and ${variants.active}), 0)`.mapWith(Number),
      image: sql<string | null>`(select ${productImages.src} from ${productImages} where ${productImages.productId} = ${products.id} order by ${productImages.sort} limit 1)`,
    })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(products.sort), asc(products.name));
}
