import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog/repository";
import { CatalogView } from "@/components/catalog/catalog-view";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { brands } = await getCatalog();
  const b = brands.find((x) => x.id === id);
  if (!b) return { title: "Brend nije pronađen", robots: { index: false } };
  return {
    title: `${b.name} farmerke i pantalone`,
    description: `${b.name} (${b.origin}): ${b.about} Svaki model izmjeren u centimetrima, plaćanje pouzećem širom BiH.`,
    alternates: { canonical: `/brend/${b.id}` },
  };
}

/** One brand: what sets it apart, then all its items with the usual size filters. */
export default function BrandPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-[80vh]" aria-busy="true" />}>
      <Brand params={params} />
    </Suspense>
  );
}

async function Brand({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { products, brands } = await getCatalog();
  const brand = brands.find((b) => b.id === id);
  if (!brand) notFound();
  return <CatalogView products={products.filter((p) => p.brandId === brand.id)} brands={brands} category="sve" brandPage={brand} />;
}
