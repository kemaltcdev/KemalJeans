import { ShopChrome } from "@/components/site/shop-chrome";
import { Analytics } from "@/components/site/analytics";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <ShopChrome>
      {children}
      <Analytics />
    </ShopChrome>
  );
}
