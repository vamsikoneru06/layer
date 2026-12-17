import { createEmptyDoc, type Color, type Doc, type Node, type NodeId } from "@vash/schema";
import { contrastRatio, rgbToHsl, hexToRgb } from "./color-harmony";
import { newNodeId } from "./insert";
import { resizeDoc } from "./resize-doc";
import { auditDesign } from "./audit";

const round2 = (n: number) => Math.round(n * 100) / 100;

export const APP_ICON_SIZES = [16, 32, 48, 180, 192, 512] as const;

export const ARTBOARD_PRESET_GROUPS = [
  {
    group: "Social",
    items: [
      { label: "IG Square", width: 1080, height: 1080 },
      { label: "IG Portrait", width: 1080, height: 1350 },
      { label: "Story / Reel", width: 1080, height: 1920 },
      { label: "YouTube Thumb", width: 1280, height: 720 },
    ],
  },
  {
    group: "Print",
    items: [
      { label: "A4 Print (150dpi)", width: 1240, height: 1754 },
      { label: "US Letter", width: 1275, height: 1650 },
      { label: "Poster 3:4", width: 1500, height: 2000 },
      { label: "Business Card", width: 1050, height: 600 },
    ],
  },
  {
    group: "UI & Decks",
    items: [
      { label: "Presentation 16:9", width: 1920, height: 1080 },
      { label: "Phone Frame", width: 390, height: 844 },
      { label: "Desktop Web", width: 1440, height: 900 },
      { label: "OG Social Card", width: 1200, height: 630 },
    ],
  },
] as const;

/** Flips artboard orientation (`Width <-> Height`) using smart document resize. */
export function swapArtboardOrientation(doc: Doc): Doc {
  const { width, height } = doc.artboard;
  return resizeDoc(doc, { format: "custom", width: height, height: width }).doc;
}

/** Composes a printable multi-slot contact sheet document summarizing all pages cleanly. */
export function buildContactSheetDoc(pages: readonly Doc[], title = "Contact sheet"): Doc {
  const cols = pages.length <= 2 ? 2 : pages.length <= 6 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(pages.length / cols));
  const out = createEmptyDoc({
    id: newNodeId(),
    kind: "design",
    title,
    format: "custom",
    size: { width: 1400, height: Math.max(800, 120 + rows * 340) },
  });
  const pad = 48;
  const gap = 24;
  const cellW = Math.round((1400 - pad * 2 - gap * (cols - 1)) / cols);
  pages.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const scale = Math.min((cellW - 16) / p.artboard.width, 260 / p.artboard.height);
    const w = Math.round(p.artboard.width * scale);
    const h = Math.round(p.artboard.height * scale);
    const cx = Math.round(pad + col * (cellW + gap) + cellW / 2);
    const cy = Math.round(pad + row * 330 + 150);
    const cardId = newNodeId();
    out.nodes[cardId] = {
      id: cardId,
      type: "shape",
      name: p.meta.title || `Page ${idx + 1}`,
      transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w,
      height: h,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 6 },
      fill: p.artboard.background.type === "solid" ? { type: "solid", color: p.artboard.background.color } : { type: "solid", color: "#F4F4F5" },
      stroke: { color: "#D4D4D8", width: 1.5 },
    };
    const labelId = newNodeId();
    out.nodes[labelId] = {
      id: labelId,
      type: "text",
      name: `Label ${idx + 1}`,
      transform: { x: cx, y: cy + Math.round(h / 2) + 22, rotation: 0, scaleX: 1, scaleY: 1 },
      width: cellW,
      height: 24,
      opacity: 1,
      visible: true,
      lock: "free",
      content: `${idx + 1}. ${p.meta.title || "Untitled"}`,
      font: { family: "Inter", weight: 500, style: "normal" },
      size: 13,
      color: "#1D1D1F",
      align: "center",
      lineHeight: 1.2,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    };
    out.root.push(cardId, labelId);
  });
  return out;
}

/** Builds a technical preflight report summarizing ink gamut, resolution, fonts & layer stats. */
export function printPreflightSummary(doc: Doc): {
  dimensions: string;
  layerCount: number;
  lowDpiCount: number;
  neonCount: number;
  contrastCount: number;
  fonts: string[];
} {
  const issues = auditDesign(doc);
  const fontSet = new Set<string>();
  for (const n of Object.values(doc.nodes)) {
    if ("font" in n && n.font?.family) fontSet.add(n.font.family);
  }
  return {
    dimensions: `${doc.artboard.width} x ${doc.artboard.height} px`,
    layerCount: doc.root.length,
    lowDpiCount: issues.filter((i) => i.id.startsWith("low-dpi:")).length,
    neonCount: issues.filter((i) => i.id.startsWith("cmyk-gamut:")).length,
    contrastCount: issues.filter((i) => i.id.startsWith("contrast:")).length,
    fonts: [...fontSet].sort(),
  };
}

/** Computes pairwise WCAG AA/AAA compliance across a palette of colors. */
export function wcagColorMatrix(colors: readonly Color[]): Array<{ fg: Color; bg: Color; ratio: number; aa: boolean; aaa: boolean }> {
  const out: Array<{ fg: Color; bg: Color; ratio: number; aa: boolean; aaa: boolean }> = [];
  for (const fg of colors) {
    for (const bg of colors) {
      if (fg.toUpperCase() === bg.toUpperCase()) continue;
      const ratio = round2(contrastRatio(fg, bg));
      out.push({ fg, bg, ratio, aa: ratio >= 4.5, aaa: ratio >= 7 });
    }
  }
  return out;
}

/** Exports document colors cleanly as CSS custom properties (`:root { ... }`). */
export function exportCssDesignTokens(colors: readonly Color[], fonts: readonly string[]): string {
  const lines = [":root {"];
  colors.forEach((c, i) => lines.push(`  --vash-color-${i + 1}: ${c};`));
  if (fonts[0]) lines.push(`  --vash-font-heading: "${fonts[0]}", sans-serif;`);
  if (fonts[1]) lines.push(`  --vash-font-body: "${fonts[1]}", sans-serif;`);
  lines.push("}");
  return lines.join("\n");
}

/** Rounds long floating point numbers inside serialized SVG markup for smaller downloadable files. */
export function optimizeSvgMarkup(svg: string): string {
  return svg
    .replace(/(\d+\.\d{2})\d+/g, "$1")
    .replace(/>\s+</g, "><")
    .trim();
}

/** Formats custom export filenames supporting `{title}`, `{width}`, `{height}`, `{scale}`, `{date}`. */
export function formatExportTemplate(template: string, info: { title: string; width: number; height: number; scale: number }): string {
  const slug = info.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";
  const date = new Date().toISOString().slice(0, 10);
  return (template || "{title}")
    .replace(/\{title\}/g, slug)
    .replace(/\{width\}/g, String(Math.round(info.width)))
    .replace(/\{height\}/g, String(Math.round(info.height)))
    .replace(/\{scale\}/g, String(info.scale))
    .replace(/\{date\}/g, date);
}

/** Creates a standalone temporary Doc containing ONLY selected layers tightly bounded for selection export. */
export function sliceDocToSelection(doc: Doc, selection: readonly NodeId[]): Doc | null {
  if (selection.length === 0) return null;
  const clone = structuredClone(doc);
  const keep = new Set<NodeId>();
  const addTree = (id: NodeId) => {
    keep.add(id);
    const n = clone.nodes[id];
    if (n?.type === "group") n.children.forEach(addTree);
  };
  for (const id of selection) if (clone.nodes[id]) addTree(id);
  clone.root = clone.root.filter((id) => keep.has(id));
  for (const id of Object.keys(clone.nodes)) {
    if (!keep.has(id)) delete clone.nodes[id];
  }
  return clone.root.length > 0 ? clone : null;
}

/** Simulates rough luminance perception distance to verify palette color-blind safety. */
export function checkPaletteCvdSafety(colors: readonly Color[]): { safe: boolean; conflicts: number } {
  let conflicts = 0;
  for (let i = 0; i < colors.length; i++) {
    for (let j = i + 1; j < colors.length; j++) {
      const a = rgbToHsl(hexToRgb(colors[i]!) ?? { r: 0, g: 0, b: 0 });
      const b = rgbToHsl(hexToRgb(colors[j]!) ?? { r: 0, g: 0, b: 0 });
      if (Math.abs(a.l - b.l) < 8 && Math.abs(a.s - b.s) < 12) conflicts++;
    }
  }
  return { safe: conflicts === 0, conflicts };
}

export function nodeCssSnippet(n: Node): string {
  const rad = n.type === "shape" && n.geometry.kind === "rect" ? `border-radius: ${n.geometry.cornerRadius}px; ` : n.type === "shape" && n.geometry.kind === "ellipse" ? "border-radius: 9999px; " : "";
  const bg = n.type === "shape" && n.fill?.type === "solid" ? `background: ${n.fill.color}; ` : n.type === "text" ? `color: ${n.color}; font-size: ${Math.round(n.size)}px; ` : "";
  return `width: ${Math.round(n.width)}px; height: ${Math.round(n.height)}px; opacity: ${n.opacity}; ${rad}${bg}`.trim();
}
