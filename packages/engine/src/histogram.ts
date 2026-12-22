export interface Histogram {
  r: number[];
  g: number[];
  b: number[];
  lum: number[];
}

/** Computes normalised 32-bin RGB and luminance histograms in `[0, 1]` from RGBA pixel bytes. */
export function computeHistogram(data: Uint8ClampedArray, bins = 32): Histogram {
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const lum = new Array<number>(bins).fill(0);
  const step = Math.max(4, Math.floor(data.length / 4 / 8192) * 4);
  for (let i = 0; i + 3 < data.length; i += step) {
    if (data[i + 3]! < 16) continue;
    const rv = data[i]!;
    const gv = data[i + 1]!;
    const bv = data[i + 2]!;
    const lv = 0.2126 * rv + 0.7152 * gv + 0.0722 * bv;
    r[Math.min(bins - 1, Math.floor((rv / 256) * bins))]!++;
    g[Math.min(bins - 1, Math.floor((gv / 256) * bins))]!++;
    b[Math.min(bins - 1, Math.floor((bv / 256) * bins))]!++;
    lum[Math.min(bins - 1, Math.floor((lv / 256) * bins))]!++;
  }
  const peak = Math.max(1, ...r, ...g, ...b, ...lum);
  const norm = (arr: number[]) => arr.map((v) => v / peak);
  return { r: norm(r), g: norm(g), b: norm(b), lum: norm(lum) };
}
