"use client";

import { create } from "zustand";

/** Transient UI state shared across the layout (not persisted). */
type UIState = {
  cartOpen: boolean;
  /** Line id highlighted in the mini cart after an add. */
  justAdded: string | null;
  openCart: (justAdded?: string | null) => void;
  closeCart: () => void;
};

export const useUI = create<UIState>()((set) => ({
  cartOpen: false,
  justAdded: null,
  openCart: (justAdded = null) => set({ cartOpen: true, justAdded }),
  closeCart: () => set({ cartOpen: false, justAdded: null }),
}));
