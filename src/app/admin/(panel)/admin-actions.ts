"use server";

import { audit } from "@/server/admin/log";
import { securityNotice } from "@/server/admin/audit";
import { sendMail } from "@/server/mail";
import { clientMeta, type CurrentAdmin } from "@/server/auth/current";
import { inArray } from "drizzle-orm";
import { variants } from "@/server/db/schema";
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
import { readSettings, saveSettings } from "@/server/settings";
import { changePassword, disableTwoFactor, enableTwoFactor } from "@/server/auth/account";
import { generateTotpSecret, otpauthUri } from "@/server/auth/totp";
import QRCode from "qrcode";
import { revokeAllSessions } from "@/server/auth/session";
import { randomUUID } from "node:crypto";
import { processUpload, UploadError } from "@/server/media/process";
import { getStorage } from "@/server/media/storage";

export async function setStockAction(updates: { sku: string; stock: number; expected?: number }[]) {
  const admin = await requireAdmin();
  const skus = Array.isArray(updates) ? updates.slice(0, 500).map((u) => String(u?.sku ?? "")) : [];
  const before = skus.length ? await db.select({ sku: variants.sku, stock: variants.stock }).from(variants).where(inArray(variants.sku, skus)) : [];
  const r = await setStock(db, updates);
  if (r.ok) {
    const old = new Map(before.map((v) => [v.sku, v.stock]));
    await audit(admin, "zalihe", `${updates.length} ${updates.length === 1 ? "artikal" : "artikala"}`, updates.map((u) => `${u.sku}: ${old.get(u.sku) ?? "?"} → ${u.stock}`).join("; "));
    revalidateTag(CATALOG_TAG, "max");
    notifyRestockedAfterResponse();
    refresh();
  }
  return r;
}

export async function saveBrandAction(input: unknown) {
  const admin = await requireAdmin();
  const r = await saveBrand(db, input);
  if (r.ok) {
    await audit(admin, "brend-sacuvan", String((input as { name?: unknown })?.name ?? ""));
    revalidateTag(CATALOG_TAG, "max");
    refresh();
  }
  return r;
}

export async function deleteBrandAction(id: string) {
  const admin = await requireAdmin();
  const r = await deleteBrand(db, String(id).slice(0, 120));
  if (r.ok) {
    await audit(admin, "brend-obrisan", String(id));
    revalidateTag(CATALOG_TAG, "max");
    refresh();
  }
  return r;
}

export async function saveSettingsAction(input: unknown): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  const admin = await requireAdmin();
  const parsed = Settings.safeParse(input);
  if (!parsed.success) return { ok: false, errors: productErrors(parsed.error) };
  const before = await readSettings(db);
  await saveSettings(db, parsed.data);
  const changed = (Object.keys(parsed.data) as (keyof typeof parsed.data)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(parsed.data[k]));
  if (changed.length) {
    const shipping = changed.includes("shippingKM") ? ` (dostava ${before.shippingKM} → ${parsed.data.shippingKM} KM)` : "";
    await audit(admin, "podesavanja", changed.join(", "), `Promijenjeno: ${changed.join(", ")}${shipping}`);
  }
  // Stale-while-revalidate: immediate expiry (updateTag) of this layout-wide cache made the next
  // product prefetch come back truncated in Next 16.4.6, and client navigation crashed.
  // Shipping shown in checkout is re-checked by the server when the order is placed.
  revalidateTag(SETTINGS_TAG, "max");
  refresh();
  return { ok: true };
}

export async function changePasswordAction(input: { current: string; next: string; repeat: string }) {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  if (String(input.next) !== String(input.repeat)) return { ok: false as const, error: "Nove lozinke se ne poklapaju." };
  const r = await changePassword(db, { userId: admin.id, current: String(input.current), next: String(input.next), keepSessionId: admin.sessionId });
  if (r.ok) {
    await notice(admin, "lozinka-promijenjena");
    refresh();
  }
  return r;
}

export async function signOutOthersAction() {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  await revokeAllSessions(db, admin.id, admin.sessionId);
  await audit(admin, "odjava-ostalih");
  refresh();
}

export async function signOutEverywhereAction() {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  await revokeAllSessions(db, admin.id);
  await notice(admin, "odjava-svuda");
  // Clear with the same attributes it was set with: browsers ignore a __Host- cookie without Secure.
  const { name, options } = adminCookie();
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
  redirect("/");
}

/** Uploads one home page photo (WebP, longest side 2400 px); it goes live when Podešavanja are saved. */
export async function uploadHomePhotoAction(form: FormData): Promise<{ ok: true; src: string } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Izaberite fotografiju." };
  try {
    const processed = await processUpload({ bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, size: file.size });
    const { src } = await getStorage().put(`home/${randomUUID()}.webp`, processed.data, "image/webp");
    await audit(admin, "fotografija-pocetna", src);
    return { ok: true, src };
  } catch (e) {
    return { ok: false, error: e instanceof UploadError ? e.message : "Fotografija se ne može obraditi." };
  }
}

/** Step 1 of two-step login: a fresh key and its QR code. Nothing is saved until a code confirms it. */
export async function startTwoFactorAction(): Promise<{ secret: string; qr: string }> {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  const secret = generateTotpSecret();
  const qr = await QRCode.toDataURL(otpauthUri(admin.email, secret), { margin: 1, width: 220, errorCorrectionLevel: "M" });
  return { secret, qr };
}

export async function enableTwoFactorAction(input: { password: string; secret: string; code: string }) {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  const r = await enableTwoFactor(db, {
    userId: admin.id,
    password: String(input.password ?? ""),
    secret: String(input.secret ?? "").slice(0, 64),
    code: String(input.code ?? "").slice(0, 20),
    keepSessionId: admin.sessionId,
  });
  if (r.ok) {
    await notice(admin, "2fa-ukljucena");
    refresh();
  }
  return r;
}

export async function disableTwoFactorAction(input: { password: string; code: string }) {
  const admin = await requireAdmin({ allowWithoutTwoFactor: true });
  const r = await disableTwoFactor(db, {
    userId: admin.id,
    password: String(input.password ?? ""),
    code: String(input.code ?? "").slice(0, 20),
    keepSessionId: admin.sessionId,
  });
  if (r.ok) {
    await notice(admin, "2fa-iskljucena");
    refresh();
  }
  return r;
}

/** Security changes: logged, and the owner gets an e-mail. */
async function notice(admin: CurrentAdmin, action: string) {
  await securityNotice(db, admin, { action, ...(await clientMeta()) }, sendMail);
}
