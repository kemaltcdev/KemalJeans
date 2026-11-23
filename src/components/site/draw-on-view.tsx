"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Measurement lines inside draw themselves once when the block scrolls into view.
 * Server HTML has no state, so without JS (or with reduced motion) everything is simply
 * visible; only blocks still below the fold are "armed" (hidden) after hydration.
 */
export function DrawOnView({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "armed" | "drawn">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.85) return; // already on screen: leave as is
    setState("armed");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("drawn");
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} data-draw={state} className={className}>
      {children}
    </div>
  );
}
