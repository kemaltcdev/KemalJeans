/** Order statuses as stored, their Bosnian labels, and the allowed next steps. Client-safe. */
export const ORDER_STATUSES = ["nova", "potvrdjena", "poslana", "isporucena", "otkazana", "vracena"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  nova: "Nova",
  potvrdjena: "Potvrđena",
  poslana: "Poslana",
  isporucena: "Isporučena",
  otkazana: "Otkazana",
  vracena: "Vraćena",
};

export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  nova: ["potvrdjena", "otkazana"],
  potvrdjena: ["poslana", "otkazana"],
  poslana: ["isporucena", "vracena"],
  isporucena: ["vracena"],
  otkazana: [],
  vracena: [],
};

const TZ = "Europe/Sarajevo";
const dateTime = new Intl.DateTimeFormat("bs-BA", { timeZone: TZ, day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const timeOnly = new Intl.DateTimeFormat("bs-BA", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "14:05" for today, "21. 11. 2026. 14:05" otherwise, in Sarajevo time. */
export function formatOrderTime(d: Date, now = new Date()): string {
  return dayKey.format(d) === dayKey.format(now) ? `Danas ${timeOnly.format(d)}` : dateTime.format(d);
}
