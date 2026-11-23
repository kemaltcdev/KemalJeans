import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { readSettings } from "@/server/settings";
import { loadCatalog } from "@/server/catalog/load";
import { PageHead } from "@/components/admin/page-head";
import { SettingsForm } from "@/components/admin/settings-form";

export const metadata: Metadata = { title: "Podešavanja" };

export default function SettingsPage() {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Podešavanja" lead="Dostava, zamjena veličine i podaci o firmi koje kupci vide u shopu." />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  await requireAdmin();
  const [settings, catalog] = await Promise.all([readSettings(db), loadCatalog(db)]);
  const brandName = (id: string) => catalog.brands.find((b) => b.id === id)?.name ?? "";
  // models that can be named under the hero photo: measured jeans and trousers
  const heroChoices = catalog.products
    .filter((p) => p.sizeSystem === "WL" && p.measurements.length > 0)
    .map((p) => ({ id: p.id, label: `${brandName(p.brandId)} ${p.name}` }));
  return (
    <div className="mt-8">
      <SettingsForm initial={settings} products={heroChoices} />
    </div>
  );
}
