import type { Doc, ShapeNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { Point } from "./math";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fmt = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

/**
 * Builds a smooth closed cubic-bezier blob path normalised to a unit `[0..1] × [0..1]` box.
 * `lobes` (3..12) sets how many bumps around the ring; `irregularity` (0..1) sets how deep they vary.
 */
export function generateBlobPath(lobes = 6, irregularity = 0.35, seed = 1): string {
  const count = Math.max(3, Math.min(16, Math.round(lobes)));
  const wobble = Math.max(0, Math.min(0.85, irregularity));
  const rand = mulberry32(seed);
  const phase = rand() * Math.PI * 2;
  const pts: Point[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const harmonic = 0.5 + 0.5 * Math.sin(angle * 2 + phase);
    const r = 1 - wobble * (0.25 + 0.5 * rand() + 0.25 * harmonic);
    pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  // Sample points densely on the periodic Catmull-Rom spline first to find true bounds, then normalise.
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const w = Math.max(1e-4, maxX - minX);
  const h = Math.max(1e-4, maxY - minY);
  const norm = pts.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
  const u = (p: Point) => `${fmt(p.x)} ${fmt(p.y)}`;
  let d = `M${u(norm[0]!)}`;
  for (let i = 0; i < count; i++) {
    const p0 = norm[(i - 1 + count) % count]!;
    const p1 = norm[i]!;
    const p2 = norm[(i + 1) % count]!;
    const p3 = norm[(i + 2) % count]!;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${u(c1)} ${u(c2)} ${u(p2)}`;
  }
  return `${d}Z`;
}

export function createBlob(
  doc: Doc,
  options: { lobes?: number; irregularity?: number; seed?: number; id?: string; color?: string } = {},
): ShapeNode {
  const { width: W, height: H } = doc.artboard;
  const side = Math.round(Math.min(W, H) * 0.36);
  const seed = options.seed ?? Math.floor(Math.random() * 100_000) + 1;
  return {
    id: options.id ?? newNodeId(),
    type: "shape",
    name: "Blob",
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: side,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: generateBlobPath(options.lobes ?? 6, options.irregularity ?? 0.35, seed) },
    fill: { type: "solid", color: options.color ?? "#1D1D1F" },
    stroke: null,
  };
}

export const insertBlob = (core: EditorCore, options?: { lobes?: number; irregularity?: number; seed?: number; color?: string }): boolean =>
  addOnTop(core, createBlob(core.doc, options));
