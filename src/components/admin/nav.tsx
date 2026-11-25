"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { IconClose, IconMenu } from "@/components/icons";

export const ADMIN_NAV = [
  { href: "/admin", label: "Pregled" },
  { href: "/admin/narudzbe", label: "Narudžbe", badge: true },
  { href: "/admin/proizvodi", label: "Proizvodi" },
  { href: "/admin/zalihe", label: "Zalihe" },
  { href: "/admin/brendovi", label: "Brendovi" },
  { href: "/admin/podesavanja", label: "Podešavanja" },
  { href: "/admin/dnevnik", label: "Dnevnik" },
  { href: "/admin/racun", label: "Račun" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function Links({ badge, onPick }: { badge: React.ReactNode; onPick?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-0.5">
      {ADMIN_NAV.map((n) => {
        const on = isActive(pathname, n.href);
        return (
          <li key={n.href}>
            <Link
              href={n.href as never}
              onClick={onPick}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-11 items-center justify-between gap-3 px-3 text-body-sm transition-colors ${
                on ? "bg-paper font-medium text-ink" : "text-ink-2 hover:bg-paper/60 hover:text-ink"
              }`}
            >
              {n.label}
              {"badge" in n && n.badge ? badge : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-baseline gap-2" aria-label="Kemal Jeans admin, pregled">
      <span className="relative block h-5 w-[104px]">
        <Image src="/brand/logo.png" alt="" fill sizes="104px" className="object-contain object-left" />
      </span>
      <span className="label text-ink-3">Admin</span>
    </Link>
  );
}

/** Desktop: a fixed rail on stone. Phones: a top bar whose menu opens the same links in a sheet. */
export function AdminNav({ badge, account }: { badge: React.ReactNode; account: React.ReactNode }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => dlg.current?.close(), [pathname]);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-rule bg-stone px-3 py-6 lg:flex">
        <div className="px-3 pb-8">
          <Brand />
        </div>
        <nav aria-label="Admin">
          <Links badge={badge} />
        </nav>
        <div className="mt-auto px-3 pt-6">{account}</div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rule bg-paper/85 px-4 backdrop-blur-[18px] lg:hidden">
        <Brand />
        <button type="button" className="-mr-2 inline-grid size-11 place-items-center" aria-label="Otvori meni" onClick={() => dlg.current?.showModal()}>
          <IconMenu size={22} />
        </button>
      </header>
      <dialog
        ref={dlg}
        aria-label="Admin meni"
        className="glass-strong m-0 ml-auto h-dvh max-h-none w-[min(86vw,320px)] max-w-none p-0 text-ink open:animate-[panel-right_320ms_var(--ease-out-expo)]"
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
      >
        <div className="flex h-full flex-col px-3 py-4">
          <div className="flex items-center justify-between px-3 pb-6">
            <Brand />
            <button type="button" className="-mr-2 inline-grid size-11 place-items-center" aria-label="Zatvori meni" onClick={() => dlg.current?.close()}>
              <IconClose size={20} />
            </button>
          </div>
          <nav aria-label="Admin">
            <Links badge={badge} onPick={() => dlg.current?.close()} />
          </nav>
          <div className="mt-auto px-3 pt-6">{account}</div>
        </div>
      </dialog>
    </>
  );
}
