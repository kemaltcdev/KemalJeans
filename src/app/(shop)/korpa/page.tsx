import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = { title: "Korpa" };

export default async function CartPage() {
  const { products, brands } = await getCatalog();
  return <CartView products={products} brands={brands} />;
}
