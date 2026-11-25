"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { adminCookie } from "@/server/auth/cookie";
import { getAdmin } from "@/server/auth/current";
import { revokeSession } from "@/server/auth/session";
import { audit } from "@/server/admin/log";

/** Ends this session (only this device) and leaves the admin. */
export async function logoutAction() {
  const admin = await getAdmin();
  if (admin) {
    await audit(admin, "odjava");
    await revokeSession(db, admin.sessionId);
  }
  // Clear with the same attributes it was set with: browsers ignore a __Host- cookie without Secure.
  const { name, options } = adminCookie();
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
  redirect("/");
}
