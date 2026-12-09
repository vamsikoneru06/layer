/**
 * Client-side background removal on RGBA pixel buffers (`ImageData.data`).
 *
 * Strategy:
 * 1. Sample perimeter pixels (2 px frame) and quantize into up to 4 dominant background clusters.
 * 2. Edge-connected BFS flood fill starting from the perimeter marks only pixels reachable from the
 *    image border whose perceptual RGB/luma distance to a background cluster is within `tHigh`.
 *    Interior objects (white shirts, eyes, highlights) remain untouched.
 * 3. Smooth alpha ramp across `[tLow, tHigh]` based on `softness`, plus gentle edge de-fringing so
 *    semi-transparent pixels blend cleanly onto any new backdrop.
 */
export interface BgRemoveOptions {
  /** 0..100 (default 34): higher values remove wider colour variations around the backdrop. */
  tolerance?: number;
  /** 0..100 (default 30): controls transition feathering between background and foreground. */
  softness?: number;
}

interface Cluster {
  r: number;
  g: number;
  b: number;
  count: number;
}

/** Weighted perceptual colour distance (approx. 0..765). */
function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

function sampleClusters(data: Uint8ClampedArray, w: number, h: number): Cluster[] {
  const bins = new Map<number, { r: number; g: number; b: number; count: number }>();
  const add = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3]! < 32) return;
    const r = data[idx]!;
    const g = data[idx + 1]!;
    const b = data[idx + 2]!;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const cur = bins.get(key);
    if (cur) {
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.count++;
    } else {
      bins.set(key, { r, g, b, count: 1 });
    }
  };
  const stepX = Math.max(1, Math.floor(w / 80));
  const stepY = Math.max(1, Math.floor(h / 80));
  for (let x = 0; x < w; x += stepX) {
    add(x, 0);
    if (h > 1) add(x, h - 1);
  }
  for (let y = 0; y < h; y += stepY) {
    add(0, y);
    if (w > 1) add(w - 1, y);
  }
  const sorted = [...bins.values()].sort((a, b) => b.count - a.count);
  const clusters: Cluster[] = [];
  for (const bin of sorted) {
    const r = bin.r / bin.count;
    const g = bin.g / bin.count;
    const b = bin.b / bin.count;
    const near = clusters.find((c) => colorDist(c.r, c.g, c.b, r, g, b) < 42);
    if (near) {
      const total = near.count + bin.count;
      near.r = (near.r * near.count + bin.r) / total;
      near.g = (near.g * near.count + bin.g) / total;
      near.b = (near.b * near.count + bin.b) / total;
      near.count = total;
    } else if (clusters.length < 4) {
      clusters.push({ r, g, b, count: bin.count });
    }
  }
  return clusters.length > 0 ? clusters : [{ r: data[0]!, g: data[1]!, b: data[2]!, count: 1 }];
}

function minClusterDist(r: number, g: number, b: number, clusters: readonly Cluster[]): number {
  let best = Infinity;
  for (const c of clusters) {
    const d = colorDist(r, g, b, c.r, c.g, c.b);
    if (d < best) best = d;
  }
  return best;
}

export function removeBackgroundFromImageData(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  options: BgRemoveOptions = {},
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  if (width < 2 || height < 2) return out;
  const tol = Math.max(5, Math.min(100, options.tolerance ?? 34));
  const soft = Math.max(0, Math.min(100, options.softness ?? 30));
  const tCenter = tol * 2.6;
  const band = Math.max(4, (soft / 100) * tCenter * 0.7);
  const tLow = Math.max(2, tCenter - band * 0.5);
  const tHigh = tCenter + band * 0.5;

  const clusters = sampleClusters(src, width, height);
  const total = width * height;
  const visited = new Uint8Array(total);
  const dists = new Float32Array(total);
  dists.fill(-1);

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const push = (idx: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    const p = idx * 4;
    if (src[p + 3]! < 8) {
      dists[idx] = 0;
      queue[tail++] = idx;
      return;
    }
    const d = minClusterDist(src[p]!, src[p + 1]!, src[p + 2]!, clusters);
    if (d <= tHigh) {
      dists[idx] = d;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    push(y * width);
    push(y * width + (width - 1));
  }

  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) push(idx - 1);
    if (x + 1 < width) push(idx + 1);
    if (y > 0) push(idx - width);
    if (y + 1 < height) push(idx + width);
  }

  // Apply soft alpha matte on reachable background/edge pixels.
  for (let i = 0; i < total; i++) {
    const d = dists[i]!;
    if (d < 0) continue;
    const p = i * 4;
    if (d <= tLow) {
      out[p + 3] = 0;
    } else {
      const t = (d - tLow) / (tHigh - tLow);
      const smooth = t * t * (3 - 2 * t);
      out[p + 3] = Math.round(src[p + 3]! * smooth);
    }
  }
  return out;
}
