import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // End-to-end runs build into their own folder so they never disturb the dev server.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  devIndicators: false,
  // Admin is never indexed or cached (the secret login path gets the same headers from src/proxy.ts).
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 85],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600, 1920],
  },
};

export default nextConfig;
