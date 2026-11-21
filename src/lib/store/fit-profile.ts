"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AdviceMemo, FitProfile } from "@/lib/fit/engine";

export type FitMethod = "mjere" | "farmerke" | "broj" | "visina";

type FitState = {
  profile: FitProfile;
  method: FitMethod;
  /** The last recommendation shown, so the next model can explain a change. */
  lastAdvice: AdviceMemo | null;
  setMethod: (m: FitMethod) => void;
  update: (patch: Partial<FitProfile>) => void;
  setBody: (patch: NonNullable<FitProfile["body"]>) => void;
  remember: (memo: AdviceMemo) => void;
  reset: () => void;
};

const empty: FitProfile = { preference: "true" };

export const useFit = create<FitState>()(
  persist(
    (set) => ({
      profile: empty,
      method: "mjere",
      lastAdvice: null,
      setMethod: (method) => set({ method }),
      update: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      setBody: (patch) => set((s) => ({ profile: { ...s.profile, body: { ...s.profile.body, ...patch } } })),
      remember: (memo) => set({ lastAdvice: memo }),
      reset: () => set({ profile: empty, lastAdvice: null }),
    }),
    {
      name: "kemal-mjera",
      version: 1,
      storage: createJSONStorage(() => (typeof window === "undefined" ? (undefined as unknown as Storage) : window.localStorage)),
      skipHydration: true,
    },
  ),
);

/** Only the inputs belonging to the chosen method count. */
export function activeProfile(profile: FitProfile, method: FitMethod): FitProfile {
  const b = profile.body ?? {};
  switch (method) {
    case "mjere":
      return { preference: profile.preference, body: { waist: b.waist, hip: b.hip, thigh: b.thigh, inseam: b.inseam } };
    case "farmerke":
      return { preference: profile.preference, ownJeans: profile.ownJeans };
    case "broj":
      return { preference: profile.preference, label: profile.label };
    case "visina":
      return { preference: profile.preference, body: { height: b.height, weight: b.weight } };
  }
}
