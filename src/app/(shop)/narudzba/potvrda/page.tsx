import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { ConfirmationView } from "@/components/checkout/confirmation-view";

export const metadata: Metadata = { title: "Narudžba zaprimljena" };

export default async function ConfirmationPage() {
  const { products, brands } = await getCatalog();
  return <ConfirmationView products={products} brands={brands} />;
}
