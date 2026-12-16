import type { Color, Doc, ShapeNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { Point } from "./math";

const fmt = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

function normalisePoints(pts: readonly Point[], closed: boolean): string {
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const w = Math.max(1e-4, maxX - minX);
  const h = Math.max(1e-4, maxY - minY);
  const u = (p: Point) => `${fmt((p.x - minX) / w)} ${fmt((p.y - minY) / h)}`;
  const d = `M${pts.map(u).join("L")}`;
  return closed ? `${d}Z` : d;
}

/** Unit-box SVG path for an N-pointed star (`points` 3..24, `innerRatio` 0.15..0.9). */
export function starPath(points = 5, innerRatio = 0.45): string {
  const count = Math.max(3, Math.min(24, Math.round(points)));
  const ratio = Math.max(0.15, Math.min(0.9, innerRatio));
  const pts: Point[] = [];
  for (let i = 0; i < count * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / count;
    const r = i % 2 === 0 ? 1 : ratio;
    pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return normalisePoints(pts, true);
}

/** Unit-box open SVG path for an Archimedean spiral (`turns` 1..10). */
export function spiralPath(turns = 3): string {
  const count = Math.max(1, Math.min(10, turns));
  const steps = Math.round(count * 36);
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * count * Math.PI * 2 - Math.PI / 2;
    const r = 0.05 + 0.95 * t;
    pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return normalisePoints(pts, false);
}

/** Unit-box open SVG path for a sine wave (`cycles` 1..12, `amplitude` 0.1..1). */
export function wavePath(cycles = 3, amplitude = 0.8): string {
  const c = Math.max(1, Math.min(12, Math.round(cycles)));
  const amp = Math.max(0.1, Math.min(1, amplitude));
  const steps = c * 24;
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({ x: t, y: 0.5 - Math.sin(t * c * Math.PI * 2) * 0.45 * amp });
  }
  return normalisePoints(pts, false);
}

export type VectorGeneratorSpec =
  | { kind: "star"; points: number; innerRatio: number; color?: Color }
  | { kind: "spiral"; turns: number; color?: Color }
  | { kind: "wave"; cycles: number; amplitude: number; color?: Color };

export function createVectorShape(doc: Doc, spec: VectorGeneratorSpec, id = newNodeId()): ShapeNode {
  const { width: W, height: H } = doc.artboard;
  const side = Math.round(Math.min(W, H) * 0.36);
  const color = spec.color ?? "#1D1D1F";
  if (spec.kind === "star") {
    return {
      id,
      type: "shape",
      name: `${spec.points}-point star`,
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: side,
      height: side,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: starPath(spec.points, spec.innerRatio) },
      fill: { type: "solid", color },
      stroke: null,
    };
  }
  if (spec.kind === "spiral") {
    return {
      id,
      type: "shape",
      name: "Spiral",
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: side,
      height: side,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: spiralPath(spec.turns) },
      fill: null,
      stroke: { color, width: Math.max(4, Math.round(side * 0.025)), cap: "round" },
    };
  }
  return {
    id,
    type: "shape",
    name: "Wave",
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(side * 1.4),
    height: Math.round(side * 0.4),
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: wavePath(spec.cycles, spec.amplitude) },
    fill: null,
    stroke: { color, width: Math.max(4, Math.round(side * 0.03)), cap: "round" },
  };
}

export const insertVectorShape = (core: EditorCore, spec: VectorGeneratorSpec): boolean =>
  addOnTop(core, createVectorShape(core.doc, spec));
