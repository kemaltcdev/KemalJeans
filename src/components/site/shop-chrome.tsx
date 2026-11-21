import { Suspense } from "react";
import { Header } from "./header";
import { Footer } from "./footer";
import { StoreHydrator } from "./hydrate";
import { SettingsProvider } from "./settings-context";
import { MiniCart } from "@/components/cart/mini-cart";
import { getCatalog } from "@/lib/catalog/repository";
import { getSettings } from "@/server/settings";
import { toPublicSettings } from "@/lib/settings/schema";

/**
 * Everything around a storefront page: settings, stores, header, footer and the mini cart.
 * Header and mini cart read the current path, which on routes with params (/proizvod/[slug])
 * is URL data: they sit behind Suspense so those routes keep a shared static shell.
 */
export async function ShopChrome({ children }: { children: React.ReactNode }) {
  const [{ products, brands }, settings] = await Promise.all([getCatalog(), getSettings()]);
  return (
    <SettingsProvider value={toPublicSettings(settings)}>
      <StoreHydrator />
      <Suspense fallback={<HeaderPlaceholder />}>
        <Header />
      </Suspense>
      <main id="sadrzaj">{children}</main>
      <Footer />
      <Suspense fallback={null}>
        <MiniCart products={products} brands={brands} />
      </Suspense>
    </SettingsProvider>
  );
}

/** Same height as the header on inner pages (strip on desktop + bar), so nothing jumps when it streams in. */
function HeaderPlaceholder() {
  return <div aria-hidden="true" className="h-16 border-b border-ink/15 md:h-[6.5rem]" />;
}
