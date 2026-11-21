"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { adminCookie } from "@/server/auth/cookie";
import { getAdmin } from "@/server/auth/current";
import { revokeSession } from "@/server/auth/session";

/** Ends this session (only this device) and leaves the admin. */
export async function logoutAction() {
  const admin = await getAdmin();
  if (admin) await revokeSession(db, admin.sessionId);
  (await cookies()).delete(adminCookie().name);
  redirect("/");
}
