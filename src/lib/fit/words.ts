/**
 * The one vocabulary for size in the whole shop: the advisor, the measurement table, the
 * comparison, the technical drawing and the help pages all name things the same way, so a
 * shopper never has to learn that "sjedalo" and "bokovi" are the same measurement.
 */
import type { StretchClass } from "@/lib/catalog/schema";

export type FitPreference = "snug" | "true" | "relaxed";
/** How a size feels: the shopper's usual size, or a pair they received. */
export type FitFeel = "taman" | "usko" | "siroko";
export type Confidence = "visoka" | "srednja" | "niska";

export const STRETCH_LABEL: Record<StretchClass, string> = {
  rigid: "ne rasteže se",
  comfort: "malo se rasteže",
  stretch: "rasteže se",
  super: "jako se rasteže",
};

/** Garment and body measurements. `inseam` is the garment's leg; the body's is "Dužina noge". */
export const MEASURE_LABEL = {
  waist: "Struk",
  hip: "Bokovi",
  thigh: "Bedro",
  knee: "Koljeno",
  legOpening: "Širina nogavice",
  frontRise: "Visina sprijeda",
  backRise: "Visina straga",
  inseam: "Dužina nogavice",
} as const;
export type MeasureKey = keyof typeof MEASURE_LABEL;

export const BODY_INSEAM_LABEL = "Dužina noge";

export const PREF_LABEL: Record<FitPreference, { label: string; hint: string }> = {
  snug: { label: "Uz tijelo", hint: "Uže, prati liniju noge." },
  true: { label: "Normalno", hint: "Kako je model krojen." },
  relaxed: { label: "Komotnije", hint: "Više prostora u struku i bedrima." },
};

/** Answers to "Kako Vam taj broj stoji?" in the advisor. */
export const FEEL_LABEL: Record<FitFeel, string> = {
  taman: "Taman",
  usko: "Malo usko",
  siroko: "Malo široko",
};

/** Answers to "Kako Vam stoji?" after an order arrives. */
export const REPORT_LABEL: Record<FitFeel, string> = {
  usko: "Usko",
  taman: "Taman",
  siroko: "Široko",
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  visoka: "Vrlo sigurno",
  srednja: "Prilično sigurno",
  niska: "Okvirno",
};

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
