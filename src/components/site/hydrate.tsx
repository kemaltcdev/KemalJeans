"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useCart } from "@/lib/store/cart";
import { useFit } from "@/lib/store/fit-profile";
import { useRecent, useSaved } from "@/lib/store/saved";

const STORES = [useCart, useFit, useSaved, useRecent] as const;

/** Rehydrates persisted stores after the first client render. */
export function StoreHydrator() {
  useEffect(() => {
    for (const s of STORES) void s.persist.rehydrate();
  }, []);
  return null;
}

function subscribe(cb: () => void) {
  const offs = STORES.map((s) => s.persist.onFinishHydration(cb));
  return () => offs.forEach((off) => off());
}

/** True once every persisted store (cart, fit profile, saved, recently viewed) is loaded in the browser. */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => STORES.every((s) => s.persist.hasHydrated()),
    () => false,
  );
}
