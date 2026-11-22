"use client";

import { createContext, useContext } from "react";
import { DEFAULT_SETTINGS, toPublicSettings, type PublicSettings } from "@/lib/settings/schema";

const Ctx = createContext<PublicSettings>(toPublicSettings(DEFAULT_SETTINGS));

/** Makes the shop's public settings (delivery, exchange, contact) available to client components. */
export function SettingsProvider({ value, children }: { value: PublicSettings; children: React.ReactNode }) {
  return <Ctx value={value}>{children}</Ctx>;
}

export function useSettings(): PublicSettings {
  return useContext(Ctx);
}
