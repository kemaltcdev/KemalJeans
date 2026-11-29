import { describe, expect, it } from "vitest";
import { demoCatalog } from "@/lib/catalog/demo-data";
import { Catalog } from "@/lib/catalog/schema";
import { groupBySize } from "./by-size";

const { products, brands } = Catalog.parse(demoCatalog);
const jeans = products.filter((p) => p.category === "farmerke");

describe("groupBySize", () => {
  it("never lists a bare brand name under two different sizes", () => {
    for (let w = 76; w <= 100; w += 1) {
      const groups = groupBySize(jeans, brands, w);
      const seen = new Map<string, string>();
      for (const g of groups)
        for (const name of g.names) {
          expect(seen.get(name) ?? g.size).toBe(g.size);
          seen.set(name, g.size);
        }
    }
  });

  it("names the model when one brand's models land in different sizes", () => {
    const split = [76, 78, 80, 82, 84, 86, 88, 90, 92].map((w) => groupBySize(jeans, brands, w)).find((gs) => gs.some((g) => g.names.some((n) => n.startsWith("Moro Denim "))));
    expect(split).toBeDefined();
  });

  it("sorts sizes from small to large", () => {
    const sizes = groupBySize(jeans, brands, 88).map((g) => Number(g.size));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });
});
