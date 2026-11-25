"use server";

import { refresh, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ProductInputRaw } from "@/lib/admin/product-input";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { audit } from "@/server/admin/log";
import { notifyRestockedAfterResponse } from "@/server/restock";
import { CATALOG_TAG } from "@/server/cache-tags";
import { removeProduct, saveProduct, type SaveResult } from "@/server/admin/products";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { brands, productImages, products } from "@/server/db/schema";
import { processUpload, UploadError } from "@/server/media/process";
import { getStorage } from "@/server/media/storage";
import type { ProductInput } from "@/lib/admin/product-input";

/** Saves the product form; the shop shows the change on its next request. */
export async function saveProductAction(input: ProductInputRaw, confirmRemovals: boolean): Promise<SaveResult> {
  const admin = await requireAdmin();
  const oldId = typeof input?.id === "string" ? input.id : "";
  const [before] = oldId ? await db.select({ price: products.price, compareAtPrice: products.compareAtPrice }).from(products).where(eq(products.id, oldId)).limit(1) : [];
  const result = await saveProduct(db, input, { confirmRemovals: confirmRemovals === true });
  if (result.ok) {
    // Price changes are spelled out: they are what an intruder or a typo costs money with.
    const price = Number(input.price);
    const was = before ? `${before.price} → ${price} KM` : `${price} KM`;
    const sale = before && (before.compareAtPrice ?? null) !== (input.compareAtPrice ?? null) ? `; stara cijena ${before.compareAtPrice ?? "—"} → ${input.compareAtPrice ?? "—"}` : "";
    await audit(admin, before ? "proizvod-izmijenjen" : "proizvod-dodan", result.id, before && Number(before.price) === price && !sale ? "" : `cijena ${was}${sale}`);
    revalidateTag(CATALOG_TAG, "max");
    notifyRestockedAfterResponse();
    refresh();
  }
  return result;
}

export async function removeProductAction(id: string): Promise<void> {
  const admin = await requireAdmin();
  const pid = z.string().min(1).max(120).parse(id);
  await removeProduct(db, pid);
  await audit(admin, "proizvod-uklonjen", pid);
  revalidateTag(CATALOG_TAG, "max");
  redirect("/admin/proizvodi");
}

export type UploadResult = { ok: true; image: ProductInput["images"][number] } | { ok: false; error: string };

/** Stores one photo for an existing product: processed to WebP, saved, and added after the current photos. */
export async function uploadImageAction(productId: string, form: FormData): Promise<UploadResult> {
  const admin = await requireAdmin();
  const pid = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/).safeParse(productId);
  if (!pid.success) return { ok: false, error: "Proizvod ne postoji." };
  const [product] = await db
    .select({ name: products.name, brand: brands.name })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(eq(products.id, pid.data))
    .limit(1);
  if (!product) return { ok: false, error: "Proizvod ne postoji. Sačuvajte ga prije dodavanja fotografija." };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Izaberite fotografiju." };

  let processed;
  try {
    processed = await processUpload({ bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, size: file.size });
  } catch (e) {
    return { ok: false, error: e instanceof UploadError ? e.message : "Fotografija se ne može obraditi." };
  }
  const key = `products/${pid.data}/${randomUUID()}.webp`;
  const storage = getStorage();
  const { src } = await storage.put(key, processed.data, "image/webp");
  let row;
  try {
    const [{ next }] = await db
      .select({ next: sql<number>`coalesce(max(${productImages.sort}) + 1, 0)`.mapWith(Number) })
      .from(productImages)
      .where(eq(productImages.productId, pid.data));
    // pending: the shop shows it only once the owner saves the product with this photo
    [row] = await db
      .insert(productImages)
      .values({ productId: pid.data, kind: "packshot", src, alt: `${product.brand} ${product.name}`, width: processed.width, height: processed.height, demo: false, sort: next, pending: true })
      .returning();
  } catch (e) {
    await storage.remove(key).catch(() => {}); // no orphan file when the row could not be written
    throw e;
  }
  await audit(admin, "fotografija-proizvoda", pid.data, row.src);
  return { ok: true, image: { id: row.id, src: row.src, alt: row.alt, width: row.width, height: row.height, kind: row.kind, demo: row.demo } };
}
