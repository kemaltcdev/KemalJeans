import { NotFoundContent } from "@/components/site/not-found-content";
import { ShopChrome } from "@/components/site/shop-chrome";

/** Unknown URLs (and anything under /admin without a session) look like any missing shop page. */
export default function NotFound() {
  return (
    <ShopChrome>
      <NotFoundContent />
    </ShopChrome>
  );
}
