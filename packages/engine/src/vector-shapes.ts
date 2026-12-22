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

export type BackdropKind = "isometric" | "radar" | "bauhaus-stripes" | "confetti" | "halftone-dots";

/**
 * Generates a crisp procedural vector backdrop layer covering the artboard (`isometric`, `radar`,
 * `bauhaus-stripes`, `confetti`, or `halftone-dots`). Stays 100% vector and editable.
 */
export function createPatternBackdrop(doc: Doc, kind: BackdropKind, color: Color = "#1D1D1F", id = newNodeId()): ShapeNode {
  const { width: W, height: H } = doc.artboard;
  let d: string;
  const parts: string[] = [];
  if (kind === "isometric") {
    const cols = 8;
    const rows = 8;
    for (let i = 0; i <= cols; i++) {
      const x = i / cols;
      parts.push(`M${fmt(x)} 0L${fmt(x)} 1`);
    }
    for (let k = -rows; k <= rows; k++) {
      const y = k / rows;
      parts.push(`M0 ${fmt(y)}L1 ${fmt(y + 0.58)}`);
      parts.push(`M0 ${fmt(y + 0.58)}L1 ${fmt(y)}`);
    }
    d = parts.join("");
    return {
      id,
      type: "shape",
      name: "Isometric mesh",
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: W,
      height: H,
      opacity: 0.25,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d },
      fill: null,
      stroke: { color, width: 1.5 },
    };
  }
  if (kind === "radar") {
    const rings = [0.16, 0.3, 0.44];
    for (const r of rings) {
      parts.push(`M0.5 ${fmt(0.5 - r)}A${fmt(r)} ${fmt(r)} 0 1 0 0.5 ${fmt(0.5 + r)}A${fmt(r)} ${fmt(r)} 0 1 0 0.5 ${fmt(0.5 - r)}`);
    }
    parts.push("M0.04 0.5H0.96M0.5 0.04V0.96M0.17 0.17L0.83 0.83M0.83 0.17L0.17 0.83");
    return {
      id,
      type: "shape",
      name: "Polar radar grid",
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.min(W, H) * 0.85,
      height: Math.min(W, H) * 0.85,
      opacity: 0.35,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: parts.join("") },
      fill: null,
      stroke: { color, width: 1.5, dash: "dashed" },
    };
  }
  if (kind === "bauhaus-stripes") {
    const bands = 6;
    for (let i = 0; i < bands; i += 2) {
      const y0 = i / bands;
      const y1 = (i + 1) / bands;
      parts.push(`M0 ${fmt(y0)}H1V${fmt(y1)}H0Z`);
    }
    return {
      id,
      type: "shape",
      name: "Bauhaus stripes",
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: W,
      height: H,
      opacity: 0.18,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: parts.join("") },
      fill: { type: "solid", color },
      stroke: null,
    };
  }
  if (kind === "confetti") {
    let seed = 91;
    const rnd = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 36; i++) {
      const cx = 0.06 + rnd() * 0.88;
      const cy = 0.06 + rnd() * 0.88;
      const ang = rnd() * Math.PI;
      const len = 0.025 + rnd() * 0.02;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      parts.push(`M${fmt(cx - dx)} ${fmt(cy - dy)}L${fmt(cx + dx)} ${fmt(cy + dy)}`);
    }
    return {
      id,
      type: "shape",
      name: "Vector confetti",
      transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
      width: W,
      height: H,
      opacity: 0.45,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: parts.join("") },
      fill: null,
      stroke: { color, width: 6, cap: "round" },
    };
  }
  // halftone-dots: rows of tapering vector circles from top to bottom
  const cols = 12;
  const rows = 10;
  for (let r = 0; r < rows; r++) {
    const cy = (r + 0.5) / rows;
    const rad = 0.006 + (1 - r / Math.max(1, rows - 1)) * 0.022;
    for (let c = 0; c < cols; c++) {
      const cx = (c + (r % 2 === 0 ? 0.5 : 0.25)) / cols;
      if (cx - rad < 0 || cx + rad > 1) continue;
      parts.push(`M${fmt(cx)} ${fmt(cy - rad)}A${fmt(rad)} ${fmt(rad)} 0 1 0 ${fmt(cx)} ${fmt(cy + rad)}A${fmt(rad)} ${fmt(rad)} 0 1 0 ${fmt(cx)} ${fmt(cy - rad)}Z`);
    }
  }
  return {
    id,
    type: "shape",
    name: "Halftone dots",
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: W,
    height: H,
    opacity: 0.3,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: parts.join("") },
    fill: { type: "solid", color },
    stroke: null,
  };
}

export const insertPatternBackdrop = (core: EditorCore, kind: BackdropKind, color?: Color): boolean =>
  addOnTop(core, createPatternBackdrop(core.doc, kind, color));
