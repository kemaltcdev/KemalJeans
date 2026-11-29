import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security/headers";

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
  // Do not announce the framework (X-Powered-By: Next.js) to scanners.
  poweredByHeader: false,
  // Lets phones/other devices on the LAN use the dev server (HMR) without the cross-origin warning.
  allowedDevOrigins: ["192.168.0.10"],
  // Admin is never indexed or cached (the secret login path gets the same headers from src/proxy.ts).
  async headers() {
    // CSP, isolation and anti-sniffing headers: src/lib/security/headers.ts (tested there).
    const security = securityHeaders({ env: process.env, dev: process.env.NODE_ENV !== "production" });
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
