import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/server/db/client";
import { requireAdmin } from "@/server/auth/current";
import { listProductsAdmin } from "@/server/admin/products";
import { formatKM } from "@/lib/format";
import { PageHead } from "@/components/admin/page-head";
import { IconSearch } from "@/components/icons";

export const metadata: Metadata = { title: "Proizvodi" };

type Search = { q?: string; kategorija?: string; status?: string };

const CATEGORY = { farmerke: "Farmerke", pantalone: "Pantalone", kaisevi: "Kaiševi" } as Record<string, string>;
const STATUS = { published: "Objavljen", draft: "Nacrt", archived: "Arhiviran" } as Record<string, string>;

export default function ProductsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="px-4 py-8 md:px-8 md:py-10">
      <PageHead
        title="Proizvodi"
        actions={
          <Link href={"/admin/proizvodi/novi" as never} className="btn btn-ink">
            Novi proizvod
          </Link>
        }
      />
      <Suspense fallback={<div className="mt-8 h-96 bg-stone/60" aria-busy="true" />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function href(s: Search) {
  const p = new URLSearchParams(Object.entries(s).filter(([, v]) => v) as [string, string][]);
  const qs = p.toString();
  return (`/admin/proizvodi${qs ? `?${qs}` : ""}`) as never;
}

async function Products({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdmin();
  const sp = await searchParams;
  const rows = await listProductsAdmin(db, { q: sp.q, category: sp.kategorija, status: sp.status });
  const chips = (key: "kategorija" | "status", map: Record<string, string>) => (
    <div className="flex flex-wrap gap-1.5">
      {[["", "Sve"], ...Object.entries(map)].map(([v, l]) => {
        const on = (sp[key] ?? "") === v;
        return (
          <Link
            key={v || "sve"}
            href={href({ ...sp, [key]: v || undefined })}
            aria-current={on ? "page" : undefined}
            className={`inline-flex min-h-10 items-center border px-3 text-[0.875rem] transition-colors ${on ? "border-ink bg-ink text-paper" : "border-rule hover:border-ink"}`}
          >
            {l}
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {chips("kategorija", CATEGORY)}
          {chips("status", STATUS)}
        </div>
        <form role="search" action="/admin/proizvodi" className="flex items-center gap-2 border-b border-ink-3 xl:w-72">
          {sp.kategorija && <input type="hidden" name="kategorija" value={sp.kategorija} />}
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          <IconSearch size={16} className="shrink-0 text-ink-3" />
          <label htmlFor="pq" className="sr-only">
            Pretraga proizvoda
          </label>
          <input id="pq" name="q" defaultValue={sp.q ?? ""} placeholder="Naziv, brend ili adresa" className="min-h-11 w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-ink-3" />
        </form>
      </div>

      {rows.length === 0 ? (
        <p className="border-t border-ink py-12 text-ink-2">Nijedan proizvod ne odgovara ovom filteru.</p>
      ) : (
        <ul className="border-t border-ink">
          {rows.map((p) => (
            <li key={p.id} className="border-b border-rule">
              <Link href={`/admin/proizvodi/${p.id}` as never} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-4 py-3 transition-colors hover:bg-stone md:grid-cols-[3.5rem_minmax(0,1fr)_8rem_7rem_7rem]">
                <span className="relative block aspect-[4/5] w-14 bg-plate">
                  {p.image && <Image src={p.image} alt="" fill sizes="56px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[1rem]">
                    {p.brandName} {p.name}
                  </span>
                  <span className="text-[0.8125rem] text-ink-3">{CATEGORY[p.category]}</span>
                </span>
                <span className="num text-right text-[0.9375rem] max-md:hidden">{formatKM(p.price)}</span>
                <span className={`num text-right text-[0.875rem] max-md:hidden ${p.stock === 0 ? "text-red" : "text-ink-2"}`}>{p.stock} kom.</span>
                <span className="flex items-center justify-end gap-2 text-[0.8125rem] whitespace-nowrap">
                  <span aria-hidden="true" className={`block size-1.5 ${p.status === "published" ? "bg-ok" : p.status === "draft" ? "bg-ink-3" : "bg-ghost"}`} />
                  {STATUS[p.status]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
