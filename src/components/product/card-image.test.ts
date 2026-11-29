import { describe, expect, it } from "vitest";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { cardImage } from "./product-visual";

const p = (id: string) => demoCatalog.products.find((x) => x.id === id)!;

describe("cardImage", () => {
  it("uses the packshot when there is one", () => {
    expect(cardImage(p("remenar-pleteni"))?.kind).toBe("packshot");
  });

  it("a belt with only a detail photo shows that photo, not 'Fotografija u pripremi'", () => {
    const img = cardImage(p("remenar-40-crni"));
    expect(img?.src).toContain("belt-black-detail");
  });

  it("a measured pair without a packshot keeps its technical drawing", () => {
    const lenz = p("lenz-classic-regular");
    expect(lenz.images.some((i) => i.kind === "packshot")).toBe(false);
    expect(cardImage(lenz)).toBeUndefined();
  });

  it("a model with no photo and no measurements stays a placeholder", () => {
    expect(cardImage(p("kestrel-wide-90"))).toBeUndefined();
  });

  it("never shows a photo of another colour", () => {
    const belt = p("remenar-40-crni");
    const other = { ...belt, images: belt.images.map((i) => ({ ...i, colorId: "smeda" })) };
    expect(cardImage(other, "crna")).toBeUndefined();
  });
});
