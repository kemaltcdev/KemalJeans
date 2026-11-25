import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "../db/client";
import { adminCookie } from "./cookie";
import { validateSessionToken, type AdminUser } from "./session";

/** Header the proxy sets only when the secret login address is used. */
export const ADMIN_ENTRY_HEADER = "x-kj-admin-entry";

export type CurrentAdmin = AdminUser & { sessionId: string };

/** The signed-in admin, checked once per request (layout, nav badge and page share the result). */
export const getAdmin = cache(async (): Promise<CurrentAdmin | null> => {
  // Session checks compare against the current time, so they always run at request time.
  await connection();
  const token = (await cookies()).get(adminCookie().name)?.value;
  if (!token) return null;
  const s = await validateSessionToken(db, token);
  return s ? { ...s.user, sessionId: s.sessionId } : null;
});

/**
 * In production every admin must use two-step login (a stolen password alone opens nothing).
 * ADMIN_REQUIRE_2FA=false switches the rule off, e.g. for the local end-to-end test server.
 */
export function twoFactorRequired(env: Record<string, string | undefined> = process.env) {
  return env.NODE_ENV === "production" && env.ADMIN_REQUIRE_2FA !== "false";
}

/**
 * Guard for every admin page and Server Action: without a valid session the request gets the
 * shop's 404. While two-step login is required but not yet on, only the account page (where it
 * is switched on) works: everything else sends the admin there.
 */
export async function requireAdmin(opts: { allowWithoutTwoFactor?: boolean } = {}): Promise<CurrentAdmin> {
  const admin = await getAdmin();
  if (!admin) notFound();
  if (!admin.twoFactor && twoFactorRequired() && !opts.allowWithoutTwoFactor) redirect("/admin/racun");
  return admin;
}

export async function clientMeta() {
  const h = await headers();
  // The rightmost X-Forwarded-For entry is the one added by the nearest proxy (Caddy / Next);
  // entries to its left come from the client and can be forged. The app port is bound to
  // localhost in production (compose.yaml), so only the local reverse proxy reaches it.
  const xff = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  const ip = (xff?.at(-1) ?? h.get("x-real-ip") ?? "nepoznato").slice(0, 64);
  return { ip, userAgent: h.get("user-agent") ?? "" };
}
