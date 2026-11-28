import { describe, expect, it } from "vitest";
import { outsidePhoto } from "./lightbox-hit";

// A 1000×800 screen showing a portrait photo (4:5) with object-contain: 640×800, centred.
const box = { left: 0, top: 0, width: 1000, height: 800 };
const portrait = { width: 1200, height: 1500 };

describe("outsidePhoto", () => {
  it("a tap on the photo itself is inside", () => {
    expect(outsidePhoto(box, portrait, 500, 400)).toBe(false);
    expect(outsidePhoto(box, portrait, 181, 10)).toBe(false);
  });
  it("a tap on the empty bands beside a contained photo is outside", () => {
    expect(outsidePhoto(box, portrait, 100, 400)).toBe(true);
    expect(outsidePhoto(box, portrait, 900, 400)).toBe(true);
  });
  it("works for a landscape photo with bands above and below", () => {
    const tall = { left: 0, top: 0, width: 400, height: 800 };
    expect(outsidePhoto(tall, { width: 1600, height: 1200 }, 200, 50)).toBe(true);
    expect(outsidePhoto(tall, { width: 1600, height: 1200 }, 200, 400)).toBe(false);
  });
  it("an image whose size is not known yet never closes", () => {
    expect(outsidePhoto(box, { width: 0, height: 0 }, 10, 10)).toBe(false);
  });
});
