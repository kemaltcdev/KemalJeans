/**
 * Admin session cookie. `__Host-` requires Secure (https), so development on
 * plain http://localhost uses a plain name; production is strict.
 */
export function adminCookie(env: string | undefined = process.env.NODE_ENV) {
  const prod = env === "production";
  return {
    name: prod ? "__Host-kj_admin" : "kj_admin",
    options: { httpOnly: true as const, sameSite: "lax" as const, path: "/" as const, secure: prod },
  };
}
