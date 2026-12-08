import { describe, expect, it } from "vitest";
import { displacementMap, refractionStrength } from "./refraction";

function at(map: Uint8ClampedArray, w: number, x: number, y: number) {
  const o = (y * w + x) * 4;
  return { r: map[o]!, g: map[o + 1]! };
}

describe("displacementMap", () => {
  const w = 120;
  const h = 40;
  const map = displacementMap(w, h, 12);

  it("leaves the middle unbent", () => {
    expect(at(map, w, 60, 20)).toEqual({ r: 128, g: 128 });
  });

  it("pulls the edges inward", () => {
    expect(at(map, w, 0, 20).r).toBeGreaterThan(200);
    expect(at(map, w, w - 1, 20).r).toBeLessThan(56);
    expect(at(map, w, 60, 0).g).toBeGreaterThan(200);
    expect(at(map, w, 60, h - 1).g).toBeLessThan(56);
  });

  it("is one opaque pixel per CSS pixel", () => {
    expect(map.length).toBe(w * h * 4);
    expect(map[3]).toBe(255);
  });
});

describe("refractionStrength", () => {
  it("grows with the button and stays in bounds", () => {
    expect(refractionStrength(10)).toBe(12);
    expect(refractionStrength(40)).toBeCloseTo(16.8);
    expect(refractionStrength(200)).toBe(26);
  });
});
