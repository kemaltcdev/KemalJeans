import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // End-to-end runs build into their own folder so they never disturb the dev server.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // Small self-contained server, only for the Docker image (the Dockerfile sets NEXT_OUTPUT);
  // `next start` (npm start, e2e) does not work with standalone output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  devIndicators: false,
  // Lets phones/other devices on the LAN use the dev server (HMR) without the cross-origin warning.
  allowedDevOrigins: ["192.168.0.10"],
  // Admin is never indexed or cached (the secret login path gets the same headers from src/proxy.ts).
  async headers() {
    // Sent on every page. HSTS only in production (behind HTTPS); a full script CSP is left out
    // because Next's inline bootstrap needs nonces, but framing is denied outright.
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
    ];
    return [
      { source: "/:path*", headers: security },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  experimental: {
    // Product photos from a phone are often 5–15 MB; admin uploads go through a Server Action and the proxy.
    serverActions: { bodySizeLimit: "16mb" },
    proxyClientMaxBodySize: "16mb",
  },
  images: {
    // Photos uploaded to S3-compatible storage (when S3_PUBLIC_URL is set) are served from that host.
    remotePatterns: process.env.S3_PUBLIC_URL ? [new URL(`${process.env.S3_PUBLIC_URL.replace(/\/$/, "")}/**`)] : [],
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 85],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600, 1920],
  },
};

export default nextConfig;
