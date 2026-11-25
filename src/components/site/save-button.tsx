"use client";

import { useState } from "react";
import { IconHeart } from "@/components/icons";
import { useSaved } from "@/lib/store/saved";
import { useHydrated } from "./hydrate";

/**
 * Save / unsave a product. `overlay` sits on a card image (a small frosted
 * square); `inline` sits beside the product name as a labelled text button.
 * Saving pops the heart once, so the tap is felt; restoring saved state on load does not.
 */
export function SaveButton({ productId, name, variant = "overlay" }: { productId: string; name: string; variant?: "overlay" | "inline" }) {
  const hydrated = useHydrated();
  const saved = useSaved((s) => s.ids.includes(productId));
  const toggle = useSaved((s) => s.toggle);
  const [pops, setPops] = useState(0);
  const on = hydrated && saved;
  const label = on ? `Ukloni ${name} iz sačuvanih` : `Sačuvaj ${name}`;
  const onClick = () => {
    if (!on) setPops((n) => n + 1);
    toggle(productId);
  };
  const heart = (size: number) => (
    <IconHeart
      key={pops}
      size={size}
      filled={on}
      className={`${on ? "text-red" : variant === "overlay" ? "text-ink" : ""} ${on && pops > 0 ? "animate-[heart-pop_420ms_var(--ease-out-expo)]" : ""}`}
    />
  );

  if (variant === "inline") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={on}
        aria-label={label}
        className="label inline-flex min-h-11 items-center gap-2 text-ink-2 transition-colors hover:text-ink"
      >
        {heart(18)}
        {on ? "Sačuvano" : "Sačuvaj"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className="absolute top-1.5 right-1.5 z-10 inline-grid size-11 place-items-center"
    >
      <span className="inline-grid size-8 place-items-center bg-paper/70 backdrop-blur-[12px] transition-colors hover:bg-paper">
        {heart(17)}
      </span>
    </button>
  );
}
