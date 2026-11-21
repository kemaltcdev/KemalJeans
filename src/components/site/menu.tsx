"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { IconArrow, IconClose, IconMenu } from "@/components/icons";

const LINKS = [
  { href: "/katalog?kategorija=farmerke", label: "Farmerke" },
  { href: "/katalog?kategorija=pantalone", label: "Pantalone" },
  { href: "/katalog?kategorija=kaisevi", label: "Kaiševi" },
  { href: "/katalog", label: "Svi artikli" },
] as const;

const CUTS = [
  { id: "skinny", label: "Skinny" },
  { id: "slim", label: "Slim" },
  { id: "tapered", label: "Tapered" },
  { id: "straight", label: "Straight" },
  { id: "regular", label: "Regular" },
  { id: "relaxed", label: "Relaxed" },
] as const;

const SERVICE = [
  { href: "/mjera", label: "Vodič za veličine" },
  { href: "/sacuvano", label: "Sačuvano" },
  { href: "/dostava-i-placanje", label: "Dostava i plaćanje" },
  { href: "/zamjena-i-povrat", label: "Zamjena i povrat" },
  { href: "/cesta-pitanja", label: "Česta pitanja" },
  { href: "/kontakt", label: "Kontakt" },
] as const;

export function MenuButton({ light = false }: { light?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    ref.current?.close();
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className={`-ml-2 inline-grid size-11 place-items-center transition-opacity hover:opacity-60 lg:hidden ${light ? "text-paper" : ""}`}
        aria-label="Otvori meni"
        onClick={() => ref.current?.showModal()}
      >
        <IconMenu size={22} />
      </button>
      <dialog
        ref={ref}
        aria-label="Meni"
        className="glass-strong m-0 h-dvh max-h-none w-[min(88vw,400px)] max-w-none p-0 text-ink open:animate-[panel-left_420ms_var(--ease-out-expo)]"
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <div className="flex h-full flex-col overflow-y-auto">
          <div className="flex h-16 items-center justify-between px-5">
            <span className="label text-ink-3">Meni</span>
            <button
              type="button"
              className="-mr-2 inline-grid size-11 place-items-center"
              aria-label="Zatvori meni"
              onClick={() => ref.current?.close()}
            >
              <IconClose size={20} />
            </button>
          </div>
          <nav aria-label="Kategorije" className="px-5 pt-4">
            <ul className="grid gap-1">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={() => ref.current?.close()}
                    className="group flex items-center justify-between border-b border-ink/10 py-4"
                  >
                    <span className="display text-[1.5rem]">{l.label}</span>
                    <IconArrow size={18} className="opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="px-5 pt-8">
            <p className="label text-ink-3">Po kroju</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {CUTS.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/katalog?kategorija=farmerke&kroj=${c.id}` as never}
                    onClick={() => ref.current?.close()}
                    className="inline-flex min-h-11 items-center border border-ink/15 bg-white/40 px-3 text-[0.8125rem] transition-colors hover:border-ink"
                  >
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-auto grid gap-3 px-5 pt-10 pb-8">
            {SERVICE.map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => ref.current?.close()} className="label link">
                  {l.label}
                </Link>
              </li>
            ))}
            <li className="pt-4 text-[0.8125rem] text-ink-3">Plaćanje pouzećem · Dostava širom BiH</li>
          </ul>
        </div>
      </dialog>
    </>
  );
}
