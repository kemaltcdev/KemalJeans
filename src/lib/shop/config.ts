/** Public origin for canonical URLs, the sitemap and social previews. Shop identity lives in admin settings. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
