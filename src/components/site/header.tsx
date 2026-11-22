"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { IconSearch, IconTape } from "@/components/icons";
import { CartButton, SavedLink } from "./cart-link";
import { MenuButton } from "./menu";

export const NAV = [
  { href: "/katalog?kategorija=farmerke", label: "Farmerke" },
  { href: "/katalog?kategorija=pantalone", label: "Pantalone" },
  { href: "/katalog?kategorija=kaisevi", label: "Kaiševi" },
] as const;

const LOGO_RATIO = 1532 / 295;
const LOGO_SRC = { ink: "/brand/logo.png", dark: "/brand/logo-on-dark.png", white: "/brand/logo-white.png" } as const;

/**
 * The brand logo (red KEMAL, spaced JEANS) on three prepared grounds: `ink`
 * for light pages (red + black), `dark` for ink bands (red + paper) and
 * `white` over photography.
 */
export function Wordmark({
  className = "h-8 md:h-11",
  tone = "ink",
  hidden = false,
}: {
  className?: string;
  tone?: keyof typeof LOGO_SRC;
  /** Cross-faded out (the header keeps two tones stacked and swaps them on scroll). */
  hidden?: boolean;
}) {
  return (
    <span
      className={`relative inline-block transition-opacity duration-500 ease-[var(--ease-soft)] ${hidden ? "opacity-0" : "opacity-100"} ${className}`}
      style={{ aspectRatio: LOGO_RATIO }}
    >
      <Image
        src={LOGO_SRC[tone]}
        alt={hidden ? "" : "Kemal Jeans"}
        aria-hidden={hidden || undefined}
        fill
        sizes="240px"
        priority
        className="object-contain"
      />
    </span>
  );
}

export function Header() {
  const pathname = usePathname();
  const overHero = pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  const clear = overHero && !scrolled;

  return (
    <>
      <div className={`relative z-50 bg-ink text-paper ${overHero ? "" : "hidden md:block"}`}>
        <p className="label mx-auto flex h-8 max-w-[1600px] items-center justify-center gap-3 px-4 text-[0.6875rem] tracking-[0.06em] whitespace-nowrap text-paper/90 sm:tracking-[0.12em]">
          <span>Plaćanje pouzećem</span>
          <span aria-hidden="true" className="hidden size-1 bg-paper/35 sm:block" />
          <span className="hidden sm:inline">Dostava širom BiH</span>
          <span aria-hidden="true" className="size-1 bg-paper/35" />
          <span>
            <span className="sm:hidden">Svaki model izmjeren u cm</span>
            <span className="hidden sm:inline">Svaki model izmjeren u centimetrima</span>
          </span>
        </p>
      </div>
      <header
        className={`sticky top-0 z-40 transition-[background-color,color,border-color,backdrop-filter] duration-500 ease-[var(--ease-soft)] ${
          overHero ? "-mb-16 md:-mb-[4.5rem]" : ""
        } ${
          clear
            ? "border-b border-transparent bg-transparent text-paper"
            : "border-b border-ink/15 bg-paper/80 text-ink backdrop-blur-[22px] backdrop-saturate-[1.6]"
        }`}
      >
        <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center px-4 md:h-[4.5rem] md:px-8">
          <div className="flex items-center gap-0 lg:gap-8">
            <MenuButton light={clear} />
            {/* on phones search sits beside the menu, so the right side keeps two icons */}
            <Link
              href="/katalog?trazi=1"
              className="inline-grid size-11 place-items-center transition-opacity hover:opacity-60 lg:hidden"
              aria-label="Pretraga"
            >
              <IconSearch size={20} />
            </Link>
            <nav aria-label="Glavna" className="hidden lg:block">
              <ul className="flex items-center gap-7">
                {NAV.map((n) => (
                  <li key={n.href}>
                    <Link href={n.href} className="label py-2 text-[0.6875rem] transition-opacity hover:opacity-60">
                      {n.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <Link href="/" className="relative inline-block justify-self-center" aria-label="Kemal Jeans, početna">
            <Wordmark tone="ink" hidden={clear} />
            <span className="absolute inset-0 flex items-center justify-center" aria-hidden={!clear || undefined}>
              <Wordmark tone="white" hidden={!clear} />
            </span>
          </Link>
          <div className="flex items-center justify-end gap-0 md:gap-2">
            <Link
              href="/mjera"
              className="label hidden items-center gap-2 py-2 text-[0.6875rem] transition-opacity hover:opacity-60 lg:inline-flex"
            >
              <IconTape size={18} /> Vodič za veličine
            </Link>
            <Link
              href="/katalog?trazi=1"
              className="hidden size-11 place-items-center transition-opacity hover:opacity-60 lg:inline-grid"
              aria-label="Pretraga"
            >
              <IconSearch size={20} />
            </Link>
            <SavedLink />
            <CartButton />
          </div>
        </div>
      </header>
    </>
  );
}
