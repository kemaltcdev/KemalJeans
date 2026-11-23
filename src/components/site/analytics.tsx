import Script from "next/script";
import { analyticsConfig } from "@/lib/shop/analytics";

/** Shop pages only (never admin): the configured cookieless statistics script, or nothing. */
export function Analytics() {
  const c = analyticsConfig();
  if (!c) return null;
  if (c.kind === "plausible") return <Script defer data-domain={c.domain} src={c.src} strategy="afterInteractive" />;
  return <Script defer data-website-id={c.id} src={c.src} strategy="afterInteractive" />;
}
