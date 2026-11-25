import { describe, expect, it } from "vitest";
import { postalWarning } from "./postal";
import { CheckoutSchema } from "./schema";

const ok = { name: "Amir Hodžić", phone: "061 234 567", email: "", address: "Ferhadija 12", city: "Sarajevo", postal: "71000", note: "" };

describe("checkout field limits", () => {
  it("refuses absurdly long street, city and e-mail", () => {
    expect(CheckoutSchema.safeParse(ok).success).toBe(true);
    expect(CheckoutSchema.safeParse({ ...ok, address: "Ulica 1 " + "x".repeat(200) }).success).toBe(false);
    expect(CheckoutSchema.safeParse({ ...ok, city: "S".repeat(80) }).success).toBe(false);
    expect(CheckoutSchema.safeParse({ ...ok, email: "a".repeat(150) + "@x.ba" }).success).toBe(false);
  });
});

describe("postalWarning", () => {
  it("says nothing when city and postal code belong together", () => {
    expect(postalWarning("Sarajevo", "71000")).toBeNull();
    expect(postalWarning("sarajevo ", "71210")).toBeNull();
    expect(postalWarning("Banja Luka", "78000")).toBeNull();
    expect(postalWarning("Banjaluka", "78000")).toBeNull();
    expect(postalWarning("Bihac", "77000")).toBeNull();
    expect(postalWarning("Široki Brijeg", "88220")).toBeNull();
  });

  it("warns when a known city gets another region's postal code", () => {
    expect(postalWarning("Sarajevo", "88000")).toBe("Poštanski broj 88000 nije iz područja grada Sarajevo. Provjerite grad i poštanski broj.");
    expect(postalWarning("Mostar", "71000")).not.toBeNull();
    expect(postalWarning("Tuzla", "78000")).not.toBeNull();
  });

  it("never guesses about places it does not know, or an incomplete code", () => {
    expect(postalWarning("Mala Mjesna Zajednica", "88000")).toBeNull();
    expect(postalWarning("Sarajevo", "7100")).toBeNull();
    expect(postalWarning("", "71000")).toBeNull();
  });
});
