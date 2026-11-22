import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listBrandsAdmin } from "@/server/admin/brands";
import { PageHead } from "@/components/admin/page-head";
import { BrandEditor } from "@/components/admin/brand-editor";
import { IconPlus } from "@/components/icons";

export const metadata: Metadata = { title: "Brendovi" };

export default function BrandsPage() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Brendovi" lead="Opis se vidi na početnoj stranici, napomena o veličini na proizvodu. Odstupanje etikete koristi vodič za veličine." />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Brands />
      </Suspense>
    </div>
  );
}

async function Brands() {
  await requireAdmin();
  const rows = await listBrandsAdmin(db);
  return (
    <div className="mt-8 grid gap-0 border-t border-ink">
      {rows.map((b) => (
        <details key={b.id} className="group border-b border-rule">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block text-[1.0625rem]">{b.name}</span>
              <span className="text-[0.8125rem] text-ink-3">
                {b.origin || "Porijeklo nije upisano"} · {b.products} {b.products === 1 ? "proizvod" : "proizvoda"}
              </span>
            </span>
            <IconPlus size={16} className="shrink-0 transition-transform duration-200 group-open:rotate-45" />
          </summary>
          <div className="pb-6">
            <BrandEditor brand={b} />
          </div>
        </details>
      ))}
      <details className="group border-b border-rule">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="label">Novi brend</span>
          <IconPlus size={16} className="shrink-0 transition-transform duration-200 group-open:rotate-45" />
        </summary>
        <div className="pb-6">
          <BrandEditor />
        </div>
      </details>
    </div>
  );
}
