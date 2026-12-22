import { defaultFilters, type Doc, type Filters, type FrameNode, type NodeId, type Shadow } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

export const ELEVATION_LEVELS: ReadonlyArray<{ level: number; label: string; shadow: Shadow | null }> = [
  { level: 0, label: "Flat (0)", shadow: null },
  { level: 1, label: "Subtle (1)", shadow: { color: "#0000001A", blur: 6, offsetX: 0, offsetY: 2 } },
  { level: 2, label: "Card (2)", shadow: { color: "#00000024", blur: 14, offsetX: 0, offsetY: 6 } },
  { level: 3, label: "Raised (3)", shadow: { color: "#0000002E", blur: 24, offsetX: 0, offsetY: 12 } },
  { level: 4, label: "Modal (4)", shadow: { color: "#00000038", blur: 40, offsetX: 0, offsetY: 20 } },
];

export const EDITORIAL_DUOTONES: ReadonlyArray<{ id: string; label: string; dark: string; light: string }> = [
  { id: "cobalt", label: "Cobalt & Cream", dark: "#1E3A8A", light: "#FEF3C7" },
  { id: "espresso", label: "Espresso & Sand", dark: "#292524", light: "#E7E5E4" },
  { id: "sage", label: "Pine & Mist", dark: "#14532D", light: "#ECFDF5" },
  { id: "crimson", label: "Crimson & Paper", dark: "#7F1D1D", light: "#FEE2E2" },
  { id: "noir", label: "Ink & Silver", dark: "#09090B", light: "#F4F4F5" },
  { id: "teal", label: "Teal & Pearl", dark: "#134E4A", light: "#F0FDFA" },
];

export const PRO_LOOK_PATCHES: Record<string, Partial<Filters>> = {
  "cross-process": { contrast: 0.25, warmth: -0.15, tint: 0.25, splitTone: { highlights: "#FDE047", shadows: "#0F766E", balance: 0 } },
  "bleach-bypass": { saturation: -0.45, contrast: 0.48, sharpen: 0.3, shadows: -0.2 },
  "golden-hour": { warmth: 0.38, highlights: 0.22, vibrance: 0.28, matteLift: 0.1 },
  "chiaroscuro": { saturation: -1, contrast: 0.55, shadows: -0.35, vignette: 0.55, radialFocus: 0.45 },
  "high-key": { brightness: 0.25, highlights: 0.3, shadows: 0.35, contrast: -0.15, saturation: -0.1 },
  "newsprint": { halftone: 10, saturation: -1, contrast: 0.35, grain: 0.3 },
};

/** Estimates edge contrast / sharpness energy (`0..100`) from an RGBA thumbnail using horizontal/vertical differences. */
export function scoreRgbaSharpness(rgba: Uint8ClampedArray, w: number, h: number): number {
  if (w < 3 || h < 3 || rgba.length < w * h * 4) return 0;
  let energy = 0;
  let count = 0;
  const lumAt = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    return 0.2126 * rgba[idx]! + 0.7152 * rgba[idx + 1]! + 0.0722 * rgba[idx + 2]!;
  };
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const lap = Math.abs(4 * lumAt(x, y) - lumAt(x - 1, y) - lumAt(x + 1, y) - lumAt(x, y - 1) - lumAt(x, y + 1));
      energy += lap;
      count++;
    }
  }
  return Math.min(100, Math.round((energy / Math.max(1, count)) * 2.2));
}

/** Inserts paired 2-frame diptych or 3-frame triptych photo placeholders with crisp gutters. */
export function insertPhotoGalleryStrip(core: EditorCore, count: 2 | 3, gutter = 16): boolean {
  const { width, height } = core.doc.artboard;
  const margin = 48;
  const usableW = width - margin * 2 - gutter * (count - 1);
  const fw = Math.round(usableW / count);
  const fh = Math.round(height * 0.52);
  const cy = Math.round(height / 2);
  const cmds: Command[] = Array.from({ length: count }, (_, i) => {
    const frame: FrameNode = {
      id: newNodeId(), type: "frame", name: `Gallery slot ${i + 1}`,
      transform: { x: Math.round(margin + i * (fw + gutter) + fw / 2), y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: fw, height: fh, opacity: 1, visible: true, lock: "free", shape: { kind: "rect", cornerRadius: 8 },
      content: null, filters: defaultFilters(), placeholder: true,
    };
    return { type: "insert", nodes: [frame], parent: null, index: core.doc.root.length + i };
  });
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Slices a placed photo frame into an `R x C` tile mosaic wall cleanly preserving crop offsets. */
export function planSlicePhotoGrid(doc: Doc, selection: readonly NodeId[], cols: number, rows: number, gap: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single photo frame.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "frame" || !src.content) return refuse("Place a photo inside the frame first.");
  const tw = r2((src.width - gap * (cols - 1)) / cols);
  const th = r2((src.height - gap * (rows - 1)) / rows);
  const left = src.transform.x - src.width / 2;
  const top = src.transform.y - src.height / 2;
  const cmds: Command[] = [{ type: "delete", id: src.id }];
  const idx = Math.max(0, doc.root.indexOf(src.id));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const f: FrameNode = {
        ...structuredClone(src),
        id: newNodeId(),
        name: `${src.name} (${r + 1},${c + 1})`,
        width: tw,
        height: th,
        transform: { ...src.transform, x: r2(left + c * (tw + gap) + tw / 2), y: r2(top + r * (th + gap) + th / 2) },
        content: {
          ...src.content,
          offsetX: r2(src.content.offsetX + (0.5 * (cols - 1) - c) * tw),
          offsetY: r2(src.content.offsetY + (0.5 * (rows - 1) - r) * th),
          scale: Math.max(1, src.content.scale * Math.max(cols, rows) * 0.55),
        },
      };
      cmds.push({ type: "insert", nodes: [f], parent: null, index: idx + cmds.length - 1 });
    }
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], `Sliced photo into ${cols}x${rows} mosaic.`);
}

/** Syncs the filter & grade settings from the first selected frame across all other selected frames. */
export function planSyncFiltersFromKey(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const frames = selection.map((id) => doc.nodes[id]).filter((n): n is FrameNode => Boolean(n && n.type === "frame"));
  if (frames.length < 2) return refuse("Select at least 2 photo frames.");
  const srcFilters = structuredClone(frames[0]!.filters);
  const cmds: Command[] = frames.slice(1).map((f) => ({ type: "update", id: f.id, patch: { filters: structuredClone(srcFilters) } }));
  return checked(doc, { type: "batch", commands: cmds }, mode, frames.map((f) => f.id), "Synced photo grade across frames.");
}

/** Resets filters across all frames on the active page cleanly. */
export function planResetAllFrameFilters(doc: Doc, mode: EditMode): Plan {
  const frames = Object.values(doc.nodes).filter((n): n is FrameNode => n.type === "frame");
  if (frames.length === 0) return refuse("No photo frames on this page.");
  const clean = defaultFilters();
  return checked(doc, { type: "batch", commands: frames.map((f) => ({ type: "update", id: f.id, patch: { filters: { ...clean } } })) }, mode, frames.map((f) => f.id), "Reset filters across all frames.");
}

/** Flags frames whose placed photo aspect ratio differs drastically from container (>1.8× crop stretch risk). */
export function auditPhotoAspectDistortion(doc: Doc): Array<{ nodeId: NodeId; name: string; factor: number }> {
  const hits: Array<{ nodeId: NodeId; name: string; factor: number }> = [];
  for (const n of Object.values(doc.nodes)) {
    if (n.type !== "frame" || !n.content) continue;
    const asset = doc.assets[n.content.assetId];
    if (!asset || !("width" in asset) || asset.height <= 0) continue;
    const aRatio = asset.width / asset.height;
    const fRatio = n.width / Math.max(1, n.height);
    const factor = Math.max(aRatio / fRatio, fRatio / aRatio);
    if (factor >= 1.8) hits.push({ nodeId: n.id, name: n.name, factor: r2(factor) });
  }
  return hits;
}
