/**
 * KEMAL JEANS fit engine. Pure functions, no I/O: runs in the browser today
 * and can move to the server unchanged.
 *
 * Idea: never compare label to label. Turn whatever the shopper knows into
 * an estimate of the BODY in centimetres (with a confidence level per
 * dimension), then compare the body against the MEASURED GARMENT of every
 * size of this exact model, using ease targets that depend on how much the
 * fabric stretches. Every verdict carries its reasons in centimetres.
 */
import type { Brand, Cut, Product, SizeMeasurements, StretchClass } from "@/lib/catalog/schema";
import { dec } from "@/lib/format";
import { MEASURE_LABEL, STRETCH_LABEL, type Confidence, type FitFeel, type FitPreference } from "./words";

export { STRETCH_LABEL };
export type { Confidence, FitFeel, FitPreference };

/* ---------- inputs -------------------------------------------------------- */

export type FitProfile = {
  /** Body measurements, cm. */
  body?: {
    waist?: number;
    hip?: number;
    thigh?: number;
    inseam?: number;
    height?: number;
    weight?: number;
  };
  /** A pair the shopper owns and likes, measured flat at home. */
  ownJeans?: {
    waistFlat?: number;
    inseam?: number;
    stretch: StretchClass;
  };
  /** "I usually wear W32 L32 (in brand X), and it feels right / a bit tight / a bit loose". brandId null = other brand. */
  label?: { brandId: string | null; waist: number; length?: number; feel?: FitFeel };
  /** Which source the shopper entered a waist or length into last; it wins over older inputs. */
  last?: InputSource;
  preference: FitPreference;
};

export type InputSource = "mjera" | "farmerke" | "broj";

export type Level = 1 | 2 | 3;
export type Source = "mjera" | "farmerke" | "broj" | "visina-tezina" | "procjena";
type Est = { value: number; level: Level; source: Source };

export type BodyEstimate = {
  waist?: Est;
  hip?: Est;
  thigh?: Est;
  inseam?: Est;
};

/* ---------- fabric behaviour --------------------------------------------- */

/** Garment minus body at the waist, cm. */
export const WAIST_EASE: Record<StretchClass, { ideal: number; min: number; max: number }> = {
  rigid: { ideal: 2, min: 0, max: 5 },
  comfort: { ideal: 1, min: -1, max: 4 },
  stretch: { ideal: 0, min: -2, max: 3 },
  super: { ideal: -2, min: -4.5, max: 1.5 },
};
export const HIP_MIN: Record<StretchClass, number> = { rigid: 3, comfort: 1, stretch: -1, super: -4 };
export const THIGH_MIN: Record<StretchClass, number> = { rigid: 3, comfort: 1.5, stretch: 0, super: -3 };
export const PREF_SHIFT: Record<FitPreference, number> = { snug: -1, true: 0, relaxed: 1.5 };
/** A usual size that feels tight means the body is bigger than that size is cut for, and the reverse. */
export const FEEL_SHIFT: Record<FitFeel, number> = { taman: 0, usko: 1.5, siroko: -1.5 };

/** Inseam allowance by cut: how much longer than the leg the hem should sit. */
export const LENGTH_ALLOWANCE: Record<Cut, number> = {
  skinny: -2,
  slim: 0,
  tapered: -1,
  straight: 1,
  regular: 1,
  relaxed: 1,
  loose: 2,
};

/* ---------- formatting --------------------------------------------------- */

export function cm(n: number, signed = false) {
  const v = Math.round(n * 10) / 10;
  const s = dec(Math.abs(v));
  if (!signed) return `${v < 0 ? "−" : ""}${s} cm`;
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${s} cm`;
}

/* ---------- body estimate ------------------------------------------------ */

export function estimateBody(profile: FitProfile, brands: Brand[]): BodyEstimate {
  const est: BodyEstimate = {};
  const b = profile.body ?? {};

  // Waist and length: the source entered last, then body tape > own jeans > label size > height/weight.
  const order = (["mjera", "farmerke", "broj"] as const).slice().sort((x, y) => Number(y === profile.last) - Number(x === profile.last));
  const brand = profile.label ? brands.find((x) => x.id === profile.label!.brandId) : undefined;
  const waistFrom: Record<InputSource, () => Est | undefined> = {
    mjera: () => (b.waist ? { value: b.waist, level: 3, source: "mjera" } : undefined),
    farmerke: () => {
      const own = profile.ownJeans;
      return own?.waistFlat ? { value: own.waistFlat * 2 - WAIST_EASE[own.stretch].ideal, level: 3, source: "farmerke" } : undefined;
    },
    broj: () => {
      const label = profile.label;
      if (!label?.waist) return undefined;
      const garment = label.waist * 2.54 + (brand ? brand.labelOffsetCm : 4);
      const feel = FEEL_SHIFT[label.feel ?? "taman"];
      return { value: garment - WAIST_EASE.comfort.ideal + feel, level: brand ? 2 : 1, source: "broj" };
    },
  };
  for (const src of order) est.waist ??= waistFrom[src]();
  if (!est.waist && b.height && b.weight) {
    const bmi = b.weight / (b.height / 100) ** 2;
    est.waist = { value: 2.1 * bmi + 33 + (b.height - 178) * 0.15, level: 1, source: "visina-tezina" };
  }

  if (b.hip) est.hip = { value: b.hip, level: 3, source: "mjera" };
  else if (est.waist) est.hip = { value: est.waist.value + 13, level: 1, source: "procjena" };

  if (b.thigh) est.thigh = { value: b.thigh, level: 3, source: "mjera" };
  else if (est.hip) est.thigh = { value: est.hip.value * 0.57, level: 1, source: "procjena" };

  const inseamFrom: Record<InputSource, () => Est | undefined> = {
    mjera: () => (b.inseam ? { value: b.inseam, level: 3, source: "mjera" } : undefined),
    farmerke: () =>
      profile.ownJeans?.inseam ? { value: profile.ownJeans.inseam - LENGTH_ALLOWANCE.regular, level: 3, source: "farmerke" } : undefined,
    broj: () =>
      profile.label?.length ? { value: profile.label.length * 2.54 - LENGTH_ALLOWANCE.regular, level: 2, source: "broj" } : undefined,
  };
  for (const src of order) est.inseam ??= inseamFrom[src]();
  if (!est.inseam && b.height) est.inseam = { value: b.height * 0.45, level: 1, source: "visina-tezina" };

  return est;
}

export function hasAnyInput(profile: FitProfile) {
  const b = profile.body ?? {};
  return Boolean(
    b.waist || (b.height && b.weight) || profile.ownJeans?.waistFlat || profile.label?.waist,
  );
}

/* ---------- advice ------------------------------------------------------- */

export type Tone = "ok" | "warn" | "info";
export type Reason = { key: string; tone: Tone; text: string };

export type SizePick = { size: string; length?: string };

export type Advice =
  | { status: "no-profile" }
  | { status: "no-product-data"; reasons: Reason[] }
  | { status: "out-of-range"; direction: "too-small" | "too-large"; reasons: Reason[] }
  | {
      status: "ok";
      pick: SizePick;
      /** Second size when the shopper is between two sizes. */
      alternate?: SizePick & { why: string };
      between: boolean;
      confidence: Confidence;
      /** Measurements that would make the advice more certain (jeans only). */
      missing: ("inseam" | "hip")[];
      reasons: Reason[];
      waistEase: number;
      garment: SizeMeasurements;
      /** cm to take off at the hem, when the closest length is long. */
      hemCm?: number;
      lengthKnown: boolean;
      body: BodyEstimate;
    };

export type OkAdvice = Extract<Advice, { status: "ok" }>;

type Scored = {
  m: SizeMeasurements;
  score: number;
  waistEase: number;
  feasible: boolean;
  flags: string[];
};

function scoreSizes(product: FitProduct, body: BodyEstimate, pref: FitPreference): Scored[] {
  const stretch = product.fabric.stretch;
  const ease = WAIST_EASE[stretch];
  const ideal = ease.ideal + PREF_SHIFT[pref];
  return product.measurements.map((m) => {
    const flags: string[] = [];
    const waistEase = m.waist - body.waist!.value;
    let score = Math.abs(waistEase - ideal);
    let feasible = true;
    if (waistEase < ease.min) {
      feasible = false;
      flags.push("tight-waist");
    }
    if (waistEase > ease.max) {
      score += 2;
      flags.push("loose-waist");
    }
    if (body.hip && m.hip) {
      const hipEase = m.hip - body.hip.value;
      const short = HIP_MIN[stretch] - hipEase;
      if (short > 0) {
        score += short * (body.hip.level === 3 ? 1.5 : 0.6);
        flags.push("tight-hip");
        if (body.hip.level === 3 && short > 3) feasible = false;
      }
    }
    if (body.thigh && m.thigh) {
      const thighEase = m.thigh - body.thigh.value;
      const short = THIGH_MIN[stretch] - thighEase;
      if (short > 0) {
        score += short * (body.thigh.level === 3 ? 1.2 : 0.4);
        flags.push("tight-thigh");
      }
    }
    return { m, score, waistEase, feasible, flags };
  });
}

function confidenceOf(body: BodyEstimate, missing: string[] = []): Confidence {
  const l = body.waist?.level ?? 1;
  const c: Confidence = l === 3 ? "visoka" : l === 2 ? "srednja" : "niska";
  // A waist alone cannot make jeans advice "high": length and hips decide the fit too.
  return c === "visoka" && missing.length > 0 ? "srednja" : c;
}

function missingMeasures(profile: FitProfile): ("inseam" | "hip")[] {
  const out: ("inseam" | "hip")[] = [];
  if (!(profile.body?.inseam || profile.ownJeans?.inseam || profile.label?.length)) out.push("inseam");
  // A pair that fits already proves the seat; only a tape or a label leaves the hips open.
  if (!(profile.body?.hip || profile.ownJeans?.waistFlat)) out.push("hip");
  return out;
}

/** Ease in plain words: a small or negative number reads as "too tight", but is how stretch denim is cut. */
export function easeWords(ease: number): string {
  if (ease < 0) return "uz tijelo (rasteže se)";
  if (ease < 1.5) return "uz tijelo";
  if (ease < 4) return "udobno";
  return "komotno";
}

/** "Struk smo računali iz …": genitive after "iz". */
const SOURCE_TEXT: Record<Source, string> = {
  mjera: "Vaših mjera",
  farmerke: "mjera Vaših farmerki",
  broj: "broja koji obično nosite",
  "visina-tezina": "visine i težine",
  procjena: "procjene",
};
const sourceReason = (s: Source): Reason => ({ key: "source", tone: "info", text: `Struk smo računali iz ${SOURCE_TEXT[s]}.` });

/* ---------- what customers report ---------------------------------------- */

export type FitSignal = "small" | "large";

/**
 * What real customers say about a model (size exchanges and "Kako Vam stoji?" answers).
 * Silent until at least 5 answers, and only for a clear lean: 30 % or more to one side
 * and at least twice the other side.
 */
export function fitSignal(fb: Product["fitFeedback"]): FitSignal | null {
  if (!fb || fb.answers < 5) return null;
  const lean = (a: number, b: number) => a / fb.answers >= 0.3 && a >= 2 * b;
  if (lean(fb.tooSmall, fb.tooLarge)) return "small";
  if (lean(fb.tooLarge, fb.tooSmall)) return "large";
  return null;
}

/** One plain line for the product page, when customers lean one way. */
export function fitSignalText(signal: FitSignal) {
  return `Kupci javljaju da ovaj model kroji ${signal === "small" ? "uže" : "šire"} od očekivanog.`;
}

function feedbackReason(fb: NonNullable<Product["fitFeedback"]>, signal: FitSignal): Reason {
  const n = signal === "small" ? fb.tooSmall : fb.tooLarge;
  return {
    key: "feedback",
    tone: "info",
    text: `Kupci javljaju da ovaj model kroji ${signal === "small" ? "uže" : "šire"} od očekivanog (${n} od ${fb.answers} odgovora). To smo uzeli u obzir.`,
  };
}

/** What size advice needs from a product: the measured part only (no photos, colours or stock). */
export type FitProduct = Pick<Product, "id" | "brandId" | "sizeSystem" | "cut" | "fabric" | "measurements" | "lengths" | "fitFeedback">;

export const toFitProduct = (p: Product): FitProduct => ({
  id: p.id,
  brandId: p.brandId,
  sizeSystem: p.sizeSystem,
  cut: p.cut,
  fabric: p.fabric,
  measurements: p.measurements,
  lengths: p.lengths,
  fitFeedback: p.fitFeedback,
});

export function adviseSize(product: FitProduct, profile: FitProfile, brands: Brand[]): Advice {
  if (!hasAnyInput(profile)) return { status: "no-profile" };

  const body = estimateBody(profile, brands);
  if (!body.waist) return { status: "no-profile" };

  if (product.measurements.length === 0) {
    return {
      status: "no-product-data",
      reasons: [
        {
          key: "data",
          tone: "warn",
          text: "Ovaj model još nismo izmjerili, pa ne možemo dati pouzdan savjet. Birajte po broju koji nosite u sličnim krojevima ili nas pitajte.",
        },
      ],
    };
  }

  if (product.sizeSystem === "BELT") return adviseBelt(product, body);

  const scored = scoreSizes(product, body, profile.preference);
  const feasible = scored.filter((s) => s.feasible);
  const reasons: Reason[] = [];
  const stretch = product.fabric.stretch;

  if (feasible.length === 0) {
    const largest = scored[scored.length - 1];
    const waistOkButSeat = scored.some((s) => !s.flags.includes("tight-waist") && s.flags.includes("tight-hip"));
    if (waistOkButSeat && body.hip) {
      return {
        status: "out-of-range",
        direction: "too-small",
        reasons: [
          {
            key: "hip",
            tone: "warn",
            text: `Struk bi odgovarao, ali je ovaj kroj tijesan u bokovima: najveća veličina ima ${cm(largest?.m.hip ?? 0)}, a Vi ${cm(body.hip.value)}. Pogledajte širi kroj: regular, straight ili relaxed.`,
          },
        ],
      };
    }
    return {
      status: "out-of-range",
      direction: largest && largest.waistEase < WAIST_EASE[stretch].min ? "too-small" : "too-large",
      reasons: [
        {
          key: "range",
          tone: "warn",
          text: `Ni najveća veličina ovog modela (W${largest?.m.size}, struk ${cm(largest?.m.waist ?? 0)}) nije dovoljno široka za Vaš struk od ${cm(body.waist.value)}.`,
        },
      ],
    };
  }

  feasible.sort((a, b) => a.score - b.score);
  let best = feasible[0];
  const sizes = product.measurements.map((m) => m.size);
  const neighbours = feasible.filter(
    (s) =>
      s !== best &&
      Math.abs(sizes.indexOf(s.m.size) - sizes.indexOf(best.m.size)) === 1 &&
      s.score - best.score <= 1.2,
  );
  let alt: Scored | undefined = neighbours[0];
  const missing = missingMeasures(profile);
  let between = Boolean(alt);

  const signal = fitSignal(product.fitFeedback);
  if (alt) {
    // Decide the tie the way a tailor would: by fabric and preference, then by what customers
    // report; the waist and seat limits have the last word.
    const smaller = Number(alt.m.size) < Number(best.m.size) ? alt : best;
    const larger = smaller === alt ? best : alt;
    const S = `W${smaller.m.size}`;
    const L = `W${larger.m.size}`;
    let choose = smaller;
    let why = "";
    const tie = (pick: Scored, because: string) => {
      choose = pick;
      why = `Između ${S} i ${L}. Preporučujemo W${pick.m.size}: ${because}.`;
    };
    tie(smaller, "tkanina se rasteže, a veći broj bi stajao labavo");
    if (profile.preference === "relaxed") tie(larger, "volite komotnije");
    else if (profile.preference === "true" && product.fabric.relaxCm < 1) tie(larger, "tkanina se gotovo ne rasteže");
    if (signal === "small") tie(larger, "kupci javljaju da ovaj model kroji uže");
    else if (signal === "large") tie(smaller, "kupci javljaju da ovaj model kroji šire");
    if (larger.flags.includes("loose-waist") && !smaller.flags.includes("tight-hip")) tie(smaller, `${L} bi bio širok u struku`);
    if (smaller.flags.includes("tight-hip") && !larger.flags.includes("tight-hip"))
      tie(larger, `${S} bi bio tijesan u bokovima, a struk se pritegne kaišem`);
    best = choose;
    alt = choose === smaller ? larger : smaller;
    reasons.push({ key: "choice", tone: "info", text: why });
  }

  // Waist reason.
  const loose = best.flags.includes("loose-waist");
  reasons.push({
    key: "waist",
    tone: loose ? "warn" : "ok",
    text: `${MEASURE_LABEL.waist}: W${best.m.size} ima ${cm(best.m.waist)}, Vi ${cm(body.waist.value)}. ${
      best.waistEase < 0
        ? `Komad je ${cm(-best.waistEase)} uži, ali se tkanina rasteže, pa sjeda uz tijelo.`
        : loose
          ? `Ostaje ${cm(best.waistEase)} prostora, široko u struku. Trebaće kaiš.`
          : `Ostaje ${cm(best.waistEase)} prostora: ${easeWords(best.waistEase)}.`
    }`,
  });

  if (best.flags.includes("tight-hip") && body.hip) {
    reasons.push({
      key: "hip",
      tone: "warn",
      text:
        body.hip.level === 3
          ? `Bokovi: ${cm(best.m.hip!)} na Vaših ${cm(body.hip.value)}. Biće tijesno.`
          : `Bokovi bi mogli biti tijesni. Procijenili smo ih iz struka; upišite obim bokova da provjerimo.`,
    });
  } else if (body.hip && best.m.hip) {
    const hipEase = best.m.hip - body.hip.value;
    reasons.push({
      key: "hip",
      tone: body.hip.level === 3 ? "ok" : "info",
      text:
        body.hip.level !== 3
          ? `Bokove nismo mjerili; po procjeni ima dovoljno mjesta.`
          : hipEase >= 0
            ? `Bokovi: ostaje ${cm(hipEase)} prostora.`
            : `Bokovi: komad je ${cm(-hipEase)} uži, ali se tkanina rasteže, pa sjeda uz tijelo.`,
    });
  }
  if (best.flags.includes("tight-thigh") && body.thigh) {
    reasons.push({
      key: "thigh",
      tone: "warn",
      text:
        body.thigh.level === 3
          ? `Bedro: nogavica ima ${cm(best.m.thigh!)}, Vi ${cm(body.thigh.value)}. Biće uz nogu.`
          : `Kroj je uzak kroz bedra. Ako imate jača bedra, uzmite broj više ili širi kroj.`,
    });
  }

  if (product.fabric.relaxCm >= 1) {
    reasons.push({
      key: "fabric",
      tone: "info",
      text: `Tkanina u struku popusti oko ${cm(product.fabric.relaxCm)} nakon prvih nošenja.`,
    });
  }

  // Length.
  let length: string | undefined;
  let hemCm: number | undefined;
  const lengthKnown = Boolean(body.inseam);
  if (product.lengths.length) {
    if (body.inseam && product.cut) {
      const target = body.inseam.value + LENGTH_ALLOWANCE[product.cut];
      const sorted = [...product.lengths].sort((a, b) => a.inseam - b.inseam);
      const longEnough = sorted.find((l) => l.inseam >= target - 1.5);
      const chosen = longEnough ?? sorted[sorted.length - 1];
      length = chosen.length;
      const diff = chosen.inseam - target;
      if (diff < -2) {
        reasons.push({
          key: "length",
          tone: "warn",
          text: `Najduža nogavica (L${chosen.length}, ${cm(chosen.inseam)}) biće Vam oko ${cm(-diff)} kraća nego što ovaj kroj traži.`,
        });
      } else if (diff > 2.5) {
        hemCm = Math.round(diff);
        reasons.push({
          key: "length",
          tone: "info",
          text: `L${chosen.length} (${cm(chosen.inseam)}) je oko ${cm(hemCm)} duža nego što treba. Svaki krojač je skrati.`,
        });
      } else {
        reasons.push({
          key: "length",
          tone: "ok",
          text: `L${chosen.length}: dužina nogavice ${cm(chosen.inseam)}, taman za ovaj kroj.`,
        });
      }
    } else {
      reasons.push({
        key: "length",
        tone: "info",
        text: "Dužinu ne znamo. Upišite dužinu noge ili broj L koji nosite.",
      });
    }
  }

  if (signal && product.fitFeedback) reasons.push(feedbackReason(product.fitFeedback, signal));
  reasons.push(sourceReason(body.waist.source));

  let alternate: (SizePick & { why: string }) | undefined;
  if (alt && between) {
    const altIsLarger = Number(alt.m.size) > Number(best.m.size);
    alternate = {
      size: alt.m.size,
      length,
      why: altIsLarger
        ? `W${alt.m.size} ako želite više prostora: struk ${cm(alt.m.waist)}, ${easeWords(alt.waistEase)}.`
        : `W${alt.m.size} ako volite uže: struk ${cm(alt.m.waist)}, ${easeWords(alt.waistEase)}; tkanina će malo popustiti.`,
    };
  }

  return {
    status: "ok",
    pick: { size: best.m.size, length },
    alternate,
    between,
    confidence: confidenceOf(body, missing),
    missing,
    reasons,
    waistEase: best.waistEase,
    garment: best.m,
    hemCm,
    lengthKnown,
    body,
  };
}

function adviseBelt(product: FitProduct, body: BodyEstimate): Advice {
  // Middle hole should sit at the waist measured over trousers (~ +3 cm).
  const target = body.waist!.value + 3;
  const sizes = [...product.measurements].sort((a, b) => a.waist - b.waist);
  const pick = sizes.reduce((best, m) =>
    Math.abs(m.waist - target) < Math.abs(best.waist - target) ? m : best,
  );
  const off = pick.waist - target;
  const fits = Math.abs(off) <= 5;
  if (!fits) {
    return {
      status: "out-of-range",
      direction: off < 0 ? "too-small" : "too-large",
      reasons: [{ key: "range", tone: "warn", text: `Za struk od ${cm(body.waist!.value)} treba kaiš od oko ${Math.round(target)} cm, a ovaj model ide od ${sizes[0].size} do ${sizes[sizes.length - 1].size} cm.` }],
    };
  }
  return {
    status: "ok",
    pick: { size: pick.size },
    between: false,
    confidence: confidenceOf(body),
    missing: [],
    reasons: [
      {
        key: "belt",
        tone: "ok",
        text: `Kaiš ${pick.size} cm: srednja rupa je na ${pick.size} cm, a Vama preko farmerki treba oko ${Math.round(target)} cm. Ostaju po dvije rupe na svaku stranu.`,
      },
      sourceReason(body.waist!.source),
    ],
    waistEase: off,
    garment: pick,
    lengthKnown: true,
    body,
  };
}

/* ---------- stock-aware outcome ------------------------------------------ */

export type StockOutcome =
  | { kind: "available"; stock: number }
  | {
      kind: "unavailable";
      /** Same size in other colours that are in stock. */
      otherColors: { colorId: string; name: string }[];
      /** Nearby in-stock combinations in this colour, with what changes. */
      nearby: (SizePick & { note: string })[];
    };

export function stockFor(product: Product, colorId: string, pick: SizePick) {
  return (
    product.variants.find(
      (v) => v.colorId === colorId && v.size === pick.size && (pick.length ? v.length === pick.length : true),
    )?.stock ?? 0
  );
}

export function stockOutcome(
  product: Product,
  colorId: string,
  advice: Extract<Advice, { status: "ok" }>,
): StockOutcome {
  const stock = stockFor(product, colorId, advice.pick);
  if (stock > 0) return { kind: "available", stock };

  const otherColors = product.colors
    .filter((c) => c.id !== colorId && stockFor(product, c.id, advice.pick) > 0)
    .map((c) => ({ colorId: c.id, name: c.name }));

  const nearby: (SizePick & { note: string })[] = [];
  if (advice.alternate && stockFor(product, colorId, advice.alternate) > 0) {
    nearby.push({ size: advice.alternate.size, length: advice.alternate.length, note: advice.alternate.why });
  }
  // Other lengths in the recommended waist.
  if (advice.pick.length) {
    for (const l of product.lengths) {
      if (l.length === advice.pick.length) continue;
      const p = { size: advice.pick.size, length: l.length };
      if (stockFor(product, colorId, p) === 0) continue;
      const cur = product.lengths.find((x) => x.length === advice.pick.length)!;
      const d = l.inseam - cur.inseam;
      nearby.push({
        ...p,
        note: d > 0 ? `Ista veličina, nogavica ${cm(d)} duža. Može se skratiti.` : `Ista veličina, nogavica ${cm(-d)} kraća.`,
      });
    }
  }
  return { kind: "unavailable", otherColors, nearby };
}

/* ---------- explaining a change between models --------------------------- */

export type AdviceMemo = {
  productId: string;
  productName: string;
  size: string;
  length?: string;
  garmentWaist: number;
};

export function explainChange(
  prev: AdviceMemo | null,
  product: Product,
  advice: Advice,
): string | null {
  if (!prev || prev.productId === product.id || advice.status !== "ok") return null;
  if (product.sizeSystem === "BELT") return null;
  const sameLabel = product.measurements.find((m) => m.size === prev.size);
  const here = advice.garment;
  if (here.size === prev.size) {
    return `Isti broj kao kod modela ${prev.productName}: W${prev.size} ima struk ${cm(prev.garmentWaist)} tamo i ${cm(here.waist)} ovdje, oboje odgovara Vašoj mjeri.`;
  }
  if (sameLabel) {
    const d = sameLabel.waist - prev.garmentWaist;
    const dir = d > 0 ? "širi" : "uži";
    return `Kod modela ${prev.productName} preporuka je bila W${prev.size}. Ovdje je W${prev.size} ${cm(Math.abs(d))} ${dir} u struku (${cm(sameLabel.waist)}), pa preporučujemo W${here.size}.`;
  }
  return `Kod modela ${prev.productName} preporuka je bila W${prev.size}. Ovaj model ima drugačije veličine, pa preporučujemo W${here.size}.`;
}

/** Brands a shopper can name for "Kod kojeg brenda?": those that sell W/L sizes. */
export function sizeBrands(brands: Brand[], products: Pick<Product, "brandId" | "sizeSystem">[]): Brand[] {
  const ids = new Set(products.filter((p) => p.sizeSystem === "WL").map((p) => p.brandId));
  return brands.filter((b) => ids.has(b.id));
}
