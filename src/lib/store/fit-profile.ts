"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AdviceMemo, FitProfile } from "@/lib/fit/engine";

type Label = NonNullable<FitProfile["label"]>;
type OwnJeans = NonNullable<FitProfile["ownJeans"]>;

type FitState = {
  /** Everything the shopper entered; the engine uses the most precise source for each measure. */
  profile: FitProfile;
  /** The last recommendation shown, so the next model can explain a change. */
  lastAdvice: AdviceMemo | null;
  /** Bumped on reset, so open forms remount with empty fields. */
  rev: number;
  update: (patch: Partial<FitProfile>) => void;
  setBody: (patch: NonNullable<FitProfile["body"]>) => void;
  /** Patch the usual size ("Obično nosim W32 L32 kod …"). */
  setLabel: (patch: Partial<Label>) => void;
  /** Patch the measured own pair; stretch defaults to "malo se rasteže". */
  setOwnJeans: (patch: Partial<OwnJeans>) => void;
  remember: (memo: AdviceMemo) => void;
  reset: () => void;
};

const empty: FitProfile = { preference: "true" };

export const useFit = create<FitState>()(
  persist(
    (set) => ({
      profile: empty,
      lastAdvice: null,
      rev: 0,
      update: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      setBody: (patch) => set((s) => ({ profile: { ...s.profile, body: { ...s.profile.body, ...patch } } })),
      setLabel: (patch) =>
        set((s) => {
          const next = { brandId: null, waist: 0, ...s.profile.label, ...patch } as Label;
          return { profile: { ...s.profile, label: next } };
        }),
      setOwnJeans: (patch) =>
        set((s) => ({ profile: { ...s.profile, ownJeans: { stretch: "comfort", ...s.profile.ownJeans, ...patch } } })),
      remember: (memo) => set({ lastAdvice: memo }),
      reset: () => set((s) => ({ profile: empty, lastAdvice: null, rev: s.rev + 1 })),
    }),
    {
      name: "kemal-mjera",
      version: 2,
      migrate: migrateFit as (state: unknown, version: number) => FitState,
      partialize: (s) => ({ profile: s.profile, lastAdvice: s.lastAdvice, rev: s.rev }),
      storage: createJSONStorage(() => (typeof window === "undefined" ? (undefined as unknown as Storage) : window.localStorage)),
      skipHydration: true,
    },
  ),
);

/**
 * v1 → v2: the advisor no longer has methods, so every stored input counts. The thigh
 * field is gone from the form; a stored thigh would steer advice invisibly, so it goes.
 */
export function migrateFit(state: unknown, version: number): unknown {
  if (version >= 2) return state;
  const old = (state ?? {}) as { profile?: FitProfile; lastAdvice?: AdviceMemo | null };
  const profile: FitProfile = { ...empty, ...old.profile };
  if (profile.body) {
    const { thigh: _thigh, ...body } = profile.body;
    profile.body = body;
  }
  return { profile, lastAdvice: old.lastAdvice ?? null, rev: 0 };
}
