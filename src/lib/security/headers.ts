// Relative on purpose: next.config.ts loads this file and does not resolve the "@/" alias.
import { analyticsConfig } from "../shop/analytics";

/**
 * Security headers for every response (wired in next.config.ts).
 *
 * The Content-Security-Policy is the second line behind React's escaping: even if someone
 * managed to inject markup, the page may only run the shop's own scripts and may only send
 * data back to the shop (connect-src), so customer details cannot be shipped to a foreign
 * server. Next's inline bootstrap needs 'unsafe-inline' (a nonce would make every page
 * dynamic); foreign script hosts stay blocked. Hosts come from env only through new URL(),
 * so a malformed value can never add a wildcard or a directive.
 */
type Env = Record<string, string | undefined>;

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy({ env, dev }: { env: Env; dev: boolean }): string {
  const a = analyticsConfig(env);
  const stats = origin(a?.src);
  const photos = origin(env.S3_PUBLIC_URL);
  const list = (...xs: (string | null | false)[]) => xs.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    `script-src ${list("'self'", "'unsafe-inline'", dev && "'unsafe-eval'", stats)}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${list("'self'", "data:", "blob:", photos)}`,
    "font-src 'self' data:",
    `connect-src ${list("'self'", stats, dev && "ws: wss:")}`,
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // Only for a real https site; on http://localhost (e2e) it would break every request.
    ...(!dev && env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders({ env, dev }: { env: Env; dev: boolean }): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ env, dev }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    // A page opened from the shop (or opening it) cannot reach into its window.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
    // HSTS only behind HTTPS in production.
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
  ];
}
