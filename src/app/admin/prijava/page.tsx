import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ADMIN_ENTRY_HEADER, getAdmin } from "@/server/auth/current";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Prijava" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Gate />
    </Suspense>
  );
}

/** Reachable only through the secret address (the proxy sets the entry header); otherwise a plain 404. */
async function Gate() {
  if ((await headers()).get(ADMIN_ENTRY_HEADER) !== "1") notFound();
  if (await getAdmin()) redirect("/admin");
  return (
    <main id="sadrzaj" className="grid min-h-dvh place-items-center bg-stone px-4 py-16">
      <div className="w-full max-w-[400px] border border-rule bg-paper p-8 md:p-10">
        <p className="text-[1.25rem] font-medium tracking-[-0.02em]">Kemal Jeans</p>
        <h1 className="mt-1 text-[0.9375rem] text-ink-3">Prijava za upravljanje shopom</h1>
        <div className="mt-8">
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
