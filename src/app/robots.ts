import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/shop/config";

export default function robots(): MetadataRoute.Robots {
  return {
    // Cart, checkout and saved items are personal; nothing there for search engines.
    rules: { userAgent: "*", allow: "/", disallow: ["/korpa", "/narudzba", "/sacuvano"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
