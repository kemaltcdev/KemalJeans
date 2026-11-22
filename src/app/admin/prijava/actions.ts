"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { adminCookie } from "@/server/auth/cookie";
import { clientMeta } from "@/server/auth/current";
import { attemptLogin, INVALID_LOGIN } from "@/server/auth/login";
import { SESSION_MAX_MS } from "@/server/auth/session";

export type LoginState = { error: string | null; email: string };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 500);
  if (!email || !password) return { error: INVALID_LOGIN, email };

  const result = await attemptLogin(db, { email, password, ...(await clientMeta()) });
  if (!result.ok) return { error: result.error, email };

  const { name, options } = adminCookie();
  // The browser keeps the cookie up to the session's hard limit; the server enforces the 12 h idle timeout.
  (await cookies()).set(name, result.token, { ...options, expires: new Date(Date.now() + SESSION_MAX_MS) });
  redirect("/admin");
}
