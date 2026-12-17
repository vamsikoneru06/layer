import { defaultFilters, type Color, type Doc, type FrameNode, type FrameShape, type Node, type NodeId, type ShapeNode } from "@vash/schema";
import { starPath } from "./vector-shapes";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { parentOf } from "./scene";
import { checked, layerLimit, nodeCap, refuse, siblingsOf, topLevelSelection, type Plan } from "./selection-utils";

export type FrameMaskPreset = "stamp" | "torn" | "arch" | "hexagon" | "ticket" | "star";

function stampPath(teeth = 12): string {
  const pts: string[] = [];
  const steps = teeth * 4;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const p = t < 0.25 ? [t * 4, 0] : t < 0.5 ? [1, (t - 0.25) * 4] : t < 0.75 ? [1 - (t - 0.5) * 4, 1] : [0, 1 - (t - 0.75) * 4];
    const wave = (i % 4 === 2 ? 0.032 : 0);
    const nx = t < 0.25 ? 0 : t < 0.5 ? -wave : t < 0.75 ? 0 : wave;
    const ny = t < 0.25 ? wave : t < 0.5 ? 0 : t < 0.75 ? -wave : 0;
    const x = Math.max(0, Math.min(1, p[0]! + nx));
    const y = Math.max(0, Math.min(1, p[1]! + ny));
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(4)} ${y.toFixed(4)}`);
  }
  return `${pts.join("")}Z`;
}

function hexagonPath(): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const x = 0.5 + 0.5 * Math.cos(a);
    const y = 0.5 + 0.5 * Math.sin(a);
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(4)} ${y.toFixed(4)}`);
  }
  return `${pts.join("")}Z`;
}

export function frameMaskShape(preset: FrameMaskPreset): FrameShape {
  switch (preset) {
    case "arch":
      return { kind: "path", d: "M0 1V0.45A0.5 0.45 0 0 1 1 0.45V1Z" };
    case "hexagon":
      return { kind: "path", d: hexagonPath() };
    case "star":
      return { kind: "path", d: starPath(5, 0.45) };
    case "stamp":
      return { kind: "path", d: stampPath(8) };
    case "torn": {
      const pts: string[] = ["M0 0.03"];
      for (let i = 1; i <= 14; i++) pts.push(`L${(i / 14).toFixed(4)} ${(i % 2 === 0 ? 0.02 : 0.06).toFixed(4)}`);
      pts.push("L1 0.96");
      for (let i = 14; i >= 0; i--) pts.push(`L${(i / 14).toFixed(4)} ${(i % 2 === 0 ? 0.98 : 0.94).toFixed(4)}`);
      pts.push("Z");
      return { kind: "path", d: pts.join("") };
    }
    case "ticket":
      return {
        kind: "path",
        d: "M0 0.12Q0 0 0.1 0H0.9Q1 0 1 0.12V0.38A0.1 0.12 0 0 0 1 0.62V0.88Q1 1 0.9 1H0.1Q0 1 0 0.88V0.62A0.1 0.12 0 0 0 0 0.38Z",
      };
  }
}

/** Applies a decorative non-destructive vector frame mask preset (`arch`, `stamp`, `torn`, `ticket`, `hexagon`, `star`). */
export function planFrameMaskPreset(doc: Doc, ids: readonly NodeId[], preset: FrameMaskPreset, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, ids);
  const targets = roots.filter((id) => doc.nodes[id]?.type === "frame");
  if (targets.length === 0) return refuse("Select a photo frame first.");
  const shape = frameMaskShape(preset);
  const commands: Command[] = targets.map((id) => ({ type: "update", id, patch: { shape } }));
  return checked(doc, { type: "batch", commands }, mode, targets, `Applied ${preset} frame mask.`);
}

/** Creates a flipped soft mirror reflection layer underneath a selected frame or shape. */
export function planCreateReflection(doc: Doc, id: NodeId | undefined, mode: EditMode): Plan {
  if (!id) return refuse("Select a frame or shape to create its reflection.");
  const src = doc.nodes[id];
  if (!src || (src.type !== "frame" && src.type !== "shape")) return refuse("Select a frame or shape first.");
  if (Object.keys(doc.nodes).length + 1 > nodeCap(doc)) return refuse(layerLimit(doc));

  const parent = parentOf(doc, id);
  const idx = Math.max(0, siblingsOf(doc, parent).indexOf(id));
  const clone = structuredClone(src);
  clone.id = newNodeId();
  clone.name = `${src.name} reflection`;
  clone.opacity = Math.min(0.32, src.opacity * 0.32);
  clone.transform = {
    ...src.transform,
    y: src.transform.y + src.height * Math.abs(src.transform.scaleY) + 10,
    scaleY: -Math.abs(src.transform.scaleY),
  };
  if (clone.type === "frame") {
    clone.filters = { ...clone.filters, edgeFade: 0.72 };
  }
  return checked(doc, { type: "insert", nodes: [clone], parent, index: idx }, mode, [clone.id], "Added mirror reflection.");
}

export type IsometricSide = "left" | "right" | "top";

/** Applies calibrated 3D isometric shear and rotation (`±30 deg`) for mockups and UI cards. */
export function planIsometricTransform(doc: Doc, ids: readonly NodeId[], side: IsometricSide, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length === 0) return refuse("Select a layer to project isometrically.");
  const patchFor = (n: Node): Partial<Node["transform"]> => {
    if (side === "left") return { rotation: -30, skewX: 30, skewY: 0 };
    if (side === "right") return { rotation: 30, skewX: -30, skewY: 0 };
    return { rotation: -30, skewX: -30, skewY: 0 };
  };
  const commands: Command[] = roots.map((id) => {
    const n = doc.nodes[id]!;
    return { type: "update", id, patch: { transform: { ...n.transform, ...patchFor(n) } } };
  });
  return checked(doc, { type: "batch", commands }, mode, roots, `Projected isometric ${side} plane.`);
}

export type CollageLayout = "2-split" | "3-asym" | "4-grid" | "5-mosaic";

/** Generates a clean responsive split-screen or asymmetrical photo collage frame layout across the artboard. */
export function insertSplitCollage(core: EditorCore, layout: CollageLayout, gap = 16, margin = 36): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const x0 = margin, y0 = margin, cw = Math.max(80, W - margin * 2), ch = Math.max(80, H - margin * 2);
  let rects: Array<[number, number, number, number]> = [];
  if (layout === "2-split") {
    const w2 = (cw - gap) / 2;
    rects = [[x0, y0, w2, ch], [x0 + w2 + gap, y0, w2, ch]];
  } else if (layout === "3-asym") {
    const wL = cw * 0.56 - gap / 2, wR = cw - wL - gap, h2 = (ch - gap) / 2;
    rects = [[x0, y0, wL, ch], [x0 + wL + gap, y0, wR, h2], [x0 + wL + gap, y0 + h2 + gap, wR, h2]];
  } else if (layout === "4-grid") {
    const w2 = (cw - gap) / 2, h2 = (ch - gap) / 2;
    rects = [[x0, y0, w2, h2], [x0 + w2 + gap, y0, w2, h2], [x0, y0 + h2 + gap, w2, h2], [x0 + w2 + gap, y0 + h2 + gap, w2, h2]];
  } else {
    const wL = cw * 0.5 - gap / 2, wR = cw - wL - gap, hT = (ch - gap) / 2, hB = ch - hT - gap;
    const wR2 = (wR - gap) / 2;
    rects = [
      [x0, y0, wL, hT],
      [x0, y0 + hT + gap, wL, hB],
      [x0 + wL + gap, y0, wR, hT],
      [x0 + wL + gap, y0 + hT + gap, wR2, hB],
      [x0 + wL + gap + wR2 + gap, y0 + hT + gap, wR2, hB],
    ];
  }
  const frames: FrameNode[] = rects.map(([rx, ry, rw, rh], idx) => ({
    id: newNodeId(),
    type: "frame",
    name: `Photo slot ${idx + 1}`,
    transform: { x: Math.round(rx + rw / 2), y: Math.round(ry + rh / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(20, Math.round(rw)),
    height: Math.max(20, Math.round(rh)),
    opacity: 1,
    visible: true,
    lock: "free",
    shape: { kind: "rect", cornerRadius: 16 },
    content: null,
    filters: defaultFilters(),
    placeholder: true,
  }));
  const commands: Command[] = frames.map((f, i) => ({ type: "insert", nodes: [f], parent: null, index: core.doc.root.length + i }));
  const ok = core.dispatch({ type: "batch", commands });
  if (ok) core.select(frames.map((f) => f.id));
  return ok;
}

/** Finds visual saliency centre (high-contrast gradient energy) in an image to recommend smart crop offsets. */
export function computeSubjectFocusCrop(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  frameW: number,
  frameH: number,
): { offsetX: number; offsetY: number; scale: number } {
  if (imgW < 4 || imgH < 4 || rgba.length < imgW * imgH * 4) return { offsetX: 0, offsetY: 0, scale: 1 };
  let sumW = 0, sumX = 0, sumY = 0;
  const lum = (idx: number) => 0.299 * (rgba[idx] ?? 0) + 0.587 * (rgba[idx + 1] ?? 0) + 0.114 * (rgba[idx + 2] ?? 0);
  for (let y = 1; y < imgH - 1; y += 2) {
    for (let x = 1; x < imgW - 1; x += 2) {
      const i = (y * imgW + x) * 4;
      const gx = Math.abs(lum(i + 4) - lum(i - 4));
      const gy = Math.abs(lum(i + imgW * 4) - lum(i - imgW * 4));
      const e = (gx + gy) ** 1.4;
      sumW += e;
      sumX += e * x;
      sumY += e * y;
    }
  }
  if (sumW < 1) return { offsetX: 0, offsetY: 0, scale: 1 };
  const fx = sumX / sumW / imgW - 0.5;
  const fy = sumY / sumW / imgH - 0.5;
  const coverScale = Math.max(frameW / imgW, frameH / imgH);
  return {
    offsetX: Math.round(-fx * imgW * coverScale * 0.6),
    offsetY: Math.round(-fy * imgH * coverScale * 0.6),
    scale: 1,
  };
}

/** Traces high-contrast monochrome foreground silhouettes from RGBA pixels into an editable vector path `d`. */
export function traceRasterToSvgPath(rgba: Uint8ClampedArray, w: number, h: number, threshold = 135): string | null {
  if (w < 4 || h < 4 || rgba.length < w * h * 4) return null;
  const gridW = Math.min(48, w);
  const gridH = Math.min(48, h);
  const parts: string[] = [];
  const f = (v: number) => String(Math.round(v * 1000) / 1000);
  const cw = 1 / gridW;
  const ch = 1 / gridH;

  for (let gy = 0; gy < gridH; gy++) {
    const sy = Math.floor(((gy + 0.5) / gridH) * h);
    let runStart = -1;
    for (let gx = 0; gx <= gridW; gx++) {
      let solid = false;
      if (gx < gridW) {
        const sx = Math.floor(((gx + 0.5) / gridW) * w);
        const idx = (sy * w + sx) * 4;
        const a = rgba[idx + 3] ?? 255;
        const luma = 0.299 * (rgba[idx] ?? 255) + 0.587 * (rgba[idx + 1] ?? 255) + 0.114 * (rgba[idx + 2] ?? 255);
        solid = a > 128 && luma < threshold;
      }
      if (solid && runStart < 0) runStart = gx;
      else if (!solid && runStart >= 0) {
        const x0 = f(runStart * cw), x1 = f(gx * cw), y0 = f(gy * ch), y1 = f((gy + 1) * ch);
        parts.push(`M${x0} ${y0}H${x1}V${y1}H${x0}Z`);
        runStart = -1;
      }
    }
  }
  return parts.length > 0 ? parts.join("") : null;
}

/** Inserts a soft layered radial mesh background composition onto the bottom of the artboard stack. */
export function insertMeshBackground(core: EditorCore, colors: readonly Color[] = ["#0F766E", "#F59E0B", "#1D4ED8"]): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const nodes: ShapeNode[] = colors.slice(0, 4).map((col, idx) => ({
    id: newNodeId(),
    type: "shape",
    name: `Mesh glow ${idx + 1}`,
    transform: {
      x: Math.round(W * (0.2 + 0.3 * (idx % 3))),
      y: Math.round(H * (0.25 + 0.32 * (idx % 2))),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    },
    width: Math.round(Math.max(W, H) * 0.72),
    height: Math.round(Math.max(W, H) * 0.72),
    opacity: 0.45,
    visible: true,
    lock: "free",
    geometry: { kind: "ellipse" },
    fill: { type: "radial", stops: [{ offset: 0, color: col }, { offset: 1, color: `${col.slice(0, 7)}00` }] },
    stroke: null,
  }));
  const commands: Command[] = nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: i }));
  const ok = core.dispatch({ type: "batch", commands });
  if (ok) core.select(nodes.map((n) => n.id));
  return ok;
}

/** Inserts clean labelled circular colour swatch pills across the bottom of the artboard for moodboards. */
export function insertMoodboardSwatches(core: EditorCore, palette: readonly Color[]): boolean {
  const colors = palette.slice(0, 6);
  if (colors.length === 0) return false;
  const { width: W, height: H } = core.doc.artboard;
  const size = Math.min(72, Math.round(W / (colors.length * 1.8)));
  const gap = Math.round(size * 0.35);
  const totalW = colors.length * size + (colors.length - 1) * gap;
  const startX = (W - totalW) / 2 + size / 2;
  const y = H - size - 36;
  const nodes: ShapeNode[] = colors.map((color, i) => ({
    id: newNodeId(),
    type: "shape",
    name: `Swatch ${color}`,
    transform: { x: Math.round(startX + i * (size + gap)), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: size,
    height: size,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "ellipse" },
    fill: { type: "solid", color },
    stroke: { color: "#FFFFFF", width: 3 },
    shadow: { color: "#00000022", blur: 10, offsetX: 0, offsetY: 4 },
  }));
  const commands: Command[] = nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: core.doc.root.length + i }));
  const ok = core.dispatch({ type: "batch", commands });
  if (ok) core.select(nodes.map((n) => n.id));
  return ok;
}
