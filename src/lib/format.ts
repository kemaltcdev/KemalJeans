import type { Cut, Rise } from "@/lib/catalog/schema";

/** Deterministic Bosnian number format (same on server and client): 1.234,5 */
export function dec(n: number, max = 1, fixed = false) {
  const f = 10 ** max;
  const r = Math.round(n * f) / f;
  const [i, d0] = Math.abs(r).toFixed(max).split(".");
  const d = fixed ? d0 : d0?.replace(/0+$/, "");
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${r < 0 ? "−" : ""}${int}${d ? `,${d}` : ""}`;
}

/** 139 -> "139,00 KM" */
export function formatKM(n: number) {
  return `${dec(n, 2, true)} KM`;
}

/** Bosnian plural: 1 par, 2 para, 5 pari; 21 par, 22 para. */
export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const pairs = (n: number) => `${n} ${plural(n, "par", "para", "pari")}`;
export const pieces = (n: number) => `${n} ${plural(n, "komad", "komada", "komada")}`;
export const items = (n: number) => `${n} ${plural(n, "artikal", "artikla", "artikala")}`;

export const CUT_LABEL: Record<Cut, string> = {
  skinny: "Skinny",
  slim: "Slim",
  tapered: "Tapered",
  straight: "Straight",
  regular: "Regular",
  relaxed: "Relaxed",
  loose: "Loose",
};

export const CUT_HINT: Record<Cut, string> = {
  skinny: "Uz nogu od struka do članka",
  slim: "Uži kroz bedra, blago sužen",
  tapered: "Mjesta gore, uzak dolje",
  straight: "Ravna nogavica od bedra do poruba",
  regular: "Klasičan, dovoljno mjesta",
  relaxed: "Široko kroz bedra i sjedalo",
  loose: "Široka nogavica cijelom dužinom",
};

export const RISE_LABEL: Record<Rise, string> = {
  niski: "Niski struk",
  srednji: "Srednji struk",
  visoki: "Visoki struk",
};

export function sizeLabel(size: string, length?: string, system: "WL" | "BELT" = "WL") {
  if (system === "BELT") return `${size} cm`;
  return length ? `W${size} L${length}` : `W${size}`;
}
