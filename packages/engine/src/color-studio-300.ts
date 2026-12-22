import type { Color, Doc, Fill, GradientStop, NodeId, ShapeNode, TextNode } from "@vash/schema";
import { contrastRatio, hexToRgb, hslToHex, rgbToHex, rgbToHsl } from "./color-harmony";
import type { Command } from "./commands";
import { createEmptyDoc } from "@vash/schema";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Converts 0..255 RGB to HSV (`h` 0..360, `s`/`v` 0..100). */
export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const v = max * 100;
  const s = max === 0 ? 0 : (d / max) * 100;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = ((h * 60) + 360) % 360;
  }
  return { h: r2(h), s: r2(s), v: r2(v) };
}

/** Mixes two hex colors linearly by fraction `t` (`0..1`). */
export function mixHexColors(a: Color, b: Color, t: number): Color {
  const ra = hexToRgb(a) ?? { r: 0, g: 0, b: 0 };
  const rb = hexToRgb(b) ?? { r: 255, g: 255, b: 255 };
  const f = Math.max(0, Math.min(1, t));
  return rgbToHex({
    r: ra.r + (rb.r - ra.r) * f,
    g: ra.g + (rb.g - ra.g) * f,
    b: ra.b + (rb.b - ra.b) * f,
  });
}

/** Converts any hex color into its Rec.709 perceptual grayscale equivalent. */
export function toGrayscaleHex(hex: Color): Color {
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  const y = Math.round(0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b);
  return rgbToHex({ r: y, g: y, b: y });
}

/** Chooses clean black `#1D1D1F` or crisp white `#FFFFFF` ink for highest readability over `bgHex`. */
export function bestInkOnBackground(bgHex: Color): Color {
  return contrastRatio("#1D1D1F", bgHex) >= contrastRatio("#FFFFFF", bgHex) ? "#1D1D1F" : "#FFFFFF";
}

/** Builds a smooth 60-30-10 UI/editorial color palette from a seed hex. */
export function generate603010Palette(accentHex: Color, darkMode = false): { primary60: Color; secondary30: Color; accent10: Color; ink: Color } {
  const hsl = rgbToHsl(hexToRgb(accentHex) ?? { r: 18, g: 165, b: 148 });
  const primary60 = darkMode ? "#18181B" : "#FAFAFA";
  const secondary30 = darkMode ? "#27272A" : hslToHex({ h: hsl.h, s: 12, l: 92 });
  const accent10 = accentHex.toUpperCase();
  const ink = darkMode ? "#F4F4F5" : "#1D1D1F";
  return { primary60, secondary30, accent10, ink };
}

/** Builds an eased 5-stop gradient between `from` and `to` (zero muddy gray midpoint). */
export function buildSmoothGradientStops(from: Color, to: Color): GradientStop[] {
  return [0, 0.25, 0.5, 0.75, 1].map((offset) => {
    const smoothT = offset * offset * (3 - 2 * offset);
    return { offset, color: mixHexColors(from, to, smoothT) };
  });
}

/** Mirrors gradient stops (`A -> B` becomes `A -> B -> A`) for metallic sheen bars. */
export function mirrorGradientStops(stops: readonly GradientStop[]): GradientStop[] {
  if (stops.length < 2) return [...stops];
  const firstHalf = stops.map((s) => ({ offset: r2(s.offset * 0.5), color: s.color }));
  const secondHalf = [...stops].reverse().slice(1).map((s) => ({ offset: r2(1 - s.offset * 0.5), color: s.color }));
  return [...firstHalf, ...secondHalf].slice(0, 8);
}

/** Consolidates near-duplicate solid colors across the document within Euclidean RGB distance `tolerance`. */
export function planConsolidateSimilarColors(doc: Doc, tolerance: number, mode: EditMode): Plan {
  const counts = new Map<Color, number>();
  const bump = (c: Color) => counts.set(c.toUpperCase(), (counts.get(c.toUpperCase()) ?? 0) + 1);
  if (doc.artboard.background.type === "solid") bump(doc.artboard.background.color);
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "text") bump(n.color);
    if (n.type === "shape" && n.fill?.type === "solid") bump(n.fill.color);
    if (n.type === "shape" && n.stroke) bump(n.stroke.color);
  }
  const palette = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const canonical = new Map<Color, Color>();
  for (const hex of palette) {
    const a = hexToRgb(hex)!;
    let found: Color | null = null;
    for (const kept of canonical.values()) {
      const b = hexToRgb(kept)!;
      if (Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) <= tolerance) {
        found = kept;
        break;
      }
    }
    canonical.set(hex, found ?? hex);
  }
  const mapCol = (c: Color) => canonical.get(c.toUpperCase()) ?? c;
  const cmds: Command[] = [];
  if (doc.artboard.background.type === "solid") {
    const nc = mapCol(doc.artboard.background.color);
    if (nc !== doc.artboard.background.color) cmds.push({ type: "artboard", patch: { background: { type: "solid", color: nc } } });
  }
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "text") {
      const nc = mapCol(n.color);
      if (nc !== n.color) cmds.push({ type: "update", id: n.id, patch: { color: nc } });
    } else if (n.type === "shape") {
      const patch: Partial<ShapeNode> = {};
      if (n.fill?.type === "solid" && mapCol(n.fill.color) !== n.fill.color) patch.fill = { type: "solid", color: mapCol(n.fill.color) };
      if (n.stroke && mapCol(n.stroke.color) !== n.stroke.color) patch.stroke = { ...n.stroke, color: mapCol(n.stroke.color) };
      if (Object.keys(patch).length > 0) cmds.push({ type: "update", id: n.id, patch });
    }
  }
  if (cmds.length === 0) return refuse("No near-duplicate colors to merge.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], "Consolidated similar palette colors.");
}

/** Swaps solid fill color and stroke color across selected shapes. */
export function planSwapFillStroke(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const id of selection) {
    const n = doc.nodes[id];
    if (!n || n.type !== "shape") continue;
    const fillCol = n.fill?.type === "solid" ? n.fill.color : null;
    const strokeCol = n.stroke?.color ?? null;
    if (!fillCol && !strokeCol) continue;
    cmds.push({
      type: "update",
      id,
      patch: {
        fill: strokeCol ? { type: "solid", color: strokeCol } : null,
        stroke: fillCol ? { ...(n.stroke ?? { width: 3 }), color: fillCol } : null,
      },
    });
  }
  if (cmds.length === 0) return refuse("Select shapes with solid fill or stroke.");
  return checked(doc, { type: "batch", commands: cmds }, mode, selection, "Swapped fill and stroke colors.");
}

/** Quantizes gradient angles across selected layers / background to crisp 45-deg increments. */
export function planQuantizeGradientAngles(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const snap45 = (a: number) => Math.round(a / 45) * 45;
  const cmds: Command[] = [];
  for (const id of selection) {
    const n = doc.nodes[id];
    if (n && (n.type === "shape" || n.type === "text") && (n.fill?.type === "linear" || n.fill?.type === "conic")) {
      cmds.push({ type: "update", id, patch: { fill: { ...n.fill, angle: snap45(n.fill.angle) } } });
    }
  }
  if (doc.artboard.background.type === "linear" || doc.artboard.background.type === "conic") {
    cmds.push({ type: "artboard", patch: { background: { ...doc.artboard.background, angle: snap45(doc.artboard.background.angle) } } });
  }
  if (cmds.length === 0) return refuse("No linear or conic gradients found.");
  return checked(doc, { type: "batch", commands: cmds }, mode, selection, "Snapped gradients to 45 deg increments.");
}

/** Flattens linear/radial/conic gradients on selected shapes to their midpoint solid color. */
export function planFlattenGradientFill(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const id of selection) {
    const n = doc.nodes[id];
    if (n?.type === "shape" && n.fill && (n.fill.type === "linear" || n.fill.type === "radial" || n.fill.type === "conic") && n.fill.stops.length >= 2) {
      const solid = mixHexColors(n.fill.stops[0]!.color, n.fill.stops[n.fill.stops.length - 1]!.color, 0.5);
      cmds.push({ type: "update", id, patch: { fill: { type: "solid", color: solid } } });
    }
  }
  if (cmds.length === 0) return refuse("Select shapes with gradient fills.");
  return checked(doc, { type: "batch", commands: cmds }, mode, selection, "Flattened gradient fills to solid color.");
}

/** Generates a dedicated printable Brand Color Specimen page document from palette hexes. */
export function buildColorSpecimenDoc(colors: readonly Color[], title = "Color specimen"): Doc {
  const doc = createEmptyDoc({ id: newNodeId(), kind: "design", title, format: "custom", size: { width: 1200, height: 800 } });
  const list = colors.slice(0, 8);
  const w = Math.round((1100 - Math.max(0, list.length - 1) * 16) / Math.max(1, list.length));
  list.forEach((hex, i) => {
    const x = Math.round(50 + i * (w + 16) + w / 2);
    const card: ShapeNode = {
      id: newNodeId(), type: "shape", name: `Swatch ${hex}`, transform: { x, y: 340, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w, height: 420, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 14 },
      fill: { type: "solid", color: hex }, stroke: { color: "#E4E4E7", width: 1 },
    };
    const lbl: TextNode = {
      id: newNodeId(), type: "text", name: hex, transform: { x, y: 585, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w, height: 32, opacity: 1, visible: true, lock: "free", content: hex,
      font: { family: "JetBrains Mono", weight: 600, style: "normal" }, size: 13, color: "#1D1D1F", align: "center", lineHeight: 1.2, letterSpacing: 0, fit: "shrink", maxChars: null,
    };
    doc.nodes[card.id] = card;
    doc.nodes[lbl.id] = lbl;
    doc.root.push(card.id, lbl.id);
  });
  return doc;
}

/** Shifts all solid document colors toward warmer or cooler hue temperature. */
export function planShiftDocTemperature(doc: Doc, shiftDeg: number, mode: EditMode): Plan {
  const shiftHex = (hex: Color): Color => {
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    const hsl = rgbToHsl(rgb);
    if (hsl.s < 8) return hex;
    return hslToHex({ ...hsl, h: ((hsl.h + shiftDeg) % 360 + 360) % 360 });
  };
  const cmds: Command[] = [];
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "shape" && n.fill?.type === "solid") cmds.push({ type: "update", id: n.id, patch: { fill: { type: "solid", color: shiftHex(n.fill.color) } } });
    if (n.type === "text") cmds.push({ type: "update", id: n.id, patch: { color: shiftHex(n.color) } });
  }
  if (cmds.length === 0) return refuse("No colored layers found.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], "Shifted document color temperature.");
}

export const METALLIC_CONIC_PRESETS: ReadonlyArray<{ id: string; label: string; fill: Fill }> = [
  { id: "chrome", label: "Chrome Ring", fill: { type: "conic", angle: 45, stops: [{ offset: 0, color: "#E4E4E7" }, { offset: 0.25, color: "#FFFFFF" }, { offset: 0.5, color: "#71717A" }, { offset: 0.75, color: "#F4F4F5" }, { offset: 1, color: "#E4E4E7" }] } },
  { id: "brass", label: "Warm Brass", fill: { type: "conic", angle: 30, stops: [{ offset: 0, color: "#D97706" }, { offset: 0.35, color: "#FEF3C7" }, { offset: 0.7, color: "#92400E" }, { offset: 1, color: "#D97706" }] } },
  { id: "obsidian", label: "Obsidian Sheen", fill: { type: "conic", angle: 60, stops: [{ offset: 0, color: "#18181B" }, { offset: 0.4, color: "#52525B" }, { offset: 0.65, color: "#09090B" }, { offset: 1, color: "#18181B" }] } },
];
