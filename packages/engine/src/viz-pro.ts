import type { ChartNode, Color, Doc, NodeId, ShapeNode, TableNode, TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const round2 = (n: number) => Math.round(n * 100) / 100;

export const CHART_PALETTES = [
  { id: "monochrome", label: "Monochrome", colors: ["#1D1D1F", "#52525B", "#A1A1AA", "#D4D4D8"] },
  { id: "editorial", label: "Editorial", colors: ["#1D1D1F", "#DC2626", "#D97706", "#0F766E"] },
  { id: "ocean", label: "Ocean", colors: ["#0F172A", "#0284C7", "#0EA5E9", "#7DD3FC"] },
  { id: "forest", label: "Forest", colors: ["#14532D", "#15803D", "#22C55E", "#86EFAC"] },
] as const;

/** Inserts a multi-axis SVG radar/spider plot shape normalized in `0..1` unit box. */
export function insertRadarShapeChart(core: EditorCore, values = [88, 74, 92, 68, 82], color: Color = "#0284C7"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const side = Math.round(Math.min(width, height) * 0.42);
  const n = Math.max(3, values.length);
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  const gridPts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    gridPts.push(`${i === 0 ? "M" : "L"}${r4(0.5 + Math.cos(a) * 0.46)} ${r4(0.5 + Math.sin(a) * 0.46)}`);
  }
  const polyPts = values.map((v, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const r = (Math.max(10, Math.min(100, v)) / 100) * 0.46;
    return `${i === 0 ? "M" : "L"}${r4(0.5 + Math.cos(a) * r)} ${r4(0.5 + Math.sin(a) * r)}`;
  });
  const web: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: "Radar web",
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: side,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: `${gridPts.join(" ")} Z` },
    fill: { type: "solid", color: "#F4F4F5" },
    stroke: { color: "#A1A1AA", width: 2 },
  };
  const dataShape: ShapeNode = {
    ...structuredClone(web),
    id: newNodeId(),
    name: "Radar polygon",
    opacity: 0.72,
    geometry: { kind: "path", d: `${polyPts.join(" ")} Z` },
    fill: { type: "solid", color },
    stroke: { color, width: 3 },
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [web], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [dataShape], parent: null, index: core.doc.root.length + 1 },
    ],
  });
}

/** Inserts proportional bubble scatter circles with percentage callouts. */
export function insertBubblePlot(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const specs = [
    { x: 0.36, y: 0.45, r: 0.24, c: "#1D1D1F", label: "48%" },
    { x: 0.62, y: 0.38, r: 0.17, c: "#0F766E", label: "31%" },
    { x: 0.56, y: 0.64, r: 0.13, c: "#D97706", label: "21%" },
  ];
  const cmds: Command[] = [];
  specs.forEach((s, i) => {
    const d = Math.round(Math.min(width, height) * s.r);
    const circle: ShapeNode = {
      id: newNodeId(),
      type: "shape",
      name: `Bubble ${i + 1}`,
      transform: { x: Math.round(width * s.x), y: Math.round(height * s.y), rotation: 0, scaleX: 1, scaleY: 1 },
      width: d,
      height: d,
      opacity: 0.9,
      visible: true,
      lock: "free",
      geometry: { kind: "ellipse" },
      fill: { type: "solid", color: s.c },
      stroke: { color: "#FFFFFF", width: 3 },
    };
    const txt: TextNode = {
      id: newNodeId(),
      type: "text",
      name: `Bubble label ${i + 1}`,
      transform: { ...circle.transform },
      width: d,
      height: Math.round(d * 0.4),
      opacity: 1,
      visible: true,
      lock: "free",
      content: s.label,
      font: { family: "Space Grotesk", weight: 700, style: "normal" },
      size: Math.max(14, Math.round(d * 0.22)),
      color: "#FFFFFF",
      align: "center",
      lineHeight: 1.1,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    };
    cmds.push({ type: "insert", nodes: [circle], parent: null, index: core.doc.root.length + cmds.length });
    cmds.push({ type: "insert", nodes: [txt], parent: null, index: core.doc.root.length + cmds.length });
  });
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts a 3-stage funnel / conversion pipeline diagram. */
export function insertFunnelGraphic(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const topY = Math.round(height * 0.3);
  const stages = [
    { w: 0.54, label: "Visitors · 100%", color: "#1D1D1F" },
    { w: 0.38, label: "Signups · 42%", color: "#52525B" },
    { w: 0.24, label: "Active · 18%", color: "#0F766E" },
  ];
  const barH = Math.max(36, Math.round(height * 0.09));
  const cmds: Command[] = [];
  stages.forEach((st, i) => {
    const w = Math.round(width * st.w);
    const y = topY + i * (barH + 14);
    const box: ShapeNode = {
      id: newNodeId(),
      type: "shape",
      name: `Funnel stage ${i + 1}`,
      transform: { x: cx, y, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w,
      height: barH,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 12 },
      fill: { type: "solid", color: st.color },
      stroke: null,
    };
    const label: TextNode = {
      id: newNodeId(),
      type: "text",
      name: `Funnel label ${i + 1}`,
      transform: { x: cx, y, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w - 16,
      height: Math.round(barH * 0.6),
      opacity: 1,
      visible: true,
      lock: "free",
      content: st.label,
      font: { family: "Inter", weight: 600, style: "normal" },
      size: Math.max(13, Math.round(barH * 0.32)),
      color: "#FFFFFF",
      align: "center",
      lineHeight: 1.2,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    };
    cmds.push({ type: "insert", nodes: [box], parent: null, index: core.doc.root.length + cmds.length });
    cmds.push({ type: "insert", nodes: [label], parent: null, index: core.doc.root.length + cmds.length });
  });
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts an overlapping 2-circle Venn diagram on the canvas. */
export function insertVennDiagram(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const d = Math.round(Math.min(width, height) * 0.34);
  const shift = Math.round(d * 0.28);
  const mkCircle = (x: number, name: string, color: Color): ShapeNode => ({
    id: newNodeId(),
    type: "shape",
    name,
    transform: { x, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: d,
    height: d,
    opacity: 0.65,
    visible: true,
    lock: "free",
    geometry: { kind: "ellipse" },
    fill: { type: "solid", color },
    stroke: { color: "#1D1D1F", width: 2 },
  });
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [mkCircle(cx - shift, "Venn Left", "#E5E5EA")], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [mkCircle(cx + shift, "Venn Right", "#0F766E")], parent: null, index: core.doc.root.length + 1 },
    ],
  });
}

/** Inserts a clean 2x2 strategic quadrant matrix (axis lines + 4 titled quadrants). */
export function insertQuadrantMatrix(core: EditorCore, labels = ["High impact", "Quick wins", "Backlog", "Monitor"]): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const size = Math.round(Math.min(width, height) * 0.62);
  const half = Math.round(size / 2);
  const vBar: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Axis Y", transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 3, height: size, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
  };
  const hBar: ShapeNode = {
    ...structuredClone(vBar), id: newNodeId(), name: "Axis X", width: size, height: 3,
  };
  const cmds: Command[] = [
    { type: "insert", nodes: [vBar], parent: null, index: core.doc.root.length },
    { type: "insert", nodes: [hBar], parent: null, index: core.doc.root.length + 1 },
  ];
  const positions = [
    { x: cx - half / 2, y: cy - half / 2 },
    { x: cx + half / 2, y: cy - half / 2 },
    { x: cx - half / 2, y: cy + half / 2 },
    { x: cx + half / 2, y: cy + half / 2 },
  ];
  positions.forEach((pos, i) => {
    const t: TextNode = {
      id: newNodeId(),
      type: "text",
      name: labels[i] ?? `Quadrant ${i + 1}`,
      transform: { x: Math.round(pos.x), y: Math.round(pos.y), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(half * 0.8),
      height: 44,
      opacity: 1,
      visible: true,
      lock: "free",
      content: labels[i] ?? `Q${i + 1}`,
      font: { family: "Inter", weight: 600, style: "normal" },
      size: Math.max(14, Math.round(size * 0.04)),
      color: "#1D1D1F",
      align: "center",
      lineHeight: 1.2,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    };
    cmds.push({ type: "insert", nodes: [t], parent: null, index: core.doc.root.length + cmds.length });
  });
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts an editable Org Chart hierarchy (1 root + 3 team nodes + connector line). */
export function insertOrgTree(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const topY = Math.round(height * 0.34);
  const botY = Math.round(height * 0.62);
  const bw = Math.round(width * 0.22);
  const bh = Math.round(height * 0.1);
  const bar: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Org connector", transform: { x: cx, y: Math.round((topY + botY) / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(width * 0.52), height: 2, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#A1A1AA" }, stroke: null,
  };
  const nodes: Array<{ x: number; y: number; title: string }> = [
    { x: cx, y: topY, title: "Lead" },
    { x: Math.round(cx - width * 0.26), y: botY, title: "Design" },
    { x: cx, y: botY, title: "Product" },
    { x: Math.round(cx + width * 0.26), y: botY, title: "Engineering" },
  ];
  const cmds: Command[] = [{ type: "insert", nodes: [bar], parent: null, index: core.doc.root.length }];
  nodes.forEach((item) => {
    const box: ShapeNode = {
      id: newNodeId(), type: "shape", name: `${item.title} node`, transform: { x: item.x, y: item.y, rotation: 0, scaleX: 1, scaleY: 1 },
      width: bw, height: bh, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 12 }, fill: { type: "solid", color: "#FFFFFF" }, stroke: { color: "#1D1D1F", width: 2 },
    };
    const txt: TextNode = {
      id: newNodeId(), type: "text", name: `${item.title} label`, transform: { x: item.x, y: item.y, rotation: 0, scaleX: 1, scaleY: 1 },
      width: bw - 12, height: bh - 8, opacity: 1, visible: true, lock: "free", content: item.title,
      font: { family: "Inter", weight: 600, style: "normal" }, size: Math.max(14, Math.round(bh * 0.3)), color: "#1D1D1F", align: "center", lineHeight: 1.2, letterSpacing: 0, fit: "shrink", maxChars: null,
    };
    cmds.push({ type: "insert", nodes: [box], parent: null, index: core.doc.root.length + cmds.length });
    cmds.push({ type: "insert", nodes: [txt], parent: null, index: core.doc.root.length + cmds.length });
  });
  return core.dispatch({ type: "batch", commands: cmds });
}

export type UiComponentKind = "button" | "input" | "card" | "code-card" | "quote-card" | "gantt";

/** Inserts crisp monochrome UI wireframe & editorial card blocks onto the canvas. */
export function insertUiComponent(core: EditorCore, kind: UiComponentKind): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  if (kind === "button" || kind === "input") {
    const isBtn = kind === "button";
    const w = Math.round(width * 0.28);
    const h = 48;
    const box: ShapeNode = {
      id: newNodeId(), type: "shape", name: isBtn ? "UI Button" : "UI Input", transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w, height: h, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 12 },
      fill: { type: "solid", color: isBtn ? "#1D1D1F" : "#F4F4F5" }, stroke: isBtn ? null : { color: "#D4D4D8", width: 1.5 },
    };
    const lbl: TextNode = {
      id: newNodeId(), type: "text", name: isBtn ? "Button label" : "Input placeholder", transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: w - 20, height: 28, opacity: 1, visible: true, lock: "free", content: isBtn ? "Get started" : "Enter email address...",
      font: { family: "Inter", weight: isBtn ? 600 : 400, style: "normal" }, size: 16, color: isBtn ? "#FFFFFF" : "#71717A", align: isBtn ? "center" : "left", lineHeight: 1.2, letterSpacing: 0, fit: "shrink", maxChars: null,
    };
    return core.dispatch({
      type: "batch",
      commands: [
        { type: "insert", nodes: [box], parent: null, index: core.doc.root.length },
        { type: "insert", nodes: [lbl], parent: null, index: core.doc.root.length + 1 },
      ],
    });
  }
  const w = Math.round(width * 0.56);
  const h = Math.round(height * 0.28);
  const isCode = kind === "code-card";
  const box: ShapeNode = {
    id: newNodeId(), type: "shape", name: isCode ? "Code card" : kind === "quote-card" ? "Quote card" : "UI Card",
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 }, width: w, height: h, opacity: 1, visible: true, lock: "free",
    geometry: { kind: "rect", cornerRadius: 16 }, fill: { type: "solid", color: isCode ? "#18181B" : "#FFFFFF" }, stroke: isCode ? null : { color: "#E4E4E7", width: 1.5 },
    shadow: { color: "#00000018", blur: 24, offsetX: 0, offsetY: 10 },
  };
  const body = isCode
    ? "const render = () => {\n  return createScene(doc);\n};"
    : kind === "quote-card"
      ? "“Good design makes complex tools feel effortless.”\n\nAlex Rivera, Creative Director"
      : kind === "gantt"
        ? "Week 1-2   Discovery & Scope\nWeek 3-4   Visual System\nWeek 5-6   Final Ship"
        : "Feature Highlight\nClear, honest hierarchy ready for customization.";
  const lbl: TextNode = {
    id: newNodeId(), type: "text", name: `${kind} copy`, transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 48, height: h - 40, opacity: 1, visible: true, lock: "free", content: body,
    font: { family: isCode ? "JetBrains Mono" : "Inter", weight: 500, style: "normal" },
    size: Math.max(14, Math.round(h * 0.095)), color: isCode ? "#F4F4F5" : "#1D1D1F", align: "left", lineHeight: 1.4, letterSpacing: 0, fit: "shrink", maxChars: null,
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [box], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [lbl], parent: null, index: core.doc.root.length + 1 },
    ],
  });
}

/** Sorts chart bars/slices ascending or descending cleanly via undoable update. */
export function sortChartValues(doc: Doc, id: NodeId, dir: "asc" | "desc", mode: EditMode): Plan {
  const n = doc.nodes[id];
  if (!n || n.type !== "chart") return refuse("Select a chart layer.");
  const next = [...n.data].sort((a, b) => (dir === "asc" ? a.value - b.value : b.value - a.value));
  return checked(doc, { type: "update", id, patch: { data: next } }, mode, [id], `Sorted chart ${dir}.`);
}

/** Normalizes chart values to sum to 100 (% composition view). */
export function normalizeChartPercent(doc: Doc, id: NodeId, mode: EditMode): Plan {
  const n = doc.nodes[id] as ChartNode | undefined;
  if (!n || n.type !== "chart") return refuse("Select a chart layer.");
  const sum = n.data.reduce((s, d) => s + Math.max(0, d.value), 0);
  if (sum <= 0) return refuse("Chart needs positive values to normalize.");
  const next = n.data.map((d) => ({ ...d, value: round2((Math.max(0, d.value) / sum) * 100) }));
  return checked(doc, { type: "update", id, patch: { data: next } }, mode, [id], "Normalized chart to 100%.");
}

/** Appends a Total/Sum summary row to a table from numeric column totals. */
export function planSumTableRows(doc: Doc, id: NodeId, mode: EditMode): Plan {
  const t = doc.nodes[id] as TableNode | undefined;
  if (!t || t.type !== "table") return refuse("Select a table layer.");
  const startRow = t.headerRow ? 1 : 0;
  const cols = t.rows[0]?.length ?? 0;
  if (cols === 0 || t.rows.length <= startRow) return refuse("Table has no data rows.");
  const sumRow: string[] = [];
  for (let c = 0; c < cols; c++) {
    if (c === 0) {
      sumRow.push("Total");
      continue;
    }
    let sum = 0;
    let numeric = 0;
    for (let r = startRow; r < t.rows.length; r++) {
      const raw = (t.rows[r]?.[c] ?? "").replace(/[$,%\s]/g, "");
      const val = Number(raw);
      if (raw !== "" && Number.isFinite(val)) {
        sum += val;
        numeric++;
      }
    }
    sumRow.push(numeric > 0 ? String(round2(sum)) : "-");
  }
  return checked(doc, { type: "update", id, patch: { rows: [...t.rows, sumRow] } }, mode, [id], "Appended Total summary row.");
}

/** Serializes any TableNode back into a clean Markdown pipe table string. */
export function exportTableMarkdown(t: TableNode): string {
  if (t.rows.length === 0) return "";
  const lines = t.rows.map((row) => `| ${row.join(" | ")} |`);
  if (t.headerRow && t.rows[0]) {
    lines.splice(1, 0, `| ${t.rows[0].map(() => "---").join(" | ")} |`);
  }
  return lines.join("\n");
}
