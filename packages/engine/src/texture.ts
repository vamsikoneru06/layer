import type { Texture, TextureKind } from "@vash/schema";

/**
 * Printed-matter textures (grain, halftone, paper fibre, scan lines) for shape layers. Each is drawn once into a square
 * tile from a fixed seed, so a texture looks the same on every redraw and in exports, and repeated as a pattern.
 * Every mark is drawn again one tile away wherever it crosses an edge, so the tile repeats without seams.
 */

/** Tile side in tile pixels. The tile covers `TILE_UNITS × scale` design pixels, so it stays sharp at 2× zoom. */
export const TILE_PX = 512;
export const TILE_UNITS = 256;

export type Mark =
  | { kind: "dot"; x: number; y: number; r: number; alpha: number }
  | { kind: "square"; x: number; y: number; size: number; alpha: number }
  | { kind: "fibre"; x: number; y: number; cx: number; cy: number; ex: number; ey: number; width: number; alpha: number }
  | { kind: "band"; y: number; height: number; alpha: number };

/** mulberry32: a small, fast seeded random generator. Same seed, same sequence, on every platform. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS: Record<TextureKind, number> = {
  grain: 0x9e3779b9,
  halftone: 0x85ebca6b,
  paper: 0xc2b2ae35,
  scanlines: 0x27d4eb2f,
  linen: 0x165667b1,
  stipple: 0x94d049bb,
  contour: 0xbf58476d,
  wood: 0x517cc1b7,
  terrazzo: 0xd6e8feb8,
  "noise-heavy": 0x9e3779b1,
};

/** Smooth tonal variation that repeats exactly every tile (whole periods only), from 0 to 1. */
function tone(x: number, y: number): number {
  const p = (2 * Math.PI) / TILE_PX;
  const v = Math.sin(p * x) * 0.5 + Math.sin(p * 2 * y + 1.3) * 0.3 + Math.sin(p * (x + y) + 0.7) * 0.2;
  return (v + 1) / 2;
}

/** The marks of one tile, in tile pixels (0..TILE_PX). Marks near an edge are not yet wrapped; see `wrapped`. */
export function textureMarks(kind: TextureKind): Mark[] {
  const rand = seeded(SEEDS[kind]);
  const marks: Mark[] = [];
  switch (kind) {
    case "grain":
      for (let i = 0; i < 14_000; i++) {
        marks.push({ kind: "square", x: rand() * TILE_PX, y: rand() * TILE_PX, size: 1 + rand() * 1.6, alpha: 0.25 + rand() * 0.75 });
      }
      break;
    case "halftone": {
      // A 45° dot screen: dots on a square grid with every other row shifted by half a step. The step divides the tile.
      const step = 16;
      for (let row = 0; row < TILE_PX / step; row++) {
        for (let col = 0; col < TILE_PX / step; col++) {
          const x = col * step + (row % 2 ? step / 2 : 0);
          const y = row * step;
          marks.push({ kind: "dot", x, y, r: step * (0.12 + 0.3 * tone(x, y)), alpha: 1 });
        }
      }
      break;
    }
    case "paper":
      for (let i = 0; i < 520; i++) {
        const x = rand() * TILE_PX;
        const y = rand() * TILE_PX;
        const angle = rand() * Math.PI * 2;
        const length = 14 + rand() * 46;
        const bend = (rand() - 0.5) * length * 0.6;
        const ex = x + Math.cos(angle) * length;
        const ey = y + Math.sin(angle) * length;
        const cx = (x + ex) / 2 - Math.sin(angle) * bend;
        const cy = (y + ey) / 2 + Math.cos(angle) * bend;
        marks.push({ kind: "fibre", x, y, cx, cy, ex, ey, width: 0.6 + rand() * 1.2, alpha: 0.2 + rand() * 0.5 });
      }
      for (let i = 0; i < 2_500; i++) {
        marks.push({ kind: "square", x: rand() * TILE_PX, y: rand() * TILE_PX, size: 1 + rand() * 2, alpha: 0.1 + rand() * 0.3 });
      }
      break;
    case "scanlines": {
      // One dark band every 8 px, each a little lighter or darker, so the lines read as scanned rather than ruled.
      const step = 8;
      for (let y = 0; y < TILE_PX; y += step) marks.push({ kind: "band", y, height: 3, alpha: 0.55 + rand() * 0.45 });
      break;
    }
    case "linen": {
      const step = 12;
      for (let y = 0; y < TILE_PX; y += step) {
        marks.push({ kind: "band", y, height: 2, alpha: 0.28 + rand() * 0.25 });
      }
      for (let i = 0; i < 600; i++) {
        const x = rand() * TILE_PX, y = rand() * TILE_PX;
        marks.push({ kind: "fibre", x, y, cx: x + 2, cy: y + 18, ex: x, ey: y + 36, width: 1.2, alpha: 0.35 + rand() * 0.35 });
      }
      break;
    }
    case "stipple":
      for (let i = 0; i < 5_200; i++) {
        marks.push({ kind: "dot", x: rand() * TILE_PX, y: rand() * TILE_PX, r: 0.8 + rand() * 2.2, alpha: 0.3 + rand() * 0.65 });
      }
      break;
    case "contour":
      for (let row = 1; row < 27; row++) {
        const y0 = (row / 28) * TILE_PX;
        for (let seg = 0; seg < 16; seg++) {
          const x0 = (seg / 16) * TILE_PX;
          const x1 = ((seg + 1) / 16) * TILE_PX;
          const wave = Math.sin((seg / 16) * Math.PI * 2 + row * 0.5) * 14;
          marks.push({ kind: "fibre", x: x0, y: y0 + wave, cx: (x0 + x1) / 2, cy: y0 - wave, ex: x1, ey: y0 + Math.sin(((seg + 1) / 16) * Math.PI * 2 + row * 0.5) * 14, width: 1.4, alpha: 0.45 + rand() * 0.35 });
        }
      }
      break;
    case "wood":
      for (let i = 0; i < 240; i++) {
        const y = rand() * TILE_PX;
        marks.push({ kind: "fibre", x: 0, y, cx: TILE_PX * 0.5, cy: y + (rand() - 0.5) * 28, ex: TILE_PX, ey: y, width: 1 + rand() * 2.5, alpha: 0.25 + rand() * 0.4 });
      }
      break;
    case "terrazzo":
      for (let i = 0; i < 180; i++) {
        const x = rand() * TILE_PX, y = rand() * TILE_PX, s = 4 + rand() * 14;
        marks.push({ kind: "square", x, y, size: s, alpha: 0.4 + rand() * 0.5 });
      }
      break;
    case "noise-heavy":
      for (let i = 0; i < 18_000; i++) {
        marks.push({ kind: "square", x: rand() * TILE_PX, y: rand() * TILE_PX, size: 1.5 + rand() * 3, alpha: 0.4 + rand() * 0.6 });
      }
      break;
  }
  return marks;
}

/** How far a mark reaches from its anchor, to decide whether it crosses a tile edge. */
function reach(m: Mark): { x0: number; y0: number; x1: number; y1: number } {
  switch (m.kind) {
    case "dot":
      return { x0: m.x - m.r, y0: m.y - m.r, x1: m.x + m.r, y1: m.y + m.r };
    case "square":
      return { x0: m.x, y0: m.y, x1: m.x + m.size, y1: m.y + m.size };
    case "fibre":
      return {
        x0: Math.min(m.x, m.cx, m.ex) - m.width,
        y0: Math.min(m.y, m.cy, m.ey) - m.width,
        x1: Math.max(m.x, m.cx, m.ex) + m.width,
        y1: Math.max(m.y, m.cy, m.ey) + m.width,
      };
    case "band":
      return { x0: 0, y0: m.y, x1: TILE_PX, y1: m.y + m.height };
  }
}

/** The tile offsets (multiples of TILE_PX) at which a mark must also be drawn so the tile repeats without seams. */
export function wrapped(m: Mark): { dx: number; dy: number }[] {
  const r = reach(m);
  const xs = [0, ...(r.x0 < 0 ? [TILE_PX] : []), ...(r.x1 > TILE_PX ? [-TILE_PX] : [])];
  const ys = [0, ...(r.y0 < 0 ? [TILE_PX] : []), ...(r.y1 > TILE_PX ? [-TILE_PX] : [])];
  // A band spans the whole width; only its vertical wrap matters.
  if (m.kind === "band") return ys.map((dy) => ({ dx: 0, dy }));
  return xs.flatMap((dx) => ys.map((dy) => ({ dx, dy })));
}

type TileCanvas = OffscreenCanvas | HTMLCanvasElement;
type TileCtx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function newCanvas(): TileCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(TILE_PX, TILE_PX);
  if (typeof document !== "undefined") return Object.assign(document.createElement("canvas"), { width: TILE_PX, height: TILE_PX });
  return null;
}

/** Paints the marks of `kind` in `color` onto a tile context. */
export function paintTile(ctx: TileCtx, kind: TextureKind, color: string): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (const m of textureMarks(kind)) {
    ctx.globalAlpha = m.alpha;
    for (const { dx, dy } of wrapped(m)) {
      switch (m.kind) {
        case "dot":
          ctx.beginPath();
          ctx.arc(m.x + dx, m.y + dy, m.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        case "square":
          ctx.fillRect(m.x + dx, m.y + dy, m.size, m.size);
          break;
        case "fibre":
          ctx.lineWidth = m.width;
          ctx.beginPath();
          ctx.moveTo(m.x + dx, m.y + dy);
          ctx.quadraticCurveTo(m.cx + dx, m.cy + dy, m.ex + dx, m.ey + dy);
          ctx.stroke();
          break;
        case "band":
          ctx.fillRect(0, m.y + dy, TILE_PX, m.height);
          break;
      }
    }
  }
  ctx.globalAlpha = 1;
}

const tiles = new Map<string, TileCanvas | null>();

/** The cached tile for a kind and colour, or null where no canvas can be made (tests, server). */
function tileFor(kind: TextureKind, color: string): TileCanvas | null {
  const key = `${kind}:${color}`;
  if (tiles.has(key)) return tiles.get(key)!;
  const canvas = newCanvas();
  const ctx = canvas?.getContext("2d") as TileCtx | null | undefined;
  if (canvas && ctx) paintTile(ctx, kind, color);
  if (tiles.size > 64) tiles.clear();
  tiles.set(key, ctx ? canvas : null);
  return ctx ? canvas : null;
}

/**
 * A repeating pattern for the texture in the node's local units (one tile = TILE_UNITS × scale design pixels), or
 * null where patterns aren't available.
 */
export function texturePattern(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, t: Texture): CanvasPattern | null {
  const tile = tileFor(t.kind, t.color);
  if (!tile || typeof DOMMatrix === "undefined") return null;
  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return null;
  const s = (TILE_UNITS * t.scale) / TILE_PX;
  pattern.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
  return pattern;
}
