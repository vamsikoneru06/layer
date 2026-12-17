import type { Color, Doc, NodeId, ShapeNode, TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";
import type { Measure } from "./text";

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface FontPairingPreset {
  id: string;
  label: string;
  headingFamily: string;
  headingWeight: number;
  bodyFamily: string;
  bodyWeight: number;
}

export const FONT_PAIRINGS: readonly FontPairingPreset[] = [
  { id: "editorial", label: "Editorial Serif", headingFamily: "Playfair Display", headingWeight: 700, bodyFamily: "Inter", bodyWeight: 400 },
  { id: "swiss", label: "Swiss Grotesk", headingFamily: "Archivo Black", headingWeight: 400, bodyFamily: "Inter", bodyWeight: 400 },
  { id: "studio", label: "Studio Modern", headingFamily: "Space Grotesk", headingWeight: 700, bodyFamily: "Open Sans", bodyWeight: 400 },
  { id: "mono", label: "Tech Mono", headingFamily: "Space Grotesk", headingWeight: 700, bodyFamily: "JetBrains Mono", bodyWeight: 400 },
  { id: "poster", label: "Bold Impact", headingFamily: "Anton", headingWeight: 400, bodyFamily: "Poppins", bodyWeight: 400 },
];

export const TEXT_HIGHLIGHT_PRESETS = [
  { id: "ink", label: "Ink pill", color: "#1D1D1F", padding: 10, radius: 10 },
  { id: "soft", label: "Soft badge", color: "#E5E5EA", padding: 8, radius: 999 },
  { id: "marker", label: "Marker highlight", color: "#FDE68A", padding: 4, radius: 4 },
  { id: "teal", label: "Teal accent", color: "#CCFBF1", padding: 8, radius: 8 },
] as const;

const SUP_MAP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻" };
const SUB_MAP: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋" };

export const toSuperscript = (text: string): string => [...text].map((ch) => SUP_MAP[ch] ?? ch).join("");
export const toSubscript = (text: string): string => [...text].map((ch) => SUB_MAP[ch] ?? ch).join("");

/** Cleans straight quotes, ellipses and copyright markers into editorial typography. */
export function cleanTypographyPunctuation(text: string): string {
  return text
    .replace(/\.\.\./g, "…")
    .replace(/\(c\)/gi, "©")
    .replace(/\(tm\)/gi, "™")
    .replace(/\(r\)/gi, "®")
    .replace(/(^|[\s(\[])"([^"]*)"/g, "$1“$2”")
    .replace(/(^|[\s(\[])'([^']*)'/g, "$1‘$2’");
}

/** Word/char/reading-time diagnostics for any text block. */
export function textStatistics(content: string): { words: number; chars: number; lines: number; readingSec: number; avgWordLen: number } {
  const wordsArr = content.trim() ? content.trim().split(/\s+/) : [];
  const words = wordsArr.length;
  const totalLetters = wordsArr.reduce((s, w) => s + w.length, 0);
  return {
    words,
    chars: content.length,
    lines: content.split(/\n/).length,
    readingSec: words === 0 ? 0 : Math.max(1, Math.round((words / 200) * 60)),
    avgWordLen: words === 0 ? 0 : Math.round((totalLetters / words) * 10) / 10,
  };
}

/** Balances short multi-word headlines evenly across 2 lines to avoid 1-word orphans. */
export function balanceTextLines(content: string): string {
  const words = content.trim().split(/\s+/).filter(Boolean);
  if (words.length < 3) return content.trim();
  const half = content.length / 2;
  let best = 1;
  let bestDiff = Infinity;
  let len = 0;
  for (let i = 0; i < words.length - 1; i++) {
    len += words[i]!.length + (i > 0 ? 1 : 0);
    const diff = Math.abs(len - half);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i + 1;
    }
  }
  return `${words.slice(0, best).join(" ")}\n${words.slice(best).join(" ")}`;
}

/** Reverses line order in a text block. */
export function reverseTextLines(content: string): string {
  return content.split("\n").reverse().join("\n");
}

/** Formats compact metric numbers cleanly (`12400 -> 12.4K`, `2400000 -> 2.4M`). */
export function formatStatNumber(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n * 100) / 100);
}

/** Creates an editorial magazine drop-cap initial shape/text callout beside the paragraph. */
export function planDropCapStyle(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a text layer.");
  const n = doc.nodes[selection[0]!];
  if (!n || n.type !== "text" || n.content.trim().length < 2) return refuse("Select a text layer with at least 2 characters.");
  const trimmed = n.content.trimStart();
  const capChar = trimmed[0]!.toUpperCase();
  const rest = trimmed.slice(1).trimStart();
  const capNode: TextNode = {
    id: newNodeId(),
    type: "text",
    name: `${n.name} drop cap`,
    transform: {
      x: round2(n.transform.x - n.width / 2 + n.size * 1.15),
      y: round2(n.transform.y - n.height / 2 + n.size * 1.15),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    },
    width: Math.max(40, Math.round(n.size * 2.2)),
    height: Math.max(48, Math.round(n.size * 2.4)),
    opacity: 1,
    visible: true,
    lock: "free",
    content: capChar,
    font: { family: "Playfair Display", weight: 700, style: "normal" },
    size: Math.round(n.size * 2.2),
    color: n.color,
    align: "center",
    lineHeight: 1,
    letterSpacing: 0,
    fit: "none",
    maxChars: null,
  };
  return checked(
    doc,
    {
      type: "batch",
      commands: [
        { type: "update", id: n.id, patch: { content: rest } },
        { type: "insert", nodes: [capNode], parent: null, index: doc.root.length },
      ],
    },
    mode,
    [n.id],
    "Created editorial drop-cap.",
  );
}

/** Splits one long text block into 2 or 3 balanced side-by-side column layers. */
export function planSplitTextColumns(doc: Doc, selection: readonly NodeId[], cols: 2 | 3, gutter: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select one multi-word text layer.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "text") return refuse("Select a text layer.");
  const words = src.content.trim().split(/\s+/).filter(Boolean);
  if (words.length < cols) return refuse(`Text needs at least ${cols} words to split.`);
  const perCol = Math.ceil(words.length / cols);
  const colW = round2((src.width - gutter * (cols - 1)) / cols);
  const leftEdge = src.transform.x - src.width / 2;
  const cmds: Command[] = [{ type: "delete", id: src.id }];
  const insertAt = Math.max(0, doc.root.indexOf(src.id));
  for (let i = 0; i < cols; i++) {
    const chunk = words.slice(i * perCol, (i + 1) * perCol).join(" ");
    const node: TextNode = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} col ${i + 1}`,
      width: colW,
      transform: { ...src.transform, x: round2(leftEdge + i * (colW + gutter) + colW / 2) },
      content: chunk,
    };
    cmds.push({ type: "insert", nodes: [node], parent: null, index: insertAt + i });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], `Split text into ${cols} columns.`);
}

/** Cascades lines of text into diagonally staggered individual text layers. */
export function planCascadeTextLayers(doc: Doc, selection: readonly NodeId[], dx: number, dy: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select one text layer.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "text") return refuse("Select a text layer.");
  const lines = src.content.split(/\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return refuse("Add line breaks to cascade lines.");
  const cmds: Command[] = [{ type: "delete", id: src.id }];
  const baseIdx = Math.max(0, doc.root.indexOf(src.id));
  const rowH = Math.round(src.size * src.lineHeight * 1.15);
  lines.forEach((line, i) => {
    const node: TextNode = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} ${i + 1}`,
      height: Math.max(24, rowH),
      transform: { ...src.transform, x: round2(src.transform.x + i * dx), y: round2(src.transform.y - ((lines.length - 1) * dy) / 2 + i * dy) },
      content: line,
    };
    cmds.push({ type: "insert", nodes: [node], parent: null, index: baseIdx + i });
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], `Cascaded ${lines.length} text lines.`);
}

/** Tight-trims the vertical bounding box height of a text node to match its actual wrapped lines. */
export function planTrimTextHeight(doc: Doc, selection: readonly NodeId[], measure: Measure, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select one text layer.");
  const n = doc.nodes[selection[0]!];
  if (!n || n.type !== "text") return refuse("Select a text layer.");
  const lineH = Math.max(12, n.size * n.lineHeight);
  const paras = n.content.split("\n");
  let estLines = 0;
  for (const p of paras) {
    const w = measure(p || " ", n.font, n.size);
    estLines += Math.max(1, Math.ceil(w / Math.max(20, n.width)));
  }
  const gaps = Math.max(0, paras.length - 1) * (n.paraGap ?? 0);
  const nextH = Math.max(Math.round(n.size * 1.2), Math.round(estLines * lineH + gaps + 8));
  return checked(doc, { type: "update", id: n.id, patch: { height: nextH } }, mode, [n.id], "Trimmed text box height.");
}

/** Applies a heading/body font pairing preset across every text layer on the active page. */
export function applyFontPairing(doc: Doc, pairingId: string, mode: EditMode): Plan {
  const pairing = FONT_PAIRINGS.find((p) => p.id === pairingId);
  if (!pairing) return refuse("Unknown font pairing.");
  const texts = Object.values(doc.nodes).filter((n): n is TextNode => n.type === "text");
  if (texts.length === 0) return refuse("Add text layers first.");
  const sorted = [...texts].sort((a, b) => b.size - a.size);
  const cutoff = sorted[Math.max(0, Math.floor(sorted.length / 3))]?.size ?? 32;
  const cmds: Command[] = texts.map((n) => ({
    type: "update",
    id: n.id,
    patch: {
      font: n.size >= cutoff
        ? { family: pairing.headingFamily, weight: pairing.headingWeight, style: "normal" }
        : { family: pairing.bodyFamily, weight: pairing.bodyWeight, style: "normal" },
    },
  }));
  return checked(doc, { type: "batch", commands: cmds }, mode, texts.map((t) => t.id), `Applied ${pairing.label} pairing.`);
}

/** Inserts an editable circular typographic stamp/badge lockup onto the canvas. */
export function insertCircularBadgeText(core: EditorCore, topText = "VASH STUDIO", bottomText = "DESIGN SYSTEM", color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const side = Math.round(Math.min(width, height) * 0.34);
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const ring: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: "Badge outer ring",
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: side,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "ellipse" },
    fill: null,
    stroke: { color, width: 3 },
  };
  const top: TextNode = {
    id: newNodeId(),
    type: "text",
    name: "Badge top arc",
    transform: { x: cx, y: cy - Math.round(side * 0.16), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(side * 0.8),
    height: Math.round(side * 0.25),
    opacity: 1,
    visible: true,
    lock: "free",
    content: topText,
    font: { family: "Space Grotesk", weight: 700, style: "normal" },
    size: Math.max(14, Math.round(side * 0.11)),
    color,
    align: "center",
    lineHeight: 1.1,
    letterSpacing: 3,
    fit: "shrink",
    maxChars: null,
    curve: 55,
  };
  const bot: TextNode = {
    ...structuredClone(top),
    id: newNodeId(),
    name: "Badge bottom arc",
    transform: { x: cx, y: cy + Math.round(side * 0.18), rotation: 0, scaleX: 1, scaleY: 1 },
    content: bottomText,
    curve: -55,
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [ring], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [top], parent: null, index: core.doc.root.length + 1 },
      { type: "insert", nodes: [bot], parent: null, index: core.doc.root.length + 2 },
    ],
  }) && (addOnTop !== undefined);
}

/** Collects font families currently used across text, chart, and table layers on the page. */
export function collectDocFontUsage(doc: Doc): Array<{ family: string; count: number }> {
  const map = new Map<string, number>();
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "text" || n.type === "chart" || n.type === "table") {
      map.set(n.font.family, (map.get(n.font.family) ?? 0) + 1);
    }
  }
  return [...map.entries()].map(([family, count]) => ({ family, count })).sort((a, b) => b.count - a.count);
}
