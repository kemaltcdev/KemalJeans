"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { recordLogin, recordWrongCode } from "@/server/admin/audit";
import { sendMail } from "@/server/mail";
import { db } from "@/server/db/client";
import { adminCookie } from "@/server/auth/cookie";
import { clientMeta } from "@/server/auth/current";
import { attemptLogin, INVALID_LOGIN } from "@/server/auth/login";
import { SESSION_MAX_MS } from "@/server/auth/session";

export type LoginState = { error: string | null; email: string; /** Password was right; the authenticator code is needed. */ needCode?: boolean };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 500);
  if (!email || !password) return { error: INVALID_LOGIN, email };

  const code = String(form.get("code") ?? "").slice(0, 20);
  const meta = await clientMeta();
  const result = await attemptLogin(db, { email, password, code, ...meta });
  if (!result.ok) {
    const owner = result.wrongCode;
    if (owner) after(() => recordWrongCode(db, owner, meta, sendMail));
    return { error: result.error, email, needCode: result.needCode };
  }
  // Logged, and the owner is e-mailed when the device is new; after the response, so login stays fast.
  const user = result.user;
  after(() => recordLogin(db, user, meta, sendMail));

  const { name, options } = adminCookie();
  // The browser keeps the cookie up to the session's hard limit; the server enforces the 12 h idle timeout.
  (await cookies()).set(name, result.token, { ...options, expires: new Date(Date.now() + SESSION_MAX_MS) });
  redirect("/admin");
}
