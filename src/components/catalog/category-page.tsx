import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog/repository";
import type { CategoryId } from "@/lib/catalog/schema";
import { CatalogView } from "./catalog-view";

const META: Record<CategoryId, { title: string; description: string }> = {
  farmerke: {
    title: "Muške farmerke",
    description: "Muške farmerke izabranih brendova, svaki model izmjeren u centimetrima. Izaberite W/L, kroj i rastezljivost. Plaćanje pouzećem, dostava širom BiH.",
  },
  pantalone: {
    title: "Muške pantalone",
    description: "Muške chino i platnene pantalone s mjerama u centimetrima. Plaćanje pouzećem, dostava širom BiH.",
  },
  kaisevi: {
    title: "Kožni kaiševi",
    description: "Kožni kaiševi za farmerke, s dužinom do srednje rupe u centimetrima. Plaćanje pouzećem, dostava širom BiH.",
  },
};

export function categoryMetadata(id: CategoryId): Metadata {
  return { title: META[id].title, description: META[id].description, alternates: { canonical: `/${id}` } };
}

/** /farmerke, /pantalone, /kaisevi: the catalog with its category taken from the path. */
export async function CategoryPage({ id }: { id: CategoryId }) {
  const catalog = await getCatalog();
  return (
    <Suspense fallback={<div className="min-h-[80vh]" aria-busy="true" />}>
      <CatalogView products={catalog.products} brands={catalog.brands} category={id} />
    </Suspense>
  );
}
