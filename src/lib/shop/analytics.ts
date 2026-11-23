/**
 * Cookieless visit statistics, off unless configured:
 *   NEXT_PUBLIC_PLAUSIBLE_DOMAIN=vasa-domena.ba            (plausible.io, or NEXT_PUBLIC_PLAUSIBLE_SRC for self-hosted)
 *   NEXT_PUBLIC_UMAMI_SRC=https://.../script.js + NEXT_PUBLIC_UMAMI_ID=<website id>
 * Neither sets cookies or tracks a person across sites, so no consent banner is needed.
 */
export type AnalyticsConfig =
  | { kind: "plausible"; src: string; domain: string }
  | { kind: "umami"; src: string; id: string }
  | null;

export function analyticsConfig(env: Record<string, string | undefined> = process.env): AnalyticsConfig {
  if (env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN)
    return { kind: "plausible", domain: env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN, src: env.NEXT_PUBLIC_PLAUSIBLE_SRC ?? "https://plausible.io/js/script.js" };
  if (env.NEXT_PUBLIC_UMAMI_SRC && env.NEXT_PUBLIC_UMAMI_ID) return { kind: "umami", src: env.NEXT_PUBLIC_UMAMI_SRC, id: env.NEXT_PUBLIC_UMAMI_ID };
  return null;
}

/** Counts a goal ("Narudžba") in whichever tool is on; does nothing otherwise. */
export function trackGoal(name: string, props?: Record<string, string | number>) {
  if (typeof window === "undefined") return;
  const w = window as unknown as { plausible?: (n: string, o?: { props?: object }) => void; umami?: { track: (n: string, p?: object) => void } };
  try {
    w.plausible?.(name, props ? { props } : undefined);
    w.umami?.track(name, props);
  } catch {}
}
