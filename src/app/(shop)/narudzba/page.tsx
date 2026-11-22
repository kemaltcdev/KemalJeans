import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata: Metadata = { title: "Narudžba" };

export default async function CheckoutPage() {
  const { products, brands } = await getCatalog();
  return <CheckoutView products={products} brands={brands} />;
}
