"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ProductInputRaw } from "@/lib/admin/product-input";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { CATALOG_TAG } from "@/server/cache-tags";
import { removeProduct, saveProduct, type SaveResult } from "@/server/admin/products";

/** Saves the product form; the shop shows the change on its next request. */
export async function saveProductAction(input: ProductInputRaw, confirmRemovals: boolean): Promise<SaveResult> {
  await requireAdmin();
  const result = await saveProduct(db, input, { confirmRemovals: confirmRemovals === true });
  if (result.ok) {
    updateTag(CATALOG_TAG);
    refresh();
  }
  return result;
}

export async function removeProductAction(id: string): Promise<void> {
  await requireAdmin();
  const pid = z.string().min(1).max(120).parse(id);
  await removeProduct(db, pid);
  updateTag(CATALOG_TAG);
  redirect("/admin/proizvodi");
}
