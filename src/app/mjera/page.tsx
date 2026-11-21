import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { FitPage } from "@/components/fit/fit-page";

export const metadata: Metadata = {
  title: "Moja mjera",
  description: "Upiši mjere jednom i vidi svoju veličinu u svakom modelu i brendu, sa razlogom u centimetrima.",
};

export default async function MeasurePage() {
  const { products, brands } = await getCatalog();
  return <FitPage products={products} brands={brands} />;
}
