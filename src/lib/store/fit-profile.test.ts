import { describe, expect, it, vi } from "vitest";

// The store picks its storage when the module loads, so the browser storage must exist first.
vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) },
  });
});

import { migrateFit, useFit } from "./fit-profile";

describe("migrateFit", () => {
  it("keeps only the inputs of the method a v1 shopper had chosen, without the thigh", () => {
    const v1 = {
      profile: { preference: "relaxed", body: { waist: 88, thigh: 60, height: 180 }, label: { brandId: "lenz", waist: 32 } },
      method: "broj",
      lastAdvice: null,
    };
    const next = migrateFit(v1, 1) as Record<string, unknown>;
    expect(next).not.toHaveProperty("method");
    expect(next.rev).toBe(0);
    expect(next.profile).toEqual({ preference: "relaxed", label: { brandId: "lenz", waist: 32 }, last: "broj" });
  });

  it("keeps tape measures for a v1 shopper on the measure method", () => {
    const v1 = { profile: { preference: "true", body: { waist: 88, hip: 100, thigh: 60, height: 180 }, label: { brandId: "lenz", waist: 32 } }, method: "mjere" };
    expect((migrateFit(v1, 1) as { profile: unknown }).profile).toEqual({ preference: "true", body: { waist: 88, hip: 100 }, last: "mjera" });
  });

  it("survives a broken stored value", () => {
    expect(migrateFit(null, 1)).toMatchObject({ profile: { preference: "true" }, lastAdvice: null, rev: 0 });
  });

  it("leaves current data alone", () => {
    const v2 = { profile: { preference: "true" }, lastAdvice: null, rev: 3 };
    expect(migrateFit(v2, 2)).toBe(v2);
  });
});

describe("useFit", () => {
  it("remembers which source the shopper entered last", () => {
    const fit = () => useFit.getState();
    fit().reset();
    fit().setBody({ waist: 84 });
    expect(fit().profile.last).toBe("mjera");
    fit().setLabel({ waist: 32 });
    expect(fit().profile.last).toBe("broj");
    fit().setOwnJeans({ waistFlat: 44 });
    expect(fit().profile.last).toBe("farmerke");
  });

  it("height, weight, brand or feel alone do not change the source", () => {
    const fit = () => useFit.getState();
    fit().reset();
    fit().setLabel({ waist: 32 });
    fit().setBody({ height: 180, weight: 80 });
    fit().setOwnJeans({ stretch: "rigid" });
    expect(fit().profile.last).toBe("broj");
  });
});
