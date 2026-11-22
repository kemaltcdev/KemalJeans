import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listStock } from "@/server/admin/stock";
import { PageHead } from "@/components/admin/page-head";
import { StockTable } from "@/components/admin/stock-table";
import { IconSearch } from "@/components/icons";

export const metadata: Metadata = { title: "Zalihe" };

type Search = { filter?: string; q?: string };

export default function StockPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead title="Zalihe" lead="Komada na stanju po boji i veličini. Promjena se u shopu vidi čim sačuvate." />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Stock searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Stock({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = sp.filter === "nula" || sp.filter === "malo" ? sp.filter : undefined;
  const rows = await listStock(db, { filter, q: sp.q });
  const chip = (value: string | undefined, label: string) => {
    const on = filter === value;
    const qs = new URLSearchParams(Object.entries({ filter: value, q: sp.q }).filter(([, v]) => v) as [string, string][]).toString();
    return (
      <Link
        key={label}
        href={(`/admin/zalihe${qs ? `?${qs}` : ""}`) as never}
        aria-current={on ? "page" : undefined}
        className={`inline-flex min-h-10 items-center border px-3 text-[0.875rem] transition-colors ${on ? "border-ink bg-ink text-paper" : "border-rule hover:border-ink"}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {chip(undefined, "Sve")}
          {chip("nula", "Nema na stanju")}
          {chip("malo", "Malo (1–2)")}
        </div>
        <form role="search" action="/admin/zalihe" className="flex items-center gap-2 border-b border-ink-3 md:w-72">
          {filter && <input type="hidden" name="filter" value={filter} />}
          <IconSearch size={16} className="shrink-0 text-ink-3" />
          <label htmlFor="sq" className="sr-only">
            Pretraga zaliha
          </label>
          <input id="sq" name="q" defaultValue={sp.q ?? ""} placeholder="Model, brend ili SKU" className="min-h-11 w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-ink-3" />
        </form>
      </div>
      <StockTable key={`${filter ?? ""}|${sp.q ?? ""}`} rows={rows} />
    </div>
  );
}
