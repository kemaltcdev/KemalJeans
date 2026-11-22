import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog/repository";
import { CatalogView } from "@/components/catalog/catalog-view";

export const metadata: Metadata = {
  title: "Katalog",
  description: "Farmerke, pantalone i kaiševi. Filtriraj po W/L, kroju, brendu i rastezljivosti.",
};

export default async function CatalogPage() {
  const catalog = await getCatalog();
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <CatalogView products={catalog.products} brands={catalog.brands} />
    </Suspense>
  );
}

function CatalogSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-8 md:px-8" aria-busy="true">
      <div className="h-12 w-60 bg-stone" />
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[4/5] bg-stone" />
        ))}
      </div>
    </div>
  );
}
