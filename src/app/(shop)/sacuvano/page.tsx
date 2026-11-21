import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { SavedView } from "@/components/site/saved-views";

export const metadata: Metadata = {
  title: "Sačuvano",
  description: "Modeli koje ste sačuvali za kasnije.",
  robots: { index: false },
};

export default async function SavedPage() {
  const { products, brands } = await getCatalog();
  return <SavedView products={products} brands={brands} />;
}
