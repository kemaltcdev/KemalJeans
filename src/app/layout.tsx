import type { Metadata, Viewport } from "next";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { StoreHydrator } from "@/components/site/hydrate";
import { MiniCart } from "@/components/cart/mini-cart";
import { getCatalog } from "@/lib/catalog/repository";
import { siteUrl } from "@/lib/shop/config";
import { getSettings } from "@/server/settings";
import { toPublicSettings } from "@/lib/settings/schema";
import { SettingsProvider } from "@/components/site/settings-context";
import "./globals.css";

// Kept out of the CSS pipeline and inline in <head>, so the browser finds the font URLs with the first bytes.
const FONT_FACES = `@font-face { font-family: 'Host Grotesk'; font-style: normal; font-weight: 300 800; font-display: swap; src: url('/fonts/host-grotesk-latin-ext.woff2') format('woff2'); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF; } @font-face { font-family: 'Host Grotesk'; font-style: normal; font-weight: 300 800; font-display: swap; src: url('/fonts/host-grotesk-latin.woff2') format('woff2'); unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; } @font-face { font-family: 'Host Grotesk Fallback'; src: local('Arial'); size-adjust: 99%; ascent-override: 92%; descent-override: 24%; }`;

const DESCRIPTION =
  "Muške farmerke, pantalone i kaiševi izabranih brendova. Svaki model izmjeren u centimetrima. Plaćanje pouzećem, dostava širom BiH.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Kemal Jeans · Muške farmerke", template: "%s · Kemal Jeans" },
  description: DESCRIPTION,
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
  openGraph: {
    type: "website",
    locale: "bs_BA",
    siteName: "Kemal Jeans",
    title: "Kemal Jeans · Muške farmerke",
    description: DESCRIPTION,
    images: [{ url: "/demo/photos/ed-standing.jpg", alt: "Muškarac u denim jakni i farmerkama u studiju" }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0d0d0d",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [{ products, brands }, settings] = await Promise.all([getCatalog(), getSettings()]);
  return (
    <html lang="bs">
      <head>
        <style dangerouslySetInnerHTML={{ __html: FONT_FACES }} />
      </head>
      <body className="min-h-dvh">
        <a
          href="#sadrzaj"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-ink focus:px-4 focus:py-3 focus:text-paper"
        >
          Preskoči na sadržaj
        </a>
        <SettingsProvider value={toPublicSettings(settings)}>
          <StoreHydrator />
          <Header />
          <main id="sadrzaj">{children}</main>
          <Footer />
          <MiniCart products={products} brands={brands} />
        </SettingsProvider>
      </body>
    </html>
  );
}
