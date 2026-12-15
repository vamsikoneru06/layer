import { defaultFilters, type Filters } from "@vash/schema";

export interface EnhancerPreset {
  id: string;
  label: string;
  filters: Filters;
}

const f = (patch: Partial<Filters>): Filters => ({ ...defaultFilters(), ...patch });

export const ENHANCER_PRESETS: readonly EnhancerPreset[] = [
  { id: "portrait", label: "Portrait", filters: f({ preset: "natural", brightness: 0.08, contrast: -0.04, saturation: 0.06, warmth: 0.14, shadows: 0.12, vignette: 0.15 }) },
  { id: "product", label: "Product", filters: f({ preset: "crisp", brightness: 0.1, contrast: 0.18, saturation: 0.12, warmth: -0.04, sharpen: 0.25 }) },
  { id: "golden", label: "Golden", filters: f({ preset: "warm", brightness: 0.06, contrast: 0.1, saturation: 0.22, warmth: 0.36, highlights: 0.1, vignette: 0.2 }) },
  { id: "cinema", label: "Cinema", filters: f({ preset: "film", brightness: -0.04, contrast: 0.24, saturation: -0.1, warmth: -0.1, shadows: 0.08, grain: 0.14, vignette: 0.34 }) },
  { id: "studio-bw", label: "Studio BW", filters: f({ preset: "mono", brightness: 0.05, contrast: 0.32, saturation: -1, sharpen: 0.15, vignette: 0.25 }) },
  { id: "crisp", label: "Crisp", filters: f({ preset: "crisp", brightness: 0.04, contrast: 0.26, saturation: 0.15, sharpen: 0.32, vignette: 0.08 }) },
  { id: "bright", label: "Bright", filters: f({ preset: "natural", brightness: 0.24, contrast: 0.08, saturation: 0.08, warmth: 0.06, shadows: 0.2 }) },
  { id: "matte", label: "Matte", filters: f({ preset: "fade", brightness: 0.05, contrast: -0.18, saturation: -0.14, warmth: 0.08, shadows: 0.16, vignette: 0.18 }) },
] as const;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const LUMA = [0.2126, 0.7152, 0.0722] as const;

/** The value below which `fraction` of a 256-bin histogram's samples fall, from 0 to 1. */
function percentile(hist: Uint32Array, count: number, fraction: number): number {
  const target = Math.max(1, Math.ceil(count * fraction));
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= target) return v / 255;
  }
  return 1;
}

/** How much the filter shader's shadows (or highlights) control moves a pixel of this brightness. */
const shadowReach = (luma: number) => 1 - smoothstep(0, 0.5, luma);
const highlightReach = (luma: number) => smoothstep(0.5, 1, luma);
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * One-click Auto enhance: measures the photo and picks the adjustments that correct it, using the same
 * formulas the filter shader applies (filters.ts), so the numbers do what they're meant to.
 *
 * - Exposure and contrast: the darkest and brightest 1% are stretched toward full range (most of the way,
 *   not all, so a moody photo keeps its mood), centred on mid-grey.
 * - Midtones: if the middle of the photo is still dark it's lifted with Shadows; if bright, held with Highlights.
 *   Clipped whites are pulled back.
 * - Colour cast: measured on the near-neutral midtones only (a red wall isn't a cast), then partly corrected with
 *   Warmth and Tint. Strong casts are more likely the light the photographer wanted (sunsets), so they're corrected less.
 * - Saturation: from the photo's real per-pixel colourfulness; black-and-white photos stay black and white.
 * - Sharpen: more for soft photos, little for already detailed (or noisy) ones.
 *
 * Pure TypeScript so it runs the same in the browser and in tests. Transparent pixels are ignored.
 */
export function autoEnhanceFromImageData(data: Uint8ClampedArray, width: number, height: number): Filters {
  const pixels = Math.min(Math.floor(data.length / 4), width * height);
  if (pixels <= 0 || width <= 0) return defaultFilters();
  const rows = Math.max(1, Math.floor(pixels / width));
  const stride = Math.max(1, Math.round(Math.sqrt((width * rows) / 16384)));

  const hist = new Uint32Array(256);
  let count = 0;
  let detail = 0;
  let detailCount = 0;
  let clippedHigh = 0;
  // Near-neutral midtones, for the colour cast.
  let nR = 0;
  let nG = 0;
  let nB = 0;
  let neutral = 0;

  const lumaAt = (off: number) => LUMA[0] * data[off]! + LUMA[1] * data[off + 1]! + LUMA[2] * data[off + 2]!;
  for (let y = 0; y < rows; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const off = (y * width + x) * 4;
      if (data[off + 3]! < 16) continue;
      const r = data[off]!;
      const g = data[off + 1]!;
      const b = data[off + 2]!;
      const luma = lumaAt(off);
      hist[Math.round(luma)]!++;
      count++;
      if (luma >= 250) clippedHigh++;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (luma > 38 && luma < 230 && max - min < 0.4 * max) {
        nR += r;
        nG += g;
        nB += b;
        neutral++;
      }
      // Fine detail: the brightness step to the very next pixel across and down.
      if (x + 1 < width && y + 1 < rows) {
        const right = off + 4;
        const below = off + width * 4;
        if (data[right + 3]! >= 16 && data[below + 3]! >= 16) {
          detail += Math.abs(luma - lumaAt(right)) + Math.abs(luma - lumaAt(below));
          detailCount += 2;
        }
      }
    }
  }
  if (count < 16) return defaultFilters();

  // Exposure and contrast. The shader does c' = (c + brightness/4 - 0.5)(1 + contrast) + 0.5.
  const lo = percentile(hist, count, 0.01);
  const hi = percentile(hist, count, 0.99);
  const spread = Math.max(0.08, hi - lo);
  const targetSpread = spread + (0.94 - spread) * 0.75;
  const brightness = clamp(4 * (0.5 - (lo + hi) / 2) * 0.9, -0.6, 1);
  // Stretch, but never so far that the darkest or brightest 1% clips (when brightness couldn't fully centre the range).
  const lowGap = 0.5 - (lo + brightness / 4);
  const highGap = hi + brightness / 4 - 0.5;
  const noClip = Math.min(lowGap > 0 ? 0.49 / lowGap : Infinity, highGap > 0 ? 0.49 / highGap : Infinity);
  const contrast = clamp(Math.min(targetSpread / spread, noClip) - 1, -0.15, 1);
  const mapped = (v: number) => clamp((v + brightness / 4 - 0.5) * (1 + contrast) + 0.5, 0, 1);

  // Midtones, after that stretch.
  const mid = mapped(percentile(hist, count, 0.5));
  let shadows = 0;
  let highlights = 0;
  if (mid < 0.42) shadows = clamp((0.46 - mid) / (0.25 * Math.max(0.2, shadowReach(mid))), 0, 0.45);
  else if (mid > 0.6) highlights = -clamp((mid - 0.55) / (0.25 * Math.max(0.2, highlightReach(mid))), 0, 0.4);
  if (clippedHigh / count > 0.02) highlights = Math.min(highlights, -0.12);

  // Colour cast, from the near-neutral midtones: how far each channel sits from their grey.
  const cast = { r: 0, g: 0, b: 0, size: 0 };
  if (neutral >= Math.max(16, count * 0.05)) {
    const [r, g, b] = [nR / neutral / 255, nG / neutral / 255, nB / neutral / 255];
    const grey = (r + g + b) / 3;
    Object.assign(cast, { r: r - grey, g: g - grey, b: b - grey, size: Math.hypot(r - b, g - (r + b) / 2) });
  }
  // Only part of the cast is taken out, and less of a strong one: it's more likely the light the photographer wanted.
  const castShare = cast.size > 0.012 ? 0.6 * Math.min(1, 0.08 / cast.size) : 0;

  // Saturation, measured with the cast taken out (a cast isn't colour; only up to a mild cast's worth, so a
  // sunset's glow still counts). Below about 4% the photo is black and white (or nearly): leave it.
  const measureShare = cast.size > 0.012 ? Math.min(1, 0.08 / cast.size) : 0;
  let satSum = 0;
  let colourCount = 0;
  for (let y = 0; y < rows; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const off = (y * width + x) * 4;
      if (data[off + 3]! < 16) continue;
      const luma = lumaAt(off);
      if (luma <= 20 || luma >= 242) continue;
      const r = data[off]! - cast.r * measureShare * 255;
      const g = data[off + 1]! - cast.g * measureShare * 255;
      const b = data[off + 2]! - cast.b * measureShare * 255;
      const max = Math.max(r, g, b);
      satSum += max > 0 ? (max - Math.min(r, g, b)) / max : 0;
      colourCount++;
    }
  }
  const meanSat = colourCount > 0 ? satSum / colourCount : 0;
  const saturation = meanSat < 0.04 ? 0 : clamp(((0.32 - meanSat) / 0.32) * 0.45, -0.12, 0.3);

  // Warmth moves red minus blue by 0.2 per unit; Tint moves green against red and blue by 0.15 per unit. Contrast and
  // saturation run first in the shader and enlarge the cast, so the correction allows for them.
  const gain = castShare * (1 + contrast) * (1 + saturation);
  const warmth = clamp((-(cast.r - cast.b) * gain) / 0.2, -0.4, 0.4);
  const tint = clamp(((cast.g - (cast.r + cast.b) / 2) * gain) / 0.15, -0.35, 0.35);

  // Sharpen: about 0.24 for a soft photo, down to 0.06 for a very detailed one.
  const step = detailCount > 0 ? detail / detailCount : 0;
  const sharpen = clamp(0.24 - ((step - 3) / 12) * 0.18, 0.06, 0.24);

  return f({
    preset: "natural",
    brightness: round2(brightness),
    contrast: round2(contrast),
    saturation: round2(saturation),
    warmth: round2(warmth),
    tint: round2(tint),
    highlights: round2(highlights),
    shadows: round2(shadows),
    sharpen: round2(sharpen),
  });
}
