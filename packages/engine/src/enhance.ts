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

/**
 * Computes 1-click Auto Enhance filter adjustments from RGBA pixel data using
 * p2/p98 luminance percentiles and average chromatic warm/cool balance.
 * Pure TypeScript so it runs identically in browser and Node tests.
 */
export function autoEnhanceFromImageData(data: Uint8ClampedArray, width: number, height: number): Filters {
  const total = Math.max(1, Math.min(data.length / 4, width * height));
  const step = Math.max(1, Math.floor(total / 4096));
  const hist = new Uint32Array(256);
  let samples = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < total; i += step) {
    const off = i * 4;
    const a = data[off + 3] ?? 255;
    if (a < 16) continue;
    const r = data[off] ?? 0;
    const g = data[off + 1] ?? 0;
    const b = data[off + 2] ?? 0;
    const luma = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));
    hist[luma] = (hist[luma] ?? 0) + 1;
    sumR += r;
    sumG += g;
    sumB += b;
    samples++;
  }

  if (samples === 0) return defaultFilters();

  const lowTarget = Math.max(1, Math.floor(samples * 0.02));
  const highTarget = Math.max(lowTarget, Math.floor(samples * 0.98));
  let acc = 0;
  let p2 = 0;
  let p98 = 255;
  let foundLow = false;
  for (let v = 0; v < 256; v++) {
    acc += hist[v] ?? 0;
    if (!foundLow && acc >= lowTarget) {
      p2 = v;
      foundLow = true;
    }
    if (acc >= highTarget) {
      p98 = v;
      break;
    }
  }

  const meanLuma = (0.2126 * sumR + 0.7152 * sumG + 0.0722 * sumB) / samples / 255;
  const spread = Math.max(32, p98 - p2);
  const brightness = clamp(Math.round((0.52 - meanLuma) * 90) / 100, -0.35, 0.35);
  const contrast = clamp(Math.round(((220 - spread) / 255) * 85) / 100, -0.1, 0.38);
  const shadows = p2 < 24 ? 0.14 : 0;
  const highlights = p98 > 240 ? -0.1 : 0;

  const avgR = sumR / samples;
  const avgB = sumB / samples;
  const avgG = sumG / samples;
  const maxC = Math.max(avgR, avgG, avgB);
  const minC = Math.min(avgR, avgG, avgB);
  const chromaRatio = maxC > 0 ? (maxC - minC) / 255 : 0;
  const saturation = clamp(Math.round((0.24 - chromaRatio) * 100) / 100, 0.04, 0.26);
  const warmth = clamp(Math.round(((avgB - avgR) / 255) * 40) / 100, -0.22, 0.22);

  return f({
    preset: "natural",
    brightness,
    contrast,
    saturation,
    warmth,
    highlights,
    shadows,
    sharpen: 0.14,
    vignette: 0.06,
  });
}
