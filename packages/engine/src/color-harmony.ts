export type HarmonyKind = "complementary" | "analogous" | "triadic" | "split-complementary" | "tetradic" | "monochrome";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  /** Hue in degrees 0..360. */
  h: number;
  /** Saturation 0..100. */
  s: number;
  /** Lightness 0..100. */
  l: number;
}

/** Parses `#RGB`, `#RRGGBB`, or `#RRGGBBAA` into 8-bit RGB channels, or null when invalid. */
export function hexToRgb(hex: string): RgbColor | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1]!;
  if (h.length === 3) {
    return { r: parseInt(h[0]! + h[0]!, 16), g: parseInt(h[1]! + h[1]!, 16), b: parseInt(h[2]! + h[2]!, 16) };
  }
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const nr = r / 255;
  const ng = g / 255;
  const nb = b / 255;
  const max = Math.max(nr, ng, nb);
  const min = Math.min(nr, ng, nb);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === nr) h = 60 * (((ng - nb) / d) % 6);
    else if (max === ng) h = 60 * ((nb - nr) / d + 2);
    else h = 60 * ((nr - ng) / d + 4);
  }
  return { h: (h + 360) % 360, s: s * 100, l: l * 100 };
}

export function hslToHex({ h, s, l }: HslColor): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  const [r1, g1, b1] =
    hue < 60
      ? [c, x, 0]
      : hue < 120
        ? [x, c, 0]
        : hue < 180
          ? [0, c, x]
          : hue < 240
            ? [0, x, c]
            : hue < 300
              ? [x, 0, c]
              : [c, 0, x];
  return rgbToHex({ r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 });
}

/** Generates a curated 4-to-5 colour harmony palette from a seed hex colour. */
export function generateHarmony(baseHex: string, kind: HarmonyKind): string[] {
  const rgb = hexToRgb(baseHex);
  if (!rgb) return ["#1D1D1F", "#6E6E73", "#E5E5EA", "#FFFFFF"];
  const { h, s, l } = rgbToHsl(rgb);
  const sat = Math.max(18, s);
  const midL = l > 88 ? 55 : l < 12 ? 45 : l;
  switch (kind) {
    case "complementary":
      return [
        rgbToHex(rgb),
        hslToHex({ h, s: sat * 0.7, l: Math.min(88, midL + 18) }),
        hslToHex({ h: h + 180, s: sat, l: midL }),
        hslToHex({ h: h + 180, s: sat * 0.7, l: Math.max(18, midL - 18) }),
      ];
    case "analogous":
      return [
        hslToHex({ h: h - 30, s: sat, l: midL }),
        rgbToHex(rgb),
        hslToHex({ h: h + 30, s: sat, l: midL }),
        hslToHex({ h: h + 15, s: sat * 0.5, l: Math.min(88, midL + 22) }),
      ];
    case "triadic":
      return [
        rgbToHex(rgb),
        hslToHex({ h: h + 120, s: sat, l: midL }),
        hslToHex({ h: h + 240, s: sat, l: midL }),
        hslToHex({ h, s: sat * 0.35, l: midL > 50 ? 22 : 84 }),
      ];
    case "split-complementary":
      return [
        rgbToHex(rgb),
        hslToHex({ h: h + 150, s: sat, l: midL }),
        hslToHex({ h: h + 210, s: sat, l: midL }),
        hslToHex({ h, s: sat * 0.4, l: Math.min(88, midL + 20) }),
      ];
    case "tetradic":
      return [
        rgbToHex(rgb),
        hslToHex({ h: h + 90, s: sat, l: midL }),
        hslToHex({ h: h + 180, s: sat, l: midL }),
        hslToHex({ h: h + 270, s: sat, l: midL }),
      ];
    case "monochrome":
      return [18, 36, 54, 74, 90].map((nl) => hslToHex({ h, s: sat * 0.85, l: nl }));
  }
}

/** WCAG 2.1 relative luminance in `[0, 1]`. */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG 2.1 contrast ratio between two hex colours (`1` to `21`). */
export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export type WcagGrade = "AAA" | "AA" | "AA Large" | "Fail";

export function wcagGrade(ratio: number, largeText = false): WcagGrade {
  if (ratio >= (largeText ? 4.5 : 7)) return "AAA";
  if (ratio >= (largeText ? 3 : 4.5)) return "AA";
  if (!largeText && ratio >= 3) return "AA Large";
  return "Fail";
}

/** Adjusts `fgHex` lightness (preserving hue/saturation) or flips toward dark/white until it hits `targetRatio` over `bgHex`. */
export function suggestContrastColor(fgHex: string, bgHex: string, targetRatio = 4.5): string {
  if (contrastRatio(fgHex, bgHex) >= targetRatio) return fgHex.slice(0, 7).toUpperCase();
  const rgb = hexToRgb(fgHex);
  const hsl = rgb ? rgbToHsl(rgb) : { h: 0, s: 0, l: 50 };
  const bgLum = relativeLuminance(bgHex);
  // Try moving toward darker text on light background, or lighter text on dark background.
  const goDark = bgLum > 0.35;
  let best = goDark ? "#111111" : "#FFFFFF";
  for (let step = 0; step <= 20; step++) {
    const l = goDark ? Math.max(4, hsl.l * (1 - step / 20)) : Math.min(98, hsl.l + ((100 - hsl.l) * step) / 20);
    const candidate = hslToHex({ h: hsl.h, s: hsl.s, l });
    if (contrastRatio(candidate, bgHex) >= targetRatio) return candidate;
  }
  if (contrastRatio(best, bgHex) < targetRatio) best = goDark ? "#000000" : "#FFFFFF";
  return best;
}

/** Quantises RGBA pixels into up to `count` distinct dominant `#RRGGBB` hex swatches. */
export function extractPhotoPaletteFromRgba(data: Uint8ClampedArray, count = 5): string[] {
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  const step = Math.max(4, Math.floor(data.length / 4 / 2400) * 4);
  for (let i = 0; i + 3 < data.length; i += step) {
    if (data[i + 3]! < 128) continue;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const cur = buckets.get(key);
    if (cur) {
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.n++;
    } else {
      buckets.set(key, { r, g, b, n: 1 });
    }
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
  const picked: Array<{ r: number; g: number; b: number }> = [];
  for (const b of sorted) {
    const avg = { r: b.r / b.n, g: b.g / b.n, b: b.b / b.n };
    if (picked.every((p) => Math.hypot(p.r - avg.r, p.g - avg.g, p.b - avg.b) >= 42)) {
      picked.push(avg);
      if (picked.length >= count) break;
    }
  }
  return picked.map(rgbToHex);
}
