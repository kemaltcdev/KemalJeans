import "server-only";
import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { BrandInput } from "@/lib/admin/brand-input";
import { slugify } from "@/lib/admin/slug";
import { productErrors } from "@/lib/admin/product-input";
import type { DbOrTx } from "../db/client";
import { brands, products } from "../db/schema";

export async function listBrandsAdmin(db: DbOrTx) {
  return db
    .select({
      id: brands.id,
      name: brands.name,
      origin: brands.origin,
      about: brands.about,
      fitNote: brands.fitNote,
      labelOffsetCm: brands.labelOffsetCm,
      products: sql<number>`(select count(*) from ${products} where ${products.brandId} = ${brands.id})`.mapWith(Number),
    })
    .from(brands)
    .orderBy(asc(brands.sort), asc(brands.name));
}

export async function saveBrand(db: DbOrTx, raw: unknown): Promise<{ ok: true; id: string } | { ok: false; errors: Record<string, string> }> {
  const parsed = BrandInput.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: productErrors(parsed.error) };
  const b = parsed.data;
  const id = b.id ?? slugify(b.name);
  if (!id) return { ok: false, errors: { name: "Naziv mora sadržavati bar jedno slovo ili broj." } };

  const [clash] = await db
    .select({ id: brands.id })
    .from(brands)
    .where(and(sql`lower(${brands.name}) = lower(${b.name})`, ne(brands.id, b.id ?? "")))
    .limit(1);
  if (clash) return { ok: false, errors: { name: "Brend s ovim nazivom već postoji." } };

  const row = { name: b.name, origin: b.origin, about: b.about, fitNote: b.fitNote, labelOffsetCm: b.labelOffsetCm, updatedAt: new Date() };
  if (b.id) {
    const done = await db.update(brands).set(row).where(eq(brands.id, b.id)).returning({ id: brands.id });
    if (done.length === 0) return { ok: false, errors: { name: "Brend ne postoji." } };
  } else {
    const [taken] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, id)).limit(1);
    if (taken) return { ok: false, errors: { name: "Brend s ovim nazivom već postoji." } };
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${brands.sort}), 0)`.mapWith(Number) }).from(brands);
    await db.insert(brands).values({ id, ...row, sort: max + 1 });
  }
  return { ok: true, id };
}

export async function deleteBrand(db: DbOrTx, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const [{ n }] = await db.select({ n: count() }).from(products).where(eq(products.brandId, id));
  if (n > 0) return { ok: false, error: "Brend ima proizvode i ne može se obrisati." };
  await db.delete(brands).where(eq(brands.id, id));
  return { ok: true };
}
