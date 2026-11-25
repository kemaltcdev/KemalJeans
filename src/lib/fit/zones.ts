/**
 * "Kako će stajati": the advice as positions on a scale from tight to loose (or short to
 * long), one row per body zone. Pure, like the engine; the centimetres stay in the reasons.
 */
import { HIP_MIN, LENGTH_ALLOWANCE, PREF_SHIFT, THIGH_MIN, WAIST_EASE, type FitProduct, type OkAdvice } from "./engine";
import { MEASURE_LABEL, type FitPreference } from "./words";

export type ZoneKey = "waist" | "hip" | "thigh" | "length";

export type Zone = {
  key: ZoneKey;
  label: string;
  /** −1 tight (or short) … 0 right … +1 loose (or long). */
  pos: number;
  word: string;
  /** The body side of this zone was estimated, not measured. */
  estimated: boolean;
  ends: [string, string];
};

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/**
 * Ease (garment minus body, cm) to a place on the line. The fabric's own limits sit just
 * inside "uz tijelo" and "komotno", so "usko" and "široko" appear only where the engine
 * itself treats the size as too tight or too loose.
 */
function easePos(e: number, lo: number, ideal: number, hi: number) {
  const mid = Math.min(hi, Math.max(lo, ideal));
  if (e < lo) return -0.67 - 0.33 * Math.min(1, (lo - e) / 3);
  if (e <= mid) return -0.6 * ((mid - e) / Math.max(0.5, mid - lo));
  if (e <= hi) return 0.6 * ((e - mid) / Math.max(0.5, hi - mid));
  return 0.67 + 0.33 * Math.min(1, (e - hi) / 3);
}

function easeWord(pos: number) {
  if (pos < -0.66) return "usko";
  if (pos < -0.2) return "uz tijelo";
  if (pos <= 0.2) return "taman";
  if (pos <= 0.66) return "komotno";
  return "široko";
}

function lengthWord(pos: number) {
  if (pos < -0.33) return "kratko";
  if (pos > 0.33) return "dugo";
  return "taman";
}

const WIDTH_ENDS: [string, string] = ["Usko", "Široko"];
const LENGTH_ENDS: [string, string] = ["Kratko", "Dugo"];

export function fitZones(product: FitProduct, advice: OkAdvice, preference: FitPreference): Zone[] {
  if (product.sizeSystem === "BELT") return [];
  const stretch = product.fabric.stretch;
  const { body, garment } = advice;
  const zones: Zone[] = [];

  // Waist: the ideal ease for this fabric and preference sits in the middle.
  const range = WAIST_EASE[stretch];
  const waistPos = easePos(advice.waistEase, range.min, range.ideal + PREF_SHIFT[preference], range.max);
  zones.push({
    key: "waist",
    label: MEASURE_LABEL.waist,
    pos: waistPos,
    word: easeWord(waistPos),
    estimated: (body.waist?.level ?? 1) < 3,
    ends: WIDTH_ENDS,
  });

  if (body.hip && garment.hip) {
    const lo = HIP_MIN[stretch];
    const pos = easePos(garment.hip - body.hip.value, lo, lo + 4, lo + 10);
    zones.push({ key: "hip", label: MEASURE_LABEL.hip, pos, word: easeWord(pos), estimated: body.hip.level < 3, ends: WIDTH_ENDS });
  }

  if (body.thigh && garment.thigh) {
    const lo = THIGH_MIN[stretch];
    const pos = easePos(garment.thigh - body.thigh.value, lo, lo + 5, lo + 13);
    zones.push({ key: "thigh", label: MEASURE_LABEL.thigh, pos, word: easeWord(pos), estimated: body.thigh.level < 3, ends: WIDTH_ENDS });
  }

  const chosen = product.lengths.find((l) => l.length === advice.pick.length);
  if (body.inseam && chosen && product.cut) {
    const pos = clamp((chosen.inseam - (body.inseam.value + LENGTH_ALLOWANCE[product.cut])) / 4);
    zones.push({ key: "length", label: "Dužina", pos, word: lengthWord(pos), estimated: body.inseam.level < 3, ends: LENGTH_ENDS });
  }

  return zones;
}
