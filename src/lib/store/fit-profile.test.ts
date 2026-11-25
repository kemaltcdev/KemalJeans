import { describe, expect, it } from "vitest";
import { migrateFit } from "./fit-profile";

describe("migrateFit", () => {
  it("keeps what a v1 shopper entered, drops the method and the thigh field", () => {
    const v1 = {
      profile: { preference: "relaxed", body: { waist: 88, thigh: 60, height: 180 }, label: { brandId: "lenz", waist: 32 } },
      method: "broj",
      lastAdvice: null,
    };
    const next = migrateFit(v1, 1) as Record<string, unknown>;
    expect(next).not.toHaveProperty("method");
    expect(next.rev).toBe(0);
    expect(next.profile).toEqual({ preference: "relaxed", body: { waist: 88, height: 180 }, label: { brandId: "lenz", waist: 32 } });
  });

  it("survives a broken stored value", () => {
    expect(migrateFit(null, 1)).toMatchObject({ profile: { preference: "true" }, lastAdvice: null, rev: 0 });
  });

  it("leaves current data alone", () => {
    const v2 = { profile: { preference: "true" }, lastAdvice: null, rev: 3 };
    expect(migrateFit(v2, 2)).toBe(v2);
  });
});
