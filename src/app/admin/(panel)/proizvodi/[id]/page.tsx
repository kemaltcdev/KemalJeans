import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { brands } from "@/server/db/schema";
import { requireAdmin } from "@/server/auth/current";
import { getProductForEdit } from "@/server/admin/products";
import { ProductForm } from "@/components/admin/product-form/product-form";
import { IconBack } from "@/components/icons";

export const metadata: Metadata = { title: "Proizvod" };

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <Link href={"/admin/proizvodi" as never} className="label inline-flex min-h-10 items-center gap-2 text-ink-3 hover:text-ink">
        <IconBack size={16} /> Proizvodi
      </Link>
      <Suspense fallback={<div className="mt-6 h-[70vh] bg-stone/60" aria-busy="true" />}>
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [product, brandRows] = await Promise.all([getProductForEdit(db, decodeURIComponent(id)), db.select({ id: brands.id, name: brands.name }).from(brands).orderBy(asc(brands.sort))]);
  if (!product) notFound();
  const brandName = brandRows.find((b) => b.id === product.brandId)?.name ?? "";
  return (
    <>
      <h1 className="mt-4 mb-8 text-[1.75rem] leading-tight font-medium tracking-[-0.025em] md:text-[2rem]">
        {brandName} {product.name}
      </h1>
      <ProductForm key={product.id} initial={product} brands={brandRows} isNew={false} />
    </>
  );
}
