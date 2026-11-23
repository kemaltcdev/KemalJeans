"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh, revalidateTag } from "next/cache";
import { Settings } from "@/lib/settings/schema";
import { productErrors } from "@/lib/admin/product-input";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { adminCookie } from "@/server/auth/cookie";
import { notifyRestockedAfterResponse } from "@/server/restock";
import { CATALOG_TAG, SETTINGS_TAG } from "@/server/cache-tags";
import { setStock } from "@/server/admin/stock";
import { deleteBrand, saveBrand } from "@/server/admin/brands";
import { saveSettings } from "@/server/settings";
import { changePassword } from "@/server/auth/account";
import { revokeAllSessions } from "@/server/auth/session";
import { randomUUID } from "node:crypto";
import { processUpload, UploadError } from "@/server/media/process";
import { getStorage } from "@/server/media/storage";

export async function setStockAction(updates: { sku: string; stock: number; expected?: number }[]) {
  await requireAdmin();
  const r = await setStock(db, updates);
  if (r.ok) {
    revalidateTag(CATALOG_TAG, "max");
    notifyRestockedAfterResponse();
    refresh();
  }
  return r;
}

export async function saveBrandAction(input: unknown) {
  await requireAdmin();
  const r = await saveBrand(db, input);
  if (r.ok) {
    revalidateTag(CATALOG_TAG, "max");
    refresh();
  }
  return r;
}

export async function deleteBrandAction(id: string) {
  await requireAdmin();
  const r = await deleteBrand(db, String(id).slice(0, 120));
  if (r.ok) {
    revalidateTag(CATALOG_TAG, "max");
    refresh();
  }
  return r;
}

export async function saveSettingsAction(input: unknown): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  await requireAdmin();
  const parsed = Settings.safeParse(input);
  if (!parsed.success) return { ok: false, errors: productErrors(parsed.error) };
  await saveSettings(db, parsed.data);
  // Stale-while-revalidate: immediate expiry (updateTag) of this layout-wide cache made the next
  // product prefetch come back truncated in Next 16.4.6, and client navigation crashed.
  // Shipping shown in checkout is re-checked by the server when the order is placed.
  revalidateTag(SETTINGS_TAG, "max");
  refresh();
  return { ok: true };
}

export async function changePasswordAction(input: { current: string; next: string; repeat: string }) {
  const admin = await requireAdmin();
  if (String(input.next) !== String(input.repeat)) return { ok: false as const, error: "Nove lozinke se ne poklapaju." };
  const r = await changePassword(db, { userId: admin.id, current: String(input.current), next: String(input.next), keepSessionId: admin.sessionId });
  if (r.ok) refresh();
  return r;
}

export async function signOutOthersAction() {
  const admin = await requireAdmin();
  await revokeAllSessions(db, admin.id, admin.sessionId);
  refresh();
}

export async function signOutEverywhereAction() {
  const admin = await requireAdmin();
  await revokeAllSessions(db, admin.id);
  // Clear with the same attributes it was set with: browsers ignore a __Host- cookie without Secure.
  const { name, options } = adminCookie();
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
  redirect("/");
}

/** Uploads one home page photo (WebP, longest side 2400 px); it goes live when Podešavanja are saved. */
export async function uploadHomePhotoAction(form: FormData): Promise<{ ok: true; src: string } | { ok: false; error: string }> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Izaberite fotografiju." };
  try {
    const processed = await processUpload({ bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, size: file.size });
    const { src } = await getStorage().put(`home/${randomUUID()}.webp`, processed.data, "image/webp");
    return { ok: true, src };
  } catch (e) {
    return { ok: false, error: e instanceof UploadError ? e.message : "Fotografija se ne može obraditi." };
  }
}
