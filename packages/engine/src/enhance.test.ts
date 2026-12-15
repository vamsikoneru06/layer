import type { Filters } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { autoEnhanceFromImageData, ENHANCER_PRESETS } from "./enhance";

const W = 64;
const H = 64;

/** A test photo: `pixel(x, y)` gives each pixel's [r, g, b] (0 to 255). */
function photo(pixel: (x: number, y: number) => [number, number, number], alpha = 255): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [r, g, b] = pixel(x, y);
      data.set([r, g, b, alpha], (y * W + x) * 4);
    }
  return data;
}

/** A soft left-to-right ramp from `from` to `to` brightness, tinted by `tint` (added to r, g, b). */
const ramp = (from: number, to: number, tint: [number, number, number] = [0, 0, 0]) =>
  photo((x) => {
    const v = from + ((to - from) * x) / (W - 1);
    return [v + tint[0], v + tint[1], v + tint[2]];
  });

/** The filter shader's tone and colour steps (filters.ts), on one pixel from 0 to 1. */
function applyShader(f: Filters, [r, g, b]: number[]): number[] {
  const luma = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  const ss = (a: number, z: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (z - a)));
    return t * t * (3 - 2 * t);
  };
  let c = [r!, g!, b!].map((v) => (v + f.brightness * 0.25 - 0.5) * (1 + f.contrast) + 0.5);
  let l = luma(c);
  c = c.map((v) => v + f.highlights * 0.25 * ss(0.5, 1, l) + f.shadows * 0.25 * (1 - ss(0, 0.5, l)));
  l = luma(c);
  c = c.map((v) => l + (v - l) * (1 + f.saturation));
  c = [c[0]! + f.warmth * 0.1 + f.tint * 0.05, c[1]! - f.tint * 0.1, c[2]! - f.warmth * 0.1 + f.tint * 0.05];
  return c.map((v) => Math.min(1, Math.max(0, v)));
}

function lumaStats(data: Uint8ClampedArray, f?: Filters) {
  const values: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const px = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255];
    const c = f ? applyShader(f, px) : px;
    values.push(0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!);
  }
  values.sort((a, b) => a - b);
  return { median: values[values.length >> 1]!, spread: values[Math.floor(values.length * 0.99)]! - values[Math.floor(values.length * 0.01)]! };
}

describe("enhancer presets", () => {
  it("exposes 8 curated presets with valid filter ranges", () => {
    expect(ENHANCER_PRESETS).toHaveLength(8);
    for (const p of ENHANCER_PRESETS) {
      expect(Math.abs(p.filters.brightness)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.filters.contrast)).toBeLessThanOrEqual(1);
    }
  });
});

describe("auto enhance", () => {
  it("brightens a dark, flat photo: wider range, midtones nearer mid-grey, nothing clipped", () => {
    const dark = ramp(30, 75, [6, 3, 0]);
    const f = autoEnhanceFromImageData(dark, W, H);
    expect(f.brightness).toBeGreaterThan(0.2);
    expect(f.contrast).toBeGreaterThan(0.2);
    const before = lumaStats(dark);
    const after = lumaStats(dark, f);
    expect(after.spread).toBeGreaterThan(before.spread * 1.4);
    expect(Math.abs(after.median - 0.5)).toBeLessThan(Math.abs(before.median - 0.5) / 2);
  });

  it("leaves a well-exposed neutral photo nearly alone", () => {
    const f = autoEnhanceFromImageData(ramp(4, 250), W, H);
    expect(Math.abs(f.brightness)).toBeLessThan(0.05);
    expect(Math.abs(f.contrast)).toBeLessThan(0.08);
    expect(Math.abs(f.warmth)).toBeLessThan(0.03);
    expect(Math.abs(f.tint)).toBeLessThan(0.03);
    expect(f.shadows).toBe(0);
  });

  it("pulls back an overexposed photo and its clipped whites", () => {
    const f = autoEnhanceFromImageData(ramp(150, 255), W, H);
    expect(f.brightness).toBeLessThan(0);
    expect(f.highlights).toBeLessThan(0);
  });

  it("warms a blue cast and cools a yellow one, using the neutral tones", () => {
    expect(autoEnhanceFromImageData(ramp(60, 200, [-12, 0, 14]), W, H).warmth).toBeGreaterThan(0.05);
    expect(autoEnhanceFromImageData(ramp(60, 200, [14, 6, -14]), W, H).warmth).toBeLessThan(-0.05);
  });

  it("takes out a green cast with Tint", () => {
    const f = autoEnhanceFromImageData(ramp(60, 200, [-6, 12, -6]), W, H);
    expect(f.tint).toBeGreaterThan(0.05);
    // The correction moves the grey back toward neutral.
    const [r, g, b] = applyShader(f, [124 / 255, 142 / 255, 124 / 255]);
    expect(Math.abs(g! - (r! + b!) / 2)).toBeLessThan(18 / 255);
  });

  it("doesn't read a strongly coloured subject as a cast", () => {
    // Half the photo is a saturated red wall, half a neutral grey ramp.
    const f = autoEnhanceFromImageData(photo((x) => (x < W / 2 ? [200, 40, 40] : [60 + x * 2, 60 + x * 2, 60 + x * 2])), W, H);
    expect(Math.abs(f.warmth)).toBeLessThan(0.03);
  });

  it("corrects a strong (likely intended) cast only partly", () => {
    const sunset = ramp(60, 200, [40, 10, -40]);
    const f = autoEnhanceFromImageData(sunset, W, H);
    expect(f.warmth).toBeLessThan(0);
    // Mid-grey of that photo, adjusted: still clearly warm, but less warm than the same tone change alone makes it.
    const grey = [170 / 255, 140 / 255, 90 / 255];
    const [r, , b] = applyShader(f, grey);
    const [r0, , b0] = applyShader({ ...f, warmth: 0, tint: 0 }, grey);
    expect(r! - b!).toBeGreaterThan(0.15);
    expect(r! - b!).toBeLessThan(r0! - b0!);
  });

  it("adds colour to a dull photo, not to a vivid or black-and-white one", () => {
    // Muted reds and blues: colours, just faded.
    const dull = photo((x, y) => ((x + y) % 2 ? [140 + x, 112 + x, 108 + x] : [108 + x, 114 + x, 142 + x]));
    expect(autoEnhanceFromImageData(dull, W, H).saturation).toBeGreaterThan(0.1);
    const vivid = photo((x, y) => ((x + y) % 2 ? [230, 30, 40] : [20, 60, 220]));
    expect(autoEnhanceFromImageData(vivid, W, H).saturation).toBeLessThanOrEqual(0);
    expect(autoEnhanceFromImageData(ramp(20, 230), W, H).saturation).toBe(0);
  });

  it("sharpens soft photos more than detailed ones", () => {
    const soft = autoEnhanceFromImageData(ramp(40, 210), W, H).sharpen;
    const detailed = autoEnhanceFromImageData(photo((x, y) => ((x + y) % 2 ? [200, 200, 200] : [60, 60, 60])), W, H).sharpen;
    expect(soft).toBeGreaterThan(detailed);
    expect(detailed).toBeGreaterThan(0);
  });

  it("adds no vignette or grain, and ignores a transparent image", () => {
    const f = autoEnhanceFromImageData(ramp(30, 75), W, H);
    expect(f.vignette).toBe(0);
    expect(f.grain).toBe(0);
    const clear = autoEnhanceFromImageData(photo(() => [0, 0, 0], 0), W, H);
    expect(clear.brightness).toBe(0);
    expect(clear.preset).toBeNull();
  });
});
