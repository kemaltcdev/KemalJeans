"use client";

import Link from "next/link";
import { IconBag, IconHeart } from "@/components/icons";
import { useCart } from "@/lib/store/cart";
import { useSaved } from "@/lib/store/saved";
import { useUI } from "@/lib/store/ui";
import { useHydrated } from "./hydrate";

/** Header link to saved items; a small ink count once something is saved. */
export function SavedLink() {
  const hydrated = useHydrated();
  const count = useSaved((s) => s.ids.length);
  const shown = hydrated ? count : 0;
  return (
    <Link
      href="/sacuvano"
      className="relative inline-grid size-11 place-items-center transition-opacity hover:opacity-60"
      aria-label={shown ? `Sačuvano, ${shown}` : "Sačuvano"}
    >
      <IconHeart size={20} />
      {shown > 0 && (
        <span aria-hidden="true" className="num absolute top-1.5 right-0.5 grid h-4 min-w-4 place-items-center bg-ink px-1 text-[0.6875rem] font-medium text-paper">
          {shown}
        </span>
      )}
    </Link>
  );
}

export function CartButton() {
  const hydrated = useHydrated();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.qty, 0));
  const open = useUI((s) => s.openCart);
  const shown = hydrated ? count : 0;
  return (
    <button
      type="button"
      id="korpa-link"
      onClick={() => open()}
      aria-haspopup="dialog"
      className="relative inline-grid size-11 place-items-center transition-opacity hover:opacity-60"
      aria-label={shown ? `Korpa, ${shown} ${shown === 1 ? "artikal" : "artikla"}` : "Korpa, prazna"}
    >
      <IconBag size={20} />
      {shown > 0 && (
        <span
          key={shown}
          aria-hidden="true"
          className="num absolute top-1.5 right-0.5 grid h-4 min-w-4 animate-[badge-pop_360ms_var(--ease-out-expo)_both] place-items-center bg-red px-1 text-[0.6875rem] font-medium text-paper"
        >
          {shown}
        </span>
      )}
    </button>
  );
}
