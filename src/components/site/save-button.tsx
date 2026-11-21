"use client";

import { IconHeart } from "@/components/icons";
import { useSaved } from "@/lib/store/saved";
import { useHydrated } from "./hydrate";

/**
 * Save / unsave a product. `overlay` sits on a card image (a small frosted
 * square); `inline` sits beside the product name as a labelled text button.
 */
export function SaveButton({ productId, name, variant = "overlay" }: { productId: string; name: string; variant?: "overlay" | "inline" }) {
  const hydrated = useHydrated();
  const saved = useSaved((s) => s.ids.includes(productId));
  const toggle = useSaved((s) => s.toggle);
  const on = hydrated && saved;
  const label = on ? `Ukloni ${name} iz sačuvanih` : `Sačuvaj ${name}`;

  if (variant === "inline") {
    return (
      <button
        type="button"
        onClick={() => toggle(productId)}
        aria-pressed={on}
        aria-label={label}
        className="label inline-flex min-h-11 items-center gap-2 text-ink-2 transition-colors hover:text-ink"
      >
        <IconHeart size={18} filled={on} className={on ? "text-red" : ""} />
        {on ? "Sačuvano" : "Sačuvaj"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toggle(productId)}
      aria-pressed={on}
      aria-label={label}
      className="absolute top-1.5 right-1.5 z-10 inline-grid size-11 place-items-center"
    >
      <span className="inline-grid size-8 place-items-center bg-paper/70 backdrop-blur-[12px] transition-colors hover:bg-paper">
        <IconHeart size={17} filled={on} className={on ? "text-red" : "text-ink"} />
      </span>
    </button>
  );
}
