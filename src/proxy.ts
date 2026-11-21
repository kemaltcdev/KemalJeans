import { NextResponse, type NextRequest } from "next/server";
import { adminCookie } from "@/server/auth/cookie";

/**
 * Keeps the admin invisible:
 * - the secret ADMIN_LOGIN_PATH shows the internal login page (and only that path does);
 * - /admin/* without a session cookie, and the internal login route itself, render the shop's 404.
 * Every admin page and action still checks the session itself (requireAdmin); this is only the first gate.
 */
const MISSING = "/__kj-nepostojeca-stranica";
const ENTRY_HEADER = "x-kj-admin-entry";

function hidden(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const loginPath = process.env.ADMIN_LOGIN_PATH;

  if (loginPath && loginPath.length >= 8 && loginPath.startsWith("/") && path === loginPath) {
    const h = new Headers(request.headers);
    h.set(ENTRY_HEADER, "1");
    return hidden(NextResponse.rewrite(new URL("/admin/prijava", request.url), { request: { headers: h } }));
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    const isLoginRoute = path === "/admin/prijava" || path.startsWith("/admin/prijava/");
    if (isLoginRoute || !request.cookies.has(adminCookie().name)) {
      return NextResponse.rewrite(new URL(MISSING, request.url));
    }
    return hidden(NextResponse.next());
  }

  return NextResponse.next();
}

export const config = {
  // Static files never need the check; everything else (including the secret path) goes through it.
  matcher: ["/((?!_next/|demo/|brand/|fonts/|media/|icon\\.png|apple-icon\\.png|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)"],
};
