import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog/repository";
import { FitPage } from "@/components/fit/fit-page";

export const metadata: Metadata = {
  title: "Vodič za veličine",
  description: "Recite koji broj nosite i vidite svoju veličinu u svakom modelu i brendu, uz razlog u centimetrima.",
};

export default async function MeasurePage() {
  const { products, brands } = await getCatalog();
  return <FitPage products={products} brands={brands} />;
}
