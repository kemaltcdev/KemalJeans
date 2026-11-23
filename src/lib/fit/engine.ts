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

/* ---------- inputs -------------------------------------------------------- */

export type FitPreference = "snug" | "true" | "relaxed";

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
  /** "I usually wear W32 L32 (in brand X)". brandId null = other brand. */
  label?: { brandId: string | null; waist: number; length?: number };
  preference: FitPreference;
};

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
const HIP_MIN: Record<StretchClass, number> = { rigid: 3, comfort: 1, stretch: -1, super: -4 };
const THIGH_MIN: Record<StretchClass, number> = { rigid: 3, comfort: 1.5, stretch: 0, super: -3 };
const PREF_SHIFT: Record<FitPreference, number> = { snug: -1, true: 0, relaxed: 1.5 };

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

export const STRETCH_LABEL: Record<StretchClass, string> = {
  rigid: "bez elastana",
  comfort: "blagi stretch",
  stretch: "stretch",
  super: "power stretch",
};

/* ---------- formatting --------------------------------------------------- */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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

  // Waist: body tape > own jeans > label size > height/weight.
  if (b.waist) est.waist = { value: b.waist, level: 3, source: "mjera" };
  else if (profile.ownJeans?.waistFlat) {
    const garment = profile.ownJeans.waistFlat * 2;
    est.waist = { value: garment - WAIST_EASE[profile.ownJeans.stretch].ideal, level: 3, source: "farmerke" };
  } else if (profile.label?.waist) {
    const brand = brands.find((x) => x.id === profile.label!.brandId);
    const garment = profile.label.waist * 2.54 + (brand ? brand.labelOffsetCm : 4);
    est.waist = { value: garment - WAIST_EASE.comfort.ideal, level: brand ? 2 : 1, source: "broj" };
  } else if (b.height && b.weight) {
    const bmi = b.weight / (b.height / 100) ** 2;
    est.waist = { value: 2.1 * bmi + 33 + (b.height - 178) * 0.15, level: 1, source: "visina-tezina" };
  }

  if (b.hip) est.hip = { value: b.hip, level: 3, source: "mjera" };
  else if (est.waist) est.hip = { value: est.waist.value + 13, level: 1, source: "procjena" };

  if (b.thigh) est.thigh = { value: b.thigh, level: 3, source: "mjera" };
  else if (est.hip) est.thigh = { value: est.hip.value * 0.57, level: 1, source: "procjena" };

  if (b.inseam) est.inseam = { value: b.inseam, level: 3, source: "mjera" };
  else if (profile.ownJeans?.inseam)
    est.inseam = { value: profile.ownJeans.inseam - LENGTH_ALLOWANCE.regular, level: 3, source: "farmerke" };
  else if (profile.label?.length)
    est.inseam = { value: profile.label.length * 2.54 - LENGTH_ALLOWANCE.regular, level: 2, source: "broj" };
  else if (b.height) est.inseam = { value: b.height * 0.45, level: 1, source: "visina-tezina" };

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
export type Confidence = "visoka" | "srednja" | "niska";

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
  if (!profile.body?.hip) out.push("hip");
  return out;
}

/** Ease in plain words: a small or negative number reads as "too tight", but is how stretch denim is cut. */
export function easeWords(ease: number): string {
  if (ease < 0) return "pri tijelu, stretch popušta";
  if (ease < 1.5) return "pri tijelu";
  if (ease < 4) return "udobno";
  return "prostrano";
}

const SOURCE_TEXT: Record<Source, string> = {
  mjera: "Vaše mjere",
  farmerke: "mjere Vaših farmerki",
  broj: "broj koji obično nosite",
  "visina-tezina": "visinu i težinu",
  procjena: "procjenu",
};

/** What size advice needs from a product: the measured part only (no photos, colours or stock). */
export type FitProduct = Pick<Product, "id" | "brandId" | "sizeSystem" | "cut" | "fabric" | "measurements" | "lengths">;

export const toFitProduct = (p: Product): FitProduct => ({
  id: p.id,
  brandId: p.brandId,
  sizeSystem: p.sizeSystem,
  cut: p.cut,
  fabric: p.fabric,
  measurements: p.measurements,
  lengths: p.lengths,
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
          text: "Ovaj model još nismo izmjerili, pa ne možemo dati pouzdan savjet. Birajte po broju koji nosite u sličnim krojevima ili nas kontaktirajte.",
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
            text: `Struk bi odgovarao, ali ovaj kroj je preuzak u sjedalu: najveći obim bokova je ${cm(largest?.m.hip ?? 0)}, a Vaš ${cm(body.hip.value)}. Pogledajte regular, straight ili relaxed kroj.`,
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
          text: `Ni najveća veličina ovog modela (${largest?.m.size}, struk ${cm(largest?.m.waist ?? 0)}) nema dovoljno mjesta za Vaš struk od ${cm(body.waist.value)}.`,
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

  if (alt) {
    // Decide the tie the way a tailor would: by fabric and preference.
    const smaller = Number(alt.m.size) < Number(best.m.size) ? alt : best;
    const larger = smaller === alt ? best : alt;
    let choose = smaller;
    let why = `Između ${smaller.m.size} i ${larger.m.size}. Biramo ${smaller.m.size} jer tkanina popusti, a veći broj bi stajao labavo.`;
    if (profile.preference === "relaxed") {
      choose = larger;
      why = `Između ${smaller.m.size} i ${larger.m.size}. Preferirate opušteniji kroj, pa biramo ${larger.m.size}.`;
    } else if (profile.preference === "true" && product.fabric.relaxCm < 1) {
      choose = larger;
      why = `Između ${smaller.m.size} i ${larger.m.size}. Tkanina gotovo ne popušta, pa biramo ${larger.m.size}.`;
    }
    if (larger.flags.includes("loose-waist") && !smaller.flags.includes("tight-hip")) {
      choose = smaller;
      why = `Između ${smaller.m.size} i ${larger.m.size}. ${larger.m.size} bi bio prevelik u struku, pa biramo ${smaller.m.size}.`;
    }
    if (smaller.flags.includes("tight-hip") && !larger.flags.includes("tight-hip")) {
      choose = larger;
      why = `Između ${smaller.m.size} i ${larger.m.size}. U ${smaller.m.size} bi sjedalo bilo tijesno, pa biramo ${larger.m.size}; struk se prilagođava kaišem.`;
    }
    best = choose;
    alt = choose === smaller ? larger : smaller;
    reasons.push({ key: "choice", tone: "info", text: why });
  }

  // Waist reason.
  const ideal = WAIST_EASE[stretch].ideal + PREF_SHIFT[profile.preference];
  reasons.push({
    key: "waist",
    tone: best.flags.includes("loose-waist") ? "warn" : "ok",
    text: `Struk u veličini ${best.m.size} je ${cm(best.m.waist)}, a Vaš ${cm(body.waist.value)}: ${easeWords(best.waistEase)} (${cm(best.waistEase, true)}). Za ${STRETCH_LABEL[stretch]} ciljamo ${easeWords(ideal)}.`,
  });

  if (best.flags.includes("tight-hip") && body.hip) {
    reasons.push({
      key: "hip",
      tone: "warn",
      text:
        body.hip.level === 3
          ? `Sjedalo je usko: ${cm(best.m.hip!)} na Vaših ${cm(body.hip.value)} obima bokova.`
          : `Sjedalo bi moglo biti usko. Bokove smo procijenili iz struka. Unesite obim bokova za pouzdan odgovor.`,
    });
  } else if (body.hip && best.m.hip) {
    const hipEase = best.m.hip - body.hip.value;
    reasons.push({
      key: "hip",
      tone: body.hip.level === 3 ? "ok" : "info",
      text:
        body.hip.level !== 3
          ? `Bokove nismo mjerili, procjena kaže da ima dovoljno mjesta.`
          : hipEase >= 0
            ? `Bokovi i sjedalo: ${cm(hipEase, true)} prostora.`
            : `Sjedalo je ${cm(-hipEase)} uže od Vašeg obima bokova. ${cap(STRETCH_LABEL[stretch])} se rasteže, pa stoji pripijeno, ali udobno.`,
    });
  }
  if (best.flags.includes("tight-thigh") && body.thigh) {
    reasons.push({
      key: "thigh",
      tone: "warn",
      text:
        body.thigh.level === 3
          ? `Bedra: nogavica je ${cm(best.m.thigh!)}, Vaše bedro ${cm(body.thigh.value)}. Biće pripijeno.`
          : `Kroj je uzak kroz bedra. Ako imate jača bedra, razmotrite veću veličinu ili širi kroj.`,
    });
  }

  if (product.fabric.relaxCm >= 1) {
    reasons.push({
      key: "fabric",
      tone: "info",
      text: `Tkanina popusti oko ${cm(product.fabric.relaxCm)} u struku nakon prvih nošenja.`,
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
          text: `Najduža nogavica (L${chosen.length}, ${cm(chosen.inseam)}) biće Vam ${cm(-diff)} kraća nego što ovaj kroj traži.`,
        });
      } else if (diff > 2.5) {
        hemCm = Math.round(diff);
        reasons.push({
          key: "length",
          tone: "info",
          text: `L${chosen.length} ima unutrašnju dužinu ${cm(chosen.inseam)}, oko ${cm(hemCm)} duže od idealnog za ovaj kroj. Nogavicu može skratiti svaki krojač.`,
        });
      } else {
        reasons.push({
          key: "length",
          tone: "ok",
          text: `L${chosen.length}: unutrašnja dužina ${cm(chosen.inseam)}, tačno za ${product.cut} kroj.`,
        });
      }
    } else {
      reasons.push({
        key: "length",
        tone: "info",
        text: "Dužinu ne znamo. Unesite unutrašnju dužinu noge ili broj L koji nosite.",
      });
    }
  }

  reasons.push({
    key: "source",
    tone: "info",
    text: `Računali smo iz: ${SOURCE_TEXT[body.waist.source]}.`,
  });

  let alternate: (SizePick & { why: string }) | undefined;
  if (alt && between) {
    const altIsLarger = Number(alt.m.size) > Number(best.m.size);
    alternate = {
      size: alt.m.size,
      length,
      why: altIsLarger
        ? `${alt.m.size} ako želite više prostora: struk ${cm(alt.m.waist)} (${easeWords(alt.waistEase)}), uz kaiš.`
        : `${alt.m.size} ako želite uži kroj: struk ${cm(alt.m.waist)} (${easeWords(alt.waistEase)}), ${product.fabric.stretch === "rigid" ? "rigid denim će popustiti" : "stretch će popustiti"}.`,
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
      reasons: [{ key: "range", tone: "warn", text: `Za struk od ${cm(body.waist!.value)} treba kaiš oko ${Math.round(target)} cm, a ovaj ide od ${sizes[0].size} do ${sizes[sizes.length - 1].size} cm.` }],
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
        text: `Kaiš ${pick.size} cm: srednja rupa na ${pick.size} cm, a preko farmerki Vam treba oko ${Math.round(target)} cm. Ostaju po dvije rupe lijevo i desno.`,
      },
      { key: "source", tone: "info", text: `Računali smo iz: ${SOURCE_TEXT[body.waist!.source]}.` },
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
    return `Isti broj kao kod modela ${prev.productName}: veličina ${prev.size} ima struk ${cm(prev.garmentWaist)} tamo i ${cm(here.waist)} ovdje, oba u okviru Vaše mjere.`;
  }
  if (sameLabel) {
    const d = sameLabel.waist - prev.garmentWaist;
    const dir = d > 0 ? "širi" : "uži";
    return `Kod modela ${prev.productName} preporuka je bila ${prev.size}. Ovdje je ${prev.size} ${cm(Math.abs(d))} ${dir} u struku (${cm(sameLabel.waist)}), pa je preporuka ${here.size}.`;
  }
  return `Kod modela ${prev.productName} preporuka je bila ${prev.size}. Ovaj model ima drugačiju skalu veličina, pa je preporuka ${here.size}.`;
}
