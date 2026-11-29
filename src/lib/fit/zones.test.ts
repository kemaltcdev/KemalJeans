import { describe, expect, it } from "vitest";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { Catalog } from "@/lib/catalog/schema";
import { adviseSize, HIP_MIN, WAIST_EASE, type FitProfile, type OkAdvice } from "./engine";
import { fitZones } from "./zones";

const catalog = Catalog.parse(demoCatalog);
const { brands } = catalog;
const p = (id: string) => catalog.products.find((q) => q.id === id)!;
const ok = (id: string, profile: FitProfile): OkAdvice => {
  const a = adviseSize(p(id), profile, brands);
  if (a.status !== "ok") throw new Error(`expected ok, got ${a.status}`);
  return a;
};

describe("fitZones", () => {
  it("puts a waist at its ideal ease in the middle", () => {
    const product = p("lenz-classic-regular");
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88 } });
    const ideal = WAIST_EASE[product.fabric.stretch].ideal;
    const zones = fitZones(product, { ...a, waistEase: ideal }, "true");
    const waist = zones.find((z) => z.key === "waist")!;
    expect(waist.pos).toBeCloseTo(0, 5);
    expect(waist.word).toBe("taman");
    expect(waist.label).toBe("Struk");
  });

  it("calls the loosest acceptable waist roomy, and only a waist past it wide", () => {
    const product = p("lenz-classic-regular");
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88 } });
    const max = WAIST_EASE[product.fabric.stretch].max;
    const at = fitZones(product, { ...a, waistEase: max }, "true").find((z) => z.key === "waist")!;
    const past = fitZones(product, { ...a, waistEase: max + 2 }, "true").find((z) => z.key === "waist")!;
    expect(at.word).toBe("komotno");
    expect(past.word).toBe("široko");
    expect(past.pos).toBeGreaterThan(at.pos);
  });

  it("calls the tightest acceptable waist snug, never tight", () => {
    const product = p("lenz-classic-regular");
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88 } });
    const at = fitZones(product, { ...a, waistEase: WAIST_EASE[product.fabric.stretch].min }, "true").find((z) => z.key === "waist")!;
    expect(at.word).toBe("uz tijelo");
  });

  it("calls a seat tight only below the cut's limit, as the engine does", () => {
    const product = p("lenz-classic-regular");
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88, hip: 100 } });
    const seat = (ease: number) =>
      fitZones(product, { ...a, body: { ...a.body, hip: { value: a.garment.hip! - ease, level: 3, source: "mjera" } } }, "true").find((z) => z.key === "hip")!;
    const limit = HIP_MIN[product.fabric.stretch];
    expect(seat(limit).word).toBe("uz tijelo");
    expect(seat(limit - 1).word).toBe("usko");
    expect(seat(limit - 1).estimated).toBe(false);
    expect(seat(limit - 1).label).toBe("Bokovi");
  });

  it("marks an estimated seat as an estimate", () => {
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88 } });
    const hip = fitZones(p("lenz-classic-regular"), a, "true").find((z) => z.key === "hip");
    expect(hip?.estimated).toBe(true);
  });

  it("has no length zone while the leg length is unknown", () => {
    const a = ok("lenz-classic-regular", { preference: "true", body: { waist: 88 } });
    expect(fitZones(p("lenz-classic-regular"), a, "true").some((z) => z.key === "length")).toBe(false);
  });

  it("describes a long leg as long, with its own ends", () => {
    const a = ok("ostra-model-47-straight", { preference: "true", body: { waist: 84, inseam: 76 } });
    const len = fitZones(p("ostra-model-47-straight"), a, "true").find((z) => z.key === "length")!;
    expect(len.word).toBe("dugo");
    expect(len.ends).toEqual(["Kratko", "Dugo"]);
  });

  it("has no zones for a belt", () => {
    const a = ok("remenar-35-konjak", { preference: "true", body: { waist: 86 } });
    expect(fitZones(p("remenar-35-konjak"), a, "true")).toEqual([]);
  });
});
