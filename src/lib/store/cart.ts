"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

/**
 * Cart lives in the browser for the demo. Lines keep only identifiers and a
 * price snapshot; product data is always re-read from the catalog so a real
 * backend can take over by syncing these lines to a server cart.
 */
export type CartLine = {
  id: string; // productId|colorId|size|length
  productId: string;
  colorId: string;
  size: string;
  length?: string;
  qty: number;
  unitPrice: number;
};

export type PlacedOrder = {
  number: string;
  /** Secret part of the customer's status link (/narudzba/status/<token>). */
  token?: string;
  placedAt: string;
  lines: CartLine[];
  subtotal: number;
  shipping: number;
  total: number;
  customer: { name: string; phone: string; city: string; address: string; postal: string; email?: string; note?: string };
};

type CartState = {
  lines: CartLine[];
  lastOrder: PlacedOrder | null;
  /** Last removed line, for undo. */
  removed: { line: CartLine; index: number } | null;
  add: (line: Omit<CartLine, "id" | "qty">, qty?: number) => void;
  setQty: (id: string, qty: number) => void;
  changeVariant: (id: string, next: { size?: string; length?: string; colorId?: string }) => void;
  remove: (id: string) => void;
  undoRemove: () => void;
  clear: () => void;
  placeOrder: (order: PlacedOrder) => void;
  /** Takes the current prices the server reported (a price changed since the item was added). */
  applyPrices: (changes: { id: string; unitPrice: number }[]) => void;
};

export const lineId = (p: { productId: string; colorId: string; size: string; length?: string }) =>
  [p.productId, p.colorId, p.size, p.length ?? "-"].join("|");

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      lastOrder: null,
      removed: null,
      add: (line, qty = 1) =>
        set((s) => {
          const id = lineId(line);
          const existing = s.lines.find((l) => l.id === id);
          if (existing) {
            return { lines: s.lines.map((l) => (l.id === id ? { ...l, qty: l.qty + qty } : l)) };
          }
          return { lines: [...s.lines, { ...line, id, qty }] };
        }),
      setQty: (id, qty) =>
        set((s) => ({ lines: s.lines.map((l) => (l.id === id ? { ...l, qty: Math.max(1, qty) } : l)) })),
      changeVariant: (id, next) =>
        set((s) => {
          const line = s.lines.find((l) => l.id === id);
          if (!line) return s;
          const updated = { ...line, ...next };
          const newId = lineId(updated);
          const clash = s.lines.find((l) => l.id === newId && l.id !== id);
          if (clash) {
            return {
              lines: s.lines
                .filter((l) => l.id !== id)
                .map((l) => (l.id === newId ? { ...l, qty: l.qty + line.qty } : l)),
            };
          }
          return { lines: s.lines.map((l) => (l.id === id ? { ...updated, id: newId } : l)) };
        }),
      remove: (id) =>
        set((s) => {
          const index = s.lines.findIndex((l) => l.id === id);
          if (index < 0) return s;
          return { lines: s.lines.filter((l) => l.id !== id), removed: { line: s.lines[index], index } };
        }),
      undoRemove: () => {
        const r = get().removed;
        if (!r) return;
        set((s) => {
          const lines = [...s.lines];
          lines.splice(Math.min(r.index, lines.length), 0, r.line);
          return { lines, removed: null };
        });
      },
      clear: () => set({ lines: [], removed: null }),
      placeOrder: (order) => set({ lastOrder: order, lines: [], removed: null }),
      applyPrices: (changes) =>
        set((s) => ({
          lines: s.lines.map((l) => {
            const c = changes.find((x) => x.id === l.id);
            return c ? { ...l, unitPrice: c.unitPrice } : l;
          }),
        })),
    }),
    {
      name: "kemal-korpa",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? (undefined as unknown as Storage) : window.localStorage)),
      partialize: (s) => ({ lines: s.lines, lastOrder: s.lastOrder }),
      skipHydration: true,
    },
  ),
);
