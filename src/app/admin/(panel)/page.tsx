import { Suspense } from "react";
import { requireAdmin } from "@/server/auth/current";

export default function AdminHome() {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const admin = await requireAdmin();
  return (
    <main id="sadrzaj" className="mx-auto max-w-[1200px] px-4 py-10 md:px-8">
      <h1 className="text-[2rem] font-medium tracking-[-0.03em]">Pregled</h1>
      <p className="mt-2 text-ink-3">Prijavljeni ste kao {admin.name}.</p>
    </main>
  );
}
