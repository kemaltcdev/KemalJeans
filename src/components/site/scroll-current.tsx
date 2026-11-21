"use client";

import { useEffect, useRef } from "react";

/** Scrolls a horizontally scrolling list so its `aria-current` item is in view (phones). */
export function ScrollCurrentIntoView({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = ref.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = item.offsetLeft - list.offsetLeft - 16;
  }, []);
  return (
    <ul ref={ref} className={className}>
      {children}
    </ul>
  );
}
