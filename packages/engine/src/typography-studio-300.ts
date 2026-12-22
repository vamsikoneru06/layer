import type { Doc, NodeId, ShapeNode, TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

export type DevCaseKind = "snake" | "kebab" | "camel" | "constant" | "alternating";

/** Converts text strings to developer/editorial casing styles cleanly. */
export function transformDevCase(text: string, kind: DevCaseKind): string {
  const words = text.trim().replace(/([a-z])([A-Z])/g, "$1 $2").split(/[\s_-]+/).filter(Boolean);
  if (kind === "snake") return words.map((w) => w.toLowerCase()).join("_");
  if (kind === "kebab") return words.map((w) => w.toLowerCase()).join("-");
  if (kind === "constant") return words.map((w) => w.toUpperCase()).join("_");
  if (kind === "camel") return words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase())).join("");
  return [...text].map((ch, i) => (i % 2 === 0 ? ch.toLowerCase() : ch.toUpperCase())).join("");
}

/** Replaces ASCII fractions (`1/2`, `1/4`, `3/4`) and dimension `x` (`10x20`) with typographic symbols. */
export function beautifyFractions(text: string): string {
  return text
    .replace(/\b1\/2\b/g, "½")
    .replace(/\b1\/4\b/g, "¼")
    .replace(/\b3\/4\b/g, "¾")
    .replace(/(\d+)\s*[xX]\s*(\d+)/g, "$1×$2");
}

/** Estimates readability level (grade label & syllable rate) for copy QA. */
export function textReadabilityReport(text: string): { grade: "Easy" | "Standard" | "Dense"; avgWordsPerSentence: number } {
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const words = text.trim().split(/\s+/).filter(Boolean);
  const avg = sentences.length > 0 ? words.length / sentences.length : words.length;
  const grade = avg <= 12 ? "Easy" : avg <= 22 ? "Standard" : "Dense";
  return { grade, avgWordsPerSentence: Math.round(avg * 10) / 10 };
}

/** Suggests safe typographic line-height for Latin vs Devanagari/Telugu/CJK copy. */
export function recommendLineHeightForScript(text: string): number {
  if (/\p{Script=Devanagari}|\p{Script=Telugu}|\p{Script=Han}/u.test(text)) return 1.55;
  return text.length > 80 ? 1.45 : 1.15;
}

/** Inserts a cohesive Editorial Kicker + Large Headline + Subtitle triple typography stack. */
export function insertEditorialStack(core: EditorCore, kicker = "ISSUE 09", headline = "Clean Typography Systems", sub = "Built for teams that care about craft."): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const w = Math.round(width * 0.78);
  const kNode: TextNode = {
    id: newNodeId(), type: "text", name: "Kicker", transform: { x: cx, y: cy - 86, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w, height: 26, opacity: 0.7, visible: true, lock: "free", content: kicker,
    font: { family: "Inter", weight: 600, style: "normal" }, size: 13, color: "#1D1D1F",
    align: "center", lineHeight: 1.2, letterSpacing: 4, fit: "shrink", maxChars: null, transformCase: "uppercase",
  };
  const hNode: TextNode = {
    id: newNodeId(), type: "text", name: "Display Headline", transform: { x: cx, y: cy - 16, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w, height: 96, opacity: 1, visible: true, lock: "free", content: headline,
    font: { family: "Playfair Display", weight: 700, style: "normal" }, size: Math.round(Math.min(width, height) * 0.068), color: "#1D1D1F",
    align: "center", lineHeight: 1.05, letterSpacing: -1, fit: "shrink", maxChars: null,
  };
  const sNode: TextNode = {
    id: newNodeId(), type: "text", name: "Subtitle", transform: { x: cx, y: cy + 64, rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(w * 0.8), height: 48, opacity: 0.8, visible: true, lock: "free", content: sub,
    font: { family: "Inter", weight: 400, style: "normal" }, size: 18, color: "#52525B",
    align: "center", lineHeight: 1.4, letterSpacing: 0, fit: "shrink", maxChars: null,
  };
  return core.dispatch({
    type: "batch",
    commands: [kNode, hNode, sNode].map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: core.doc.root.length + i })),
  });
}

/** Inserts an accented Pull-Quote block with left vertical bar + editorial serif quote. */
export function insertPullQuoteBlock(core: EditorCore, quote = "Simplicity is about subtracting the obvious and adding the meaningful."): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const w = Math.round(width * 0.7);
  const bar: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Quote accent bar", transform: { x: cx - w / 2, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 6, height: 110, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 3 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
  };
  const txt: TextNode = {
    id: newNodeId(), type: "text", name: "Pull quote", transform: { x: cx + 16, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 24, height: 110, opacity: 1, visible: true, lock: "free", content: `“${quote}”`,
    font: { family: "Lora", weight: 500, style: "italic" }, size: 22, color: "#1D1D1F",
    align: "left", lineHeight: 1.35, letterSpacing: 0, fit: "shrink", maxChars: null,
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [bar], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [txt], parent: null, index: core.doc.root.length + 1 },
    ],
  });
}

/** Inserts a diagonal watermark stamp text layer across center canvas. */
export function insertDraftWatermark(core: EditorCore, label = "DRAFT"): boolean {
  const { width, height } = core.doc.artboard;
  const mark: TextNode = {
    id: newNodeId(), type: "text", name: "Draft watermark",
    transform: { x: Math.round(width / 2), y: Math.round(height / 2), rotation: -28, scaleX: 1, scaleY: 1 },
    width: Math.round(width * 0.7), height: Math.round(height * 0.2), opacity: 0.14, visible: true, lock: "free",
    content: label, font: { family: "Archivo Black", weight: 400, style: "normal" },
    size: Math.round(Math.min(width, height) * 0.16), color: "#1D1D1F", align: "center", lineHeight: 1, letterSpacing: 8, fit: "shrink", maxChars: null,
  };
  return core.dispatch({ type: "insert", nodes: [mark], parent: null, index: core.doc.root.length });
}

/** Splits multi-paragraph text (`\n\n`) into stacked individual vertical text layers. */
export function planSplitParagraphs(doc: Doc, selection: readonly NodeId[], gapPx: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a text layer.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "text") return refuse("Select a text layer.");
  const paras = src.content.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  if (paras.length < 2) return refuse("Use blank lines between paragraphs first.");
  const cmds: Command[] = [{ type: "delete", id: src.id }];
  const baseIdx = Math.max(0, doc.root.indexOf(src.id));
  const eachH = Math.max(32, Math.round((src.height - gapPx * (paras.length - 1)) / paras.length));
  const topY = src.transform.y - src.height / 2;
  paras.forEach((p, i) => {
    const node: TextNode = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} p${i + 1}`,
      height: eachH,
      transform: { ...src.transform, y: r2(topY + i * (eachH + gapPx) + eachH / 2) },
      content: p,
    };
    cmds.push({ type: "insert", nodes: [node], parent: null, index: baseIdx + i });
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], `Split into ${paras.length} paragraphs.`);
}

/** Merges multiple selected text layers top-to-bottom into one combined text block. */
export function planMergeTextNodes(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const items = selection
    .map((id) => doc.nodes[id])
    .filter((n): n is TextNode => Boolean(n && n.type === "text"))
    .sort((a, b) => a.transform.y - b.transform.y);
  if (items.length < 2) return refuse("Select at least 2 text layers to merge.");
  const first = items[0]!;
  const combined = items.map((t) => t.content).join("\n\n").slice(0, 5000);
  const cmds: Command[] = [
    { type: "update", id: first.id, patch: { content: combined, height: Math.min(2000, Math.round(items.reduce((s, t) => s + t.height, 0))) } },
    ...items.slice(1).map((t): Command => ({ type: "delete", id: t.id })),
  ];
  return checked(doc, { type: "batch", commands: cmds }, mode, [first.id], `Merged ${items.length} text layers.`);
}

/** Applies a 1.618 Golden Ratio typographic hierarchy scale across selected text layers (largest -> smallest). */
export function planScaleHierarchy(doc: Doc, selection: readonly NodeId[], baseBodySize = 18, mode: EditMode): Plan {
  const items = selection
    .map((id) => doc.nodes[id])
    .filter((n): n is TextNode => Boolean(n && n.type === "text"))
    .sort((a, b) => a.transform.y - b.transform.y);
  if (items.length < 2) return refuse("Select at least 2 text layers.");
  const phi = 1.618;
  const cmds: Command[] = items.map((n, i) => {
    const power = items.length - 1 - i;
    const size = Math.min(400, Math.max(10, Math.round(baseBodySize * Math.pow(phi, Math.min(2.5, power)))));
    return { type: "update", id: n.id, patch: { size } };
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, items.map((i) => i.id), "Scaled typographic hierarchy.");
}

/** Auto-tightens display uppercase letter tracking neatly. */
export function planTightenDisplayTracking(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const items = selection.map((id) => doc.nodes[id]).filter((n): n is TextNode => Boolean(n && n.type === "text"));
  if (items.length === 0) return refuse("Select text layers first.");
  const cmds: Command[] = items.map((n) => ({
    type: "update",
    id: n.id,
    patch: { letterSpacing: n.size >= 40 ? -1.5 : n.transformCase === "uppercase" ? 3.5 : 0 },
  }));
  return checked(doc, { type: "batch", commands: cmds }, mode, items.map((i) => i.id), "Adjusted optical letter tracking.");
}

/** Rewrites headline text cleanly into one of 5 proven hook patterns. */
export function formatHookVariant(topic: string, pattern: "how-to" | "listicle" | "question" | "stat" | "contrast"): string {
  const clean = topic.trim() || "Design Systems";
  if (pattern === "how-to") return `How to master ${clean} cleanly`;
  if (pattern === "listicle") return `5 principles behind better ${clean}`;
  if (pattern === "question") return `What makes ${clean} stand out?`;
  if (pattern === "stat") return `Why 90% of ${clean} misses the mark`;
  return `Less clutter, stronger ${clean}`;
}
