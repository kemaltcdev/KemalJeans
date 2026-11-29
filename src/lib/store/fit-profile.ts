"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AdviceMemo, FitProfile, InputSource } from "@/lib/fit/engine";

type Label = NonNullable<FitProfile["label"]>;
type OwnJeans = NonNullable<FitProfile["ownJeans"]>;

type FitState = {
  /** Everything the shopper entered; the source typed into last wins, then the most precise one. */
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

/** A typed waist, hip or length makes its source the one the advice trusts; height, brand or feel do not. */
const lastAfter = (prev: InputSource | undefined, src: InputSource, value: number | undefined) => (value ? src : prev);

export const useFit = create<FitState>()(
  persist(
    (set) => ({
      profile: empty,
      lastAdvice: null,
      rev: 0,
      update: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      setBody: (patch) =>
        set((s) => ({ profile: { ...s.profile, body: { ...s.profile.body, ...patch }, last: lastAfter(s.profile.last, "mjera", patch.waist ?? patch.inseam ?? patch.hip) } })),
      setLabel: (patch) =>
        set((s) => {
          const next = { brandId: null, waist: 0, ...s.profile.label, ...patch } as Label;
          return { profile: { ...s.profile, label: next, last: lastAfter(s.profile.last, "broj", patch.waist || patch.length) } };
        }),
      setOwnJeans: (patch) =>
        set((s) => ({
          profile: { ...s.profile, ownJeans: { stretch: "comfort", ...s.profile.ownJeans, ...patch }, last: lastAfter(s.profile.last, "farmerke", patch.waistFlat ?? patch.inseam) },
        })),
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
 * v1 → v2: the advisor no longer has methods. Only the inputs of the method the shopper had
 * chosen are kept (the others were invisible and would now steer the advice), and that method
 * becomes the trusted source. The thigh field is gone from the form, so it goes too.
 */
export function migrateFit(state: unknown, version: number): unknown {
  if (version >= 2) return state;
  const old = (state ?? {}) as { profile?: FitProfile; method?: string; lastAdvice?: AdviceMemo | null };
  const p: FitProfile = { ...empty, ...old.profile };
  const b = p.body ?? {};
  const keep = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));
  let profile: FitProfile;
  switch (old.method) {
    case "mjere":
      profile = { preference: p.preference, body: keep({ waist: b.waist, hip: b.hip, inseam: b.inseam }), last: "mjera" };
      break;
    case "farmerke":
      profile = { preference: p.preference, ...(p.ownJeans && { ownJeans: p.ownJeans }), last: "farmerke" };
      break;
    case "broj":
      profile = { preference: p.preference, ...(p.label && { label: p.label }), last: "broj" };
      break;
    case "visina":
      profile = { preference: p.preference, body: keep({ height: b.height, weight: b.weight }) };
      break;
    default: {
      // No method stored (v1 default was "mjere" and only the tape fields were visible).
      profile = { preference: p.preference, body: keep({ waist: b.waist, hip: b.hip, inseam: b.inseam }), last: "mjera" };
    }
  }
  return { profile, lastAdvice: old.lastAdvice ?? null, rev: 0 };
}
