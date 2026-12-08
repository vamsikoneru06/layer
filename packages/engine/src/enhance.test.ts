import { describe, expect, it } from "vitest";
import { autoEnhanceFromImageData, ENHANCER_PRESETS } from "./enhance";

describe("enhancers & auto-enhance", () => {
  it("exposes 8 curated enhancer presets with valid filter ranges", () => {
    expect(ENHANCER_PRESETS).toHaveLength(8);
    for (const p of ENHANCER_PRESETS) {
      expect(p.filters.brightness).toBeGreaterThanOrEqual(-1);
      expect(p.filters.brightness).toBeLessThanOrEqual(1);
      expect(p.filters.contrast).toBeGreaterThanOrEqual(-1);
      expect(p.filters.contrast).toBeLessThanOrEqual(1);
    }
  });

  it("lifts dark low-contrast pixel buffers toward balanced brightness and contrast", () => {
    const w = 16;
    const h = 16;
    const dark = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      dark[i * 4] = 40 + (i % 20);
      dark[i * 4 + 1] = 35 + (i % 20);
      dark[i * 4 + 2] = 30 + (i % 20);
      dark[i * 4 + 3] = 255;
    }
    const res = autoEnhanceFromImageData(dark, w, h);
    expect(res.brightness).toBeGreaterThan(0.15);
    expect(res.contrast).toBeGreaterThan(0.15);
    expect(res.saturation).toBeGreaterThan(0);
    expect(res.sharpen).toBeGreaterThan(0);
  });
});
