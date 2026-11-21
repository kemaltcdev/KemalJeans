"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

/**
 * Saved items ("Sačuvano"): product ids only, newest first. Product data is
 * always re-read from the catalog, so a removed product simply drops out.
 */
type SavedState = {
  ids: string[];
  toggle: (id: string) => void;
  remove: (id: string) => void;
};

export const useSaved = create<SavedState>()(
  persist(
    (set) => ({
      ids: [],
      toggle: (id) => set((s) => ({ ids: s.ids.includes(id) ? s.ids.filter((x) => x !== id) : [id, ...s.ids] })),
      remove: (id) => set((s) => ({ ids: s.ids.filter((x) => x !== id) })),
    }),
    {
      name: "kemal-sacuvano",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? (undefined as unknown as Storage) : window.localStorage)),
      skipHydration: true,
    },
  ),
);

/** Recently viewed products, newest first, capped. */
const RECENT_MAX = 12;

type RecentState = {
  ids: string[];
  seen: (id: string) => void;
};

export const useRecent = create<RecentState>()(
  persist(
    (set) => ({
      ids: [],
      seen: (id) => set((s) => (s.ids[0] === id ? s : { ids: [id, ...s.ids.filter((x) => x !== id)].slice(0, RECENT_MAX) })),
    }),
    {
      name: "kemal-pregledano",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? (undefined as unknown as Storage) : window.localStorage)),
      skipHydration: true,
    },
  ),
);
