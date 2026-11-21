import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { readSettings } from "@/server/settings";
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
  return (
    <div className="mt-8">
      <SettingsForm initial={await readSettings(db)} />
    </div>
  );
}
