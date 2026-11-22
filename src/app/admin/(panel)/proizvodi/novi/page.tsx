import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { brands } from "@/server/db/schema";
import { requireAdmin } from "@/server/auth/current";
import type { ProductInput } from "@/lib/admin/product-input";
import { ProductForm } from "@/components/admin/product-form/product-form";
import { IconBack } from "@/components/icons";

export const metadata: Metadata = { title: "Novi proizvod" };

export default function NewProductPage() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <Link href={"/admin/proizvodi" as never} className="label inline-flex min-h-10 items-center gap-2 text-ink-3 hover:text-ink">
        <IconBack size={16} /> Proizvodi
      </Link>
      <h1 className="mt-4 mb-8 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] md:text-[2rem]">Novi proizvod</h1>
      <Suspense fallback={<div className="h-[70vh] bg-stone/60" aria-busy="true" />}>
        <NewForm />
      </Suspense>
    </div>
  );
}

async function NewForm() {
  await requireAdmin();
  const brandRows = await db.select({ id: brands.id, name: brands.name }).from(brands).orderBy(asc(brands.sort));
  const blank: ProductInput = {
    slug: "",
    brandId: brandRows[0]?.id ?? "",
    category: "farmerke",
    name: "",
    tagline: "",
    description: "",
    cut: null,
    rise: "srednji",
    sizeSystem: "WL",
    price: Number.NaN,
    compareAtPrice: null,
    isNew: true,
    status: "draft",
    fabric: { composition: [{ fiber: "pamuk", pct: 100 }], stretch: "rigid", relaxCm: 1, sanforized: true },
    care: null,
    colors: [{ id: "tamno-plava", name: "Tamno plava", swatch: "#26355a", family: "tamno-plava" }],
    sizes: ["30", "31", "32", "33", "34", "36"],
    measurements: [],
    lengths: [
      { length: "30", inseam: 76.2 },
      { length: "32", inseam: 81.3 },
      { length: "34", inseam: 86.4 },
    ],
    stock: [],
    stockChanges: [],
    images: [],
  };
  return <ProductForm initial={blank} brands={brandRows} isNew />;
}
