import { NextResponse, type NextRequest } from "next/server";
import { adminCookie } from "@/server/auth/cookie";
import { db } from "@/server/db/client";
import { validateSessionToken } from "@/server/auth/session";

/**
 * Keeps the admin invisible:
 * - the secret ADMIN_LOGIN_PATH shows the internal login page (and only that path does);
 * - /admin/* without a *valid* session, and the internal login route itself, render the shop's 404
 *   (a made-up or expired cookie is cleared, so the admin frame never shows to anyone else).
 * Every admin page and action still checks the session itself (requireAdmin).
 */
const MISSING = "/__kj-nepostojeca-stranica";
const ENTRY_HEADER = "x-kj-admin-entry";

function hidden(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const loginPath = process.env.ADMIN_LOGIN_PATH;

  // The example value from .env.example is public, so it never opens the login.
  if (loginPath && loginPath.length >= 8 && loginPath.startsWith("/") && loginPath !== "/ulaz-promijeni-me" && path === loginPath) {
    const h = new Headers(request.headers);
    h.set(ENTRY_HEADER, "1");
    return hidden(NextResponse.rewrite(new URL("/admin/prijava", request.url), { request: { headers: h } }));
  }

  // Old catalog links (/katalog?kategorija=farmerke&w=32) move permanently to /farmerke?w=32.
  if (path === "/katalog") {
    const cat = request.nextUrl.searchParams.get("kategorija");
    if (cat === "farmerke" || cat === "pantalone" || cat === "kaisevi") {
      const url = request.nextUrl.clone();
      url.pathname = `/${cat}`;
      url.searchParams.delete("kategorija");
      return NextResponse.redirect(url, 308);
    }
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    const isLoginRoute = path === "/admin/prijava" || path.startsWith("/admin/prijava/");
    const { name, options } = adminCookie();
    const token = request.cookies.get(name)?.value;
    if (isLoginRoute || !token) return NextResponse.rewrite(new URL(MISSING, request.url));
    if (!(await validateSessionToken(db, token))) {
      const res = NextResponse.rewrite(new URL(MISSING, request.url));
      res.cookies.set(name, "", { ...options, maxAge: 0 });
      return res;
    }
    return hidden(NextResponse.next());
  }

  return NextResponse.next();
}

export const config = {
  // Static files never need the check; everything else (including the secret path) goes through it.
  matcher: ["/((?!_next/|demo/|brand/|fonts/|media/|og\\.png|icon\\.png|apple-icon\\.png|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)"],
};
