import { describe, expect, it } from "vitest";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { Catalog } from "@/lib/catalog/schema";
import { adviseSize, easeWords, estimateBody, explainChange, stockOutcome, type FitProfile } from "./engine";

const catalog = Catalog.parse(demoCatalog);
const { brands } = catalog;
const p = (id: string) => {
  const x = catalog.products.find((q) => q.id === id);
  if (!x) throw new Error(id);
  return x;
};

const body = (waist: number, extra: Partial<NonNullable<FitProfile["body"]>> = {}): FitProfile => ({
  preference: "true",
  body: { waist, ...extra },
});

describe("catalog", () => {
  it("validates against the schema and has measured sizes for every variant size", () => {
    for (const product of catalog.products) {
      if (product.measurements.length === 0) continue;
      const measured = new Set(product.measurements.map((m) => m.size));
      for (const v of product.variants) expect(measured.has(v.size)).toBe(true);
    }
  });
});

describe("estimateBody", () => {
  it("prefers tape measurements over everything else", () => {
    const e = estimateBody({ preference: "true", body: { waist: 84, height: 180, weight: 90 }, label: { brandId: "lenz", waist: 34 } }, brands);
    expect(e.waist).toMatchObject({ value: 84, level: 3, source: "mjera" });
  });
  it("converts a known brand label to centimetres with medium confidence", () => {
    const e = estimateBody({ preference: "true", label: { brandId: "ostra", waist: 32 } }, brands);
    // 32" = 81.28 cm + 5.7 brand offset - 1 cm comfort ease
    expect(e.waist?.value).toBeCloseTo(85.98, 1);
    expect(e.waist?.level).toBe(2);
  });
  it("treats an unknown brand label as low confidence", () => {
    const e = estimateBody({ preference: "true", label: { brandId: null, waist: 32 } }, brands);
    expect(e.waist?.level).toBe(1);
  });
  it("estimates from height and weight with low confidence", () => {
    const e = estimateBody({ preference: "true", body: { height: 180, weight: 80 } }, brands);
    expect(e.waist?.level).toBe(1);
    expect(e.waist!.value).toBeGreaterThan(75);
    expect(e.waist!.value).toBeLessThan(95);
  });
});

describe("adviseSize", () => {
  it("returns no-profile without any input", () => {
    expect(adviseSize(p("halden-aksel-slim"), { preference: "true" }, brands).status).toBe("no-profile");
  });

  it("the same body gets different label sizes in brands that cut differently", () => {
    const profile = body(84, { hip: 100, inseam: 81 });
    const halden = adviseSize(p("halden-aksel-slim"), profile, brands);
    const ostra = adviseSize(p("ostra-model-47-straight"), profile, brands);
    expect(halden.status).toBe("ok");
    expect(ostra.status).toBe("ok");
    if (halden.status !== "ok" || ostra.status !== "ok") return;
    expect(Number(halden.pick.size)).toBeGreaterThan(Number(ostra.pick.size));
  });

  it("explains a change between models in centimetres", () => {
    const profile = body(84, { hip: 100, inseam: 81 });
    const halden = adviseSize(p("halden-aksel-slim"), profile, brands);
    const ostraProduct = p("ostra-model-47-straight");
    const ostra = adviseSize(ostraProduct, profile, brands);
    if (halden.status !== "ok" || ostra.status !== "ok") throw new Error("expected ok");
    const text = explainChange(
      { productId: "halden-aksel-slim", productName: "Aksel", size: halden.pick.size, garmentWaist: halden.garment.waist },
      ostraProduct,
      ostra,
    );
    expect(text).toContain("Aksel");
    expect(text).toMatch(/cm/);
  });

  it("flags a between-sizes case with an alternate", () => {
    // Find a waist that lands between two sizes on Lino (stretch, ideal ease 0).
    let found = false;
    for (let w = 78; w <= 96; w += 0.5) {
      const a = adviseSize(p("moro-lino-tapered"), body(w), brands);
      if (a.status === "ok" && a.between) {
        expect(a.alternate).toBeDefined();
        expect(a.alternate!.size).not.toBe(a.pick.size);
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it("fit preference moves the pick in the expected direction", () => {
    const snug = adviseSize(p("lenz-classic-regular"), { ...body(90), preference: "snug" }, brands);
    const relaxed = adviseSize(p("lenz-classic-regular"), { ...body(90), preference: "relaxed" }, brands);
    if (snug.status !== "ok" || relaxed.status !== "ok") throw new Error("expected ok");
    expect(Number(relaxed.pick.size)).toBeGreaterThanOrEqual(Number(snug.pick.size));
  });

  it("warns about a tight seat when measured hips are close to the cut's limit", () => {
    const a = adviseSize(p("halden-tor-skinny"), body(80, { hip: 98 }), brands);
    expect(a.status).toBe("ok");
    if (a.status !== "ok") return;
    // 32 has the right waist but a tight seat; the engine sizes up and says why.
    expect(a.pick.size).toBe("33");
    expect(a.reasons.find((r) => r.key === "choice")?.text).toContain("sjedalo");
  });

  it("blames the seat, not the waist, when only the hips rule a cut out", () => {
    const a = adviseSize(p("halden-tor-skinny"), body(80, { hip: 112 }), brands);
    expect(a.status).toBe("out-of-range");
    if (a.status !== "out-of-range") return;
    expect(a.reasons[0].key).toBe("hip");
  });

  it("chooses length from inseam and cut, suggesting a hem when long", () => {
    const a = adviseSize(p("ostra-model-47-straight"), body(84, { inseam: 76 }), brands);
    if (a.status !== "ok") throw new Error("expected ok");
    expect(a.pick.length).toBe("32");
    expect(a.hemCm).toBeGreaterThan(0);
  });

  it("refuses to advise on a model without measurements", () => {
    expect(adviseSize(p("kestrel-wide-90"), body(84), brands).status).toBe("no-product-data");
  });

  it("reports out of range for a waist bigger than the largest size", () => {
    const a = adviseSize(p("halden-tor-skinny"), body(125), brands);
    expect(a.status).toBe("out-of-range");
  });

  it("confidence follows the input quality", () => {
    const hi = adviseSize(p("lenz-classic-regular"), body(88, { hip: 102, inseam: 81 }), brands);
    const lo = adviseSize(p("lenz-classic-regular"), { preference: "true", body: { height: 182, weight: 84 } }, brands);
    if (hi.status !== "ok" || lo.status !== "ok") throw new Error("expected ok");
    expect(hi.confidence).toBe("visoka");
    expect(lo.confidence).toBe("niska");
  });

  it("caps confidence at medium when only the waist is known", () => {
    const waistOnly = adviseSize(p("lenz-classic-regular"), body(88), brands);
    const full = adviseSize(p("lenz-classic-regular"), body(88, { hip: 102, inseam: 81 }), brands);
    if (waistOnly.status !== "ok" || full.status !== "ok") throw new Error("expected ok");
    expect(waistOnly.confidence).toBe("srednja");
    expect(waistOnly.missing).toEqual(["inseam", "hip"]);
    expect(full.confidence).toBe("visoka");
    expect(full.missing).toEqual([]);
  });

  it("describes ease in words instead of a negative number", () => {
    expect(easeWords(-1.5)).toBe("pri tijelu, stretch popušta");
    expect(easeWords(0.5)).toBe("pri tijelu");
    expect(easeWords(2.5)).toBe("udobno");
    expect(easeWords(5)).toBe("prostrano");
  });

  it("recommends a belt from the waist", () => {
    const a = adviseSize(p("remenar-35-konjak"), body(86), brands);
    if (a.status !== "ok") throw new Error("expected ok");
    expect(a.pick.size).toBe("90");
  });
});

describe("stockOutcome", () => {
  it("offers another colour or nearby size when the best pick is sold out", () => {
    const product = p("moro-lino-tapered");
    // Find a body whose pick is 32/32 on Lino (sold out in srednje-plava).
    for (let w = 80; w <= 90; w += 0.5) {
      const a = adviseSize(product, body(w, { inseam: 82 }), brands);
      if (a.status === "ok" && a.pick.size === "32" && a.pick.length === "32") {
        const out = stockOutcome(product, "srednje-plava", a);
        expect(out.kind).toBe("unavailable");
        if (out.kind === "unavailable") {
          expect(out.otherColors.map((c) => c.colorId)).toContain("tamno-plava");
        }
        return;
      }
    }
    throw new Error("no body produced 32/32 on Lino");
  });
});
