import "server-only";
import { and, asc, between, eq, ilike, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../db/client";
import { brands, productColors, products, variants } from "../db/schema";

export type StockRow = {
  sku: string;
  productId: string;
  name: string;
  status: "draft" | "published" | "archived";
  color: string;
  swatch: string;
  size: string;
  length: string | null;
  sizeSystem: "WL" | "BELT";
  stock: number;
};

/** Every active variant, optionally only sold out ("nula") or low, 1–2 pieces ("malo"). */
export async function listStock(db: DbOrTx, opts: { filter?: "nula" | "malo"; q?: string } = {}): Promise<StockRow[]> {
  const conds: SQL[] = [eq(variants.active, true)];
  if (opts.filter === "nula") conds.push(eq(variants.stock, 0));
  if (opts.filter === "malo") conds.push(between(variants.stock, 1, 2));
  const q = opts.q?.trim().slice(0, 80);
  if (q) conds.push(or(ilike(products.name, `%${q}%`), ilike(brands.name, `%${q}%`), ilike(variants.sku, `%${q}%`))!);
  const rows = await db
    .select({
      sku: variants.sku,
      productId: variants.productId,
      productName: products.name,
      brandName: brands.name,
      status: products.status,
      color: productColors.name,
      swatch: productColors.swatch,
      size: variants.size,
      length: variants.length,
      sizeSystem: products.sizeSystem,
      stock: variants.stock,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(productColors, and(eq(productColors.productId, variants.productId), eq(productColors.colorId, variants.colorId)))
    .where(and(...conds))
    .orderBy(asc(products.sort), asc(products.name), asc(variants.sort));
  return rows.map((r) => ({
    sku: r.sku,
    productId: r.productId,
    name: `${r.brandName} ${r.productName}`,
    status: r.status,
    color: r.color ?? "",
    swatch: r.swatch ?? "#cccccc",
    size: r.size,
    length: r.length,
    sizeSystem: r.sizeSystem,
    stock: r.stock,
  }));
}

const Updates = z.array(z.object({ sku: z.string().min(1).max(200), stock: z.number().int().min(0).max(100000) })).max(5000);
const BAD_QTY = "Količina mora biti cijeli broj 0 ili veći.";

class Missing extends Error {}

/** Sets stock for many variants at once; one bad value or unknown variant changes nothing. */
export async function setStock(db: DbOrTx, updates: { sku: string; stock: number }[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = Updates.safeParse(updates);
  if (!parsed.success) return { ok: false, error: BAD_QTY };
  try {
    await db.transaction(async (tx) => {
      for (const u of parsed.data) {
        const done = await tx.update(variants).set({ stock: u.stock }).where(eq(variants.sku, u.sku)).returning({ sku: variants.sku });
        if (done.length === 0) throw new Missing(u.sku);
      }
    });
  } catch (e) {
    if (e instanceof Missing) return { ok: false, error: `Varijanta ne postoji: ${e.message}.` };
    throw e;
  }
  return { ok: true };
}
