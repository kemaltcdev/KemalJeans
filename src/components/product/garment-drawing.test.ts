import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SizeMeasurements } from "@/lib/catalog/schema";
import { GarmentDrawing, MeasureGuide } from "./garment-drawing";

const full: SizeMeasurements = { size: "32", waist: 84, hip: 100, thigh: 60, knee: 40, legOpening: 31, frontRise: 26, backRise: 36 };

const drawing = (m: SizeMeasurements) =>
  renderToStaticMarkup(createElement(GarmentDrawing, { m, inseam: 81.3, title: "t", callouts: true, animate: false }));
/** What a reader sees: the drawing's text with the markup taken out. */
const words = (svg: string) => svg.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("GarmentDrawing callouts", () => {
  it("names the two vertical measurements, not only their numbers", () => {
    const svg = drawing(full);
    expect(words(svg)).toContain("VISINA SPRIJEDA");
    expect(words(svg)).toContain("DUŽINA NOGAVICE");
    expect(svg).toContain(">26<");
    expect(svg).toContain(">81,3<");
  });

  it("does not print a front rise the model does not have", () => {
    const { frontRise: _, ...noRise } = full;
    const svg = drawing(noRise);
    expect(words(svg)).not.toContain("VISINA SPRIJEDA");
    expect(svg).not.toMatch(/>27</);
    // the leg length is always measured, so it stays
    expect(words(svg)).toContain("DUŽINA NOGAVICE");
  });
});

describe("MeasureGuide", () => {
  const guide = (props: Partial<Parameters<typeof MeasureGuide>[0]> = {}) =>
    renderToStaticMarkup(createElement(MeasureGuide, { m: full, inseam: 81.3, ...props }));

  it("can draw the lines without numbers, for places where 1-2-3 means something else", () => {
    const svg = guide({ numbers: false });
    expect(svg.match(/class="draw-x"/g)).toHaveLength(2);
    expect(svg).toContain('class="draw-from-start"');
    expect(svg).not.toContain("<text");
  });

  it("draws numbers at the size asked for, so they stay readable in a small drawing", () => {
    expect(guide()).toContain('font-size="3"');
    expect(guide({ numberSize: 7 })).toContain('font-size="7"');
  });
});
