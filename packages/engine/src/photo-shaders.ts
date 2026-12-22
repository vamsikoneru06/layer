import { extractPhotoPaletteFromRgba, hexToRgb, rgbToHex, rgbToHsl } from "./color-harmony";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";
import { type Color, type Doc, type Filters, type FrameNode, type NodeId, type Shadow, type TextNode } from "@vash/schema";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Computes gray-world auto-white-balance warmth & tint deltas from raw RGBA pixels. */
export function computeAutoWhiteBalance(rgba: Uint8ClampedArray): { warmth: number; tint: number } {
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3]! < 32) continue;
    rSum += rgba[i]!;
    gSum += rgba[i + 1]!;
    bSum += rgba[i + 2]!;
    count++;
  }
  if (count === 0) return { warmth: 0, tint: 0 };
  const rAvg = rSum / count;
  const gAvg = gSum / count;
  const bAvg = bSum / count;
  const gray = (rAvg + gAvg + bAvg) / 3;
  const warmth = Math.max(-0.6, Math.min(0.6, round2(((bAvg - rAvg) / Math.max(40, gray)) * 0.45)));
  const tint = Math.max(-0.5, Math.min(0.5, round2(((gAvg - (rAvg + bAvg) / 2) / Math.max(40, gray)) * 0.4)));
  return { warmth, tint };
}

/** Computes 2nd/98th percentile black and white levels from raw RGBA luminance histogram. */
export function computeAutoLevelsFromRgba(rgba: Uint8ClampedArray): { black: number; gamma: number; white: number } {
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3]! < 32) continue;
    const lum = Math.min(255, Math.max(0, Math.round(0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!)));
    hist[lum]! += 1;
    total++;
  }
  if (total === 0) return { black: 0, gamma: 1, white: 1 };
  const pLow = Math.max(1, Math.floor(total * 0.02));
  const pHigh = Math.max(1, Math.floor(total * 0.98));
  let acc = 0, lo = 0, hi = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i]!;
    if (acc >= pLow) {
      lo = i;
      break;
    }
  }
  acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i]!;
    if (acc >= pHigh) {
      hi = i;
      break;
    }
  }
  const black = Math.min(0.45, round2(lo / 255));
  const white = Math.max(black + 0.25, Math.min(1, round2(hi / 255)));
  return { black, gamma: 1, white };
}

/** Generates a 9-step light-to-dark tint/shade ramp (100..900) from any hex color. */
export function generateShadeScale(hex: Color): Array<{ step: number; color: Color }> {
  const rgb = hexToRgb(hex) ?? { r: 29, g: 29, b: 31 };
  const steps = [100, 200, 300, 400, 500, 600, 700, 800, 900];
  return steps.map((step, i) => {
    const t = i / 4; // < 1 lighter, > 1 darker
    const r = t <= 1 ? 255 - (255 - rgb.r) * t : rgb.r * (2 - t);
    const g = t <= 1 ? 255 - (255 - rgb.g) * t : rgb.g * (2 - t);
    const b = t <= 1 ? 255 - (255 - rgb.b) * t : rgb.b * (2 - t);
    return { step, color: rgbToHex({ r, g, b }) };
  });
}

/** Converts polar light angle (deg 0..360) and distance (px) into X/Y Shadow offsets. */
export function shadowFromAngle(angleDeg: number, distance: number, blur: number, color: Color = "#00000040"): Shadow {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    color,
    blur: Math.max(0, round2(blur)),
    offsetX: Math.round(Math.cos(rad) * distance),
    offsetY: Math.round(Math.sin(rad) * distance),
  };
}

/** Curated shader/grade effect presets mapped to standard Filters patches. */
export const SHADER_EFFECT_PRESETS: ReadonlyArray<{ id: string; label: string; patch: Partial<Filters> }> = [
  { id: "eight-bit", label: "8-bit Pixel", patch: { pixelate: 18, posterize: 6, chromatic: 0.15 } },
  { id: "vhs-tape", label: "VHS Glitch", patch: { glitch: 0.45, chromatic: 0.35, grain: 0.35, matteLift: 0.18 } },
  { id: "riso-print", label: "Risograph", patch: { halftone: 12, contrast: 0.25, grain: 0.25 } },
  { id: "soft-matte", label: "Matte Film", patch: { matteLift: 0.35, vibrance: 0.2, contrast: -0.1, radialFocus: 0.2 } },
];

/** Slices a single wide photo frame into N equal horizontal carousel panels side-by-side. */
export function planSliceImageCarousel(doc: Doc, selection: readonly NodeId[], panels: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single photo frame.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "frame" || !src.content) return refuse("Select a frame holding a photo.");
  const n = Math.max(2, Math.min(5, Math.round(panels)));
  const pw = round2(src.width / n);
  const gap = 8;
  const startX = src.transform.x - ((n - 1) * (pw + gap)) / 2;
  const cmds: Command[] = [{ type: "delete", id: src.id }];
  const insertAt = Math.max(0, doc.root.indexOf(src.id));
  for (let i = 0; i < n; i++) {
    const offsetShift = (0.5 * (n - 1) - i) * pw;
    const frame: FrameNode = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} slice ${i + 1}`,
      width: pw,
      transform: { ...src.transform, x: round2(startX + i * (pw + gap)) },
      content: { ...src.content, offsetX: round2(src.content.offsetX + offsetShift), scale: Math.max(1, src.content.scale * n * 0.52) },
    };
    cmds.push({ type: "insert", nodes: [frame], parent: null, index: insertAt + i });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], `Split photo into ${n} carousel slices.`);
}

/** Wraps a selected photo frame in an instant-film Polaroid border and editable caption below. */
export function planWrapPolaroid(doc: Doc, selection: readonly NodeId[], caption: string, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a photo frame.");
  const f = doc.nodes[selection[0]!];
  if (!f || f.type !== "frame") return refuse("Select a photo frame.");
  const padSide = Math.max(16, Math.round(f.width * 0.08));
  const padBot = Math.max(44, Math.round(f.height * 0.24));
  const cardId = newNodeId();
  const textId = newNodeId();
  const card = {
    id: cardId,
    type: "shape" as const,
    name: `${f.name} polaroid matte`,
    transform: { x: f.transform.x, y: round2(f.transform.y + (padBot - padSide) / 2), rotation: f.transform.rotation, scaleX: 1, scaleY: 1 },
    width: Math.round(f.width + padSide * 2),
    height: Math.round(f.height + padSide + padBot),
    opacity: 1,
    visible: true,
    lock: "free" as const,
    shadow: { color: "#00000028", blur: 20, offsetX: 0, offsetY: 10 },
    geometry: { kind: "rect" as const, cornerRadius: 4 },
    fill: { type: "solid" as const, color: "#FFFFFF" },
    stroke: { color: "#E5E5EA", width: 1 },
  };
  const label: TextNode = {
    id: textId,
    type: "text",
    name: "Polaroid caption",
    transform: { x: f.transform.x, y: round2(f.transform.y + f.height / 2 + padBot / 2), rotation: f.transform.rotation, scaleX: 1, scaleY: 1 },
    width: Math.round(f.width),
    height: Math.max(24, Math.round(padBot * 0.7)),
    opacity: 1,
    visible: true,
    lock: "free",
    content: caption.trim() || f.name,
    font: { family: "Caveat", weight: 700, style: "normal" },
    size: Math.max(18, Math.round(padBot * 0.45)),
    color: "#1D1D1F",
    align: "center",
    lineHeight: 1.1,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: null,
  };
  const idx = Math.max(0, doc.root.indexOf(f.id));
  return checked(
    doc,
    {
      type: "batch",
      commands: [
        { type: "insert", nodes: [card], parent: null, index: idx },
        { type: "insert", nodes: [label], parent: null, index: doc.root.length + 1 },
      ],
    },
    mode,
    [f.id],
    "Wrapped photo in Polaroid matte.",
  );
}

/** Rotates placed photo contents cyclically across 2+ selected frames in one undo step. */
export function rotateFramePhotos(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const frames = selection.map((id) => doc.nodes[id]).filter((n): n is FrameNode => Boolean(n && n.type === "frame"));
  if (frames.length < 2) return refuse("Select at least 2 frames to cycle photos.");
  const cmds: Command[] = frames.map((f, i) => {
    const prev = frames[(i - 1 + frames.length) % frames.length]!;
    return { type: "update", id: f.id, patch: { content: structuredClone(prev.content) } };
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, frames.map((f) => f.id), "Rotated frame photos.");
}

/** Extracts top colors from RGBA photo data and pushes a cohesive monochrome/accent theme onto the artboard & text. */
export function applyPhotoPaletteToPage(core: EditorCore, rgba: Uint8ClampedArray, _w?: number, _h?: number): boolean {
  const palette = extractPhotoPaletteFromRgba(rgba, 4);
  if (palette.length === 0) return false;
  const darkest = [...palette].sort((a, b) => {
    const la = rgbToHsl(hexToRgb(a) ?? { r: 0, g: 0, b: 0 }).l;
    const lb = rgbToHsl(hexToRgb(b) ?? { r: 0, g: 0, b: 0 }).l;
    return la - lb;
  });
  const bg = palette[0]!;
  const ink = darkest[0]!;
  const cmds: Command[] = [{ type: "artboard", patch: { background: { type: "solid", color: bg } } }];
  const bgLum = rgbToHsl(hexToRgb(bg) ?? { r: 255, g: 255, b: 255 }).l;
  const safeText = bgLum < 50 ? "#FFFFFF" : ink;
  for (const id of core.doc.root) {
    const n = core.doc.nodes[id];
    if (n?.type === "text") cmds.push({ type: "update", id, patch: { color: safeText } });
  }
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Applies a custom decorative scallop stamp border outline shape behind a frame. */
export function planScallopBorder(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a frame or shape.");
  const n = doc.nodes[selection[0]!];
  if (!n) return refuse("Select a layer.");
  const bumps = 28;
  const pts: string[] = [];
  for (let i = 0; i < bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.49 : 0.44;
    pts.push(`${i === 0 ? "M" : "L"}${Math.round((0.5 + Math.cos(a) * r) * 10000) / 10000} ${Math.round((0.5 + Math.sin(a) * r) * 10000) / 10000}`);
  }
  const seal = {
    id: newNodeId(),
    type: "shape" as const,
    name: `${n.name} scallop border`,
    transform: { ...n.transform },
    width: Math.round(n.width + 26),
    height: Math.round(n.height + 26),
    opacity: 1,
    visible: true,
    lock: "free" as const,
    geometry: { kind: "path" as const, d: `${pts.join(" ")} Z` },
    fill: { type: "solid" as const, color: "#FFFFFF" },
    stroke: { color: "#D4D4D8", width: 2 },
  };
  return checked(doc, { type: "insert", nodes: [seal], parent: null, index: Math.max(0, doc.root.indexOf(n.id)) }, mode, [n.id], "Added scallop border backing.");
}
