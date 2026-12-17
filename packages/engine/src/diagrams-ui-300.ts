import type { ChartNode, Color, Doc, Node, NodeId, ShapeNode, TableNode, TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const FONT = { family: "Inter", weight: 500, style: "normal" as const };

function rect(x: number, y: number, w: number, h: number, fill: Color | null, stroke: Color | null, radius = 12, name = "Card"): ShapeNode {
  return {
    id: newNodeId(),
    type: "shape",
    name,
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(w),
    height: Math.round(h),
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: radius },
    fill: fill ? { type: "solid", color: fill } : null,
    stroke: stroke ? { color: stroke, width: 1.5 } : null,
  };
}

function label(x: number, y: number, w: number, h: number, content: string, size = 16, weight = 600, color = "#1D1D1F", align: "left" | "center" | "right" = "left"): TextNode {
  return {
    id: newNodeId(),
    type: "text",
    name: content.slice(0, 24) || "Label",
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(w),
    height: Math.round(h),
    opacity: 1,
    visible: true,
    lock: "free",
    content,
    font: { family: "Inter", weight, style: "normal" },
    size,
    color,
    align,
    lineHeight: 1.25,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: null,
  };
}

function insertRootNodes(core: EditorCore, nodes: readonly Node[]): boolean {
  const base = core.doc.root.length;
  return core.dispatch({
    type: "batch",
    commands: nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: base + i })),
  });
}

/** Inserts an editable KPI Sparkline Card combining frame, headline metric, delta, and an editable line ChartNode. */
export function insertSparklineCard(core: EditorCore, title = "Monthly Active", metric = "42,810", accent: Color = "#0A84FF"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const cw = Math.round(Math.min(width * 0.72, 420));
  const ch = 220;
  const card = rect(cx, cy, cw, ch, "#FFFFFF", "#E4E4E7", 18, "Sparkline card");
  const titleTxt = label(cx, cy - 70, cw - 40, 24, title, 14, 600, "#71717A");
  const metricTxt = label(cx, cy - 36, cw - 40, 40, metric, 34, 700, "#1D1D1F");
  const spark: ChartNode = {
    id: newNodeId(),
    type: "chart",
    name: "Sparkline",
    transform: { x: Math.round(cx), y: Math.round(cy + 42), rotation: 0, scaleX: 1, scaleY: 1 },
    width: cw - 40,
    height: 92,
    opacity: 1,
    visible: true,
    lock: "free",
    chart: "line",
    data: [
      { label: "M", value: 18 },
      { label: "T", value: 24 },
      { label: "W", value: 21 },
      { label: "T", value: 33 },
      { label: "F", value: 39 },
      { label: "S", value: 43 },
    ],
    colors: [accent],
    textColor: "#71717A",
    font: FONT,
    labels: false,
    values: false,
  };
  return insertRootNodes(core, [card, titleTxt, metricTxt, spark]);
}

/** Inserts an editable Donut Breakdown Card with a companion category table. */
export function insertDonutLegendCard(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const cw = Math.round(Math.min(width * 0.84, 560));
  const ch = 260;
  const card = rect(cx, cy, cw, ch, "#FFFFFF", "#E4E4E7", 18, "Donut breakdown card");
  const chart: ChartNode = {
    id: newNodeId(),
    type: "chart",
    name: "Breakdown donut",
    transform: { x: Math.round(cx - cw * 0.24), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
    width: 190,
    height: 190,
    opacity: 1,
    visible: true,
    lock: "free",
    chart: "donut",
    data: [
      { label: "Direct", value: 48 },
      { label: "Referral", value: 32 },
      { label: "Organic", value: 20 },
    ],
    colors: ["#18181B", "#52525B", "#A1A1AA"],
    textColor: "#1D1D1F",
    font: FONT,
    labels: true,
    values: false,
  };
  const legend: TableNode = {
    id: newNodeId(),
    type: "table",
    name: "Legend metrics",
    transform: { x: Math.round(cx + cw * 0.18), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(cw * 0.44),
    height: 150,
    opacity: 1,
    visible: true,
    lock: "free",
    rows: [
      ["Channel", "Share"],
      ["Direct", "48%"],
      ["Referral", "32%"],
      ["Organic", "20%"],
    ],
    headerRow: true,
    headerFill: "#F4F4F5",
    headerTextColor: "#18181B",
    cellFill: "#FFFFFF",
    altRowFill: "#FAFAFA",
    textColor: "#27272A",
    borderColor: "#E4E4E7",
    borderWidth: 1,
    font: FONT,
    fontSize: 13,
    align: "left",
  };
  return insertRootNodes(core, [card, chart, legend]);
}

/** Inserts a KPI bullet progress bar comparing current vs target with marker notch. */
export function insertBulletProgressBar(core: EditorCore, title = "Q4 Goal Attainment", pct = 0.78, accent: Color = "#18181B"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const w = Math.round(Math.min(width * 0.78, 520));
  const clamped = Math.max(0.05, Math.min(1, pct));
  const barW = w - 48;
  const left = cx - barW / 2;
  const nodes: Node[] = [
    rect(cx, cy, w, 112, "#FFFFFF", "#E4E4E7", 14, "Bullet bar card"),
    label(cx, cy - 26, barW, 24, `${title} (${Math.round(clamped * 100)}%)`, 15, 600, "#18181B"),
    rect(cx, cy + 16, barW, 20, "#F4F4F5", null, 6, "Track"),
    rect(left + (barW * clamped) / 2, cy + 16, barW * clamped, 20, accent, null, 6, "Progress fill"),
    rect(left + barW * 0.85, cy + 16, 3, 30, "#DC2626", null, 1, "Target marker"),
  ];
  return insertRootNodes(core, nodes);
}

/** Inserts a 5x7 GitHub-style activity heatmap grid. */
export function insertHeatmapGrid(core: EditorCore, palette: readonly Color[] = ["#F4F4F5", "#D4D4D8", "#A1A1AA", "#52525B", "#18181B"]): boolean {
  const { width, height } = core.doc.artboard;
  const cols = 7, rows = 5, cell = 24, gap = 6;
  const startX = width / 2 - ((cols - 1) * (cell + gap)) / 2;
  const startY = height / 2 - ((rows - 1) * (cell + gap)) / 2;
  const nodes: ShapeNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = (r * 3 + c * 2) % palette.length;
      nodes.push(rect(startX + c * (cell + gap), startY + r * (cell + gap), cell, cell, palette[idx]!, null, 5, `Heat ${r}-${c}`));
    }
  }
  return insertRootNodes(core, nodes);
}

/** Inserts a 2x2 SWOT Strategy Matrix wireframe using editable text blocks inside rounded cards. */
export function insertSwotGrid(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const w = Math.round(Math.min(width * 0.82, 640));
  const h = Math.round(Math.min(height * 0.72, 480));
  const gap = 16;
  const cw = (w - gap) / 2;
  const ch = (h - gap) / 2;
  const leftX = width / 2 - (cw + gap) / 2;
  const rightX = width / 2 + (cw + gap) / 2;
  const topY = height / 2 - (ch + gap) / 2;
  const botY = height / 2 + (ch + gap) / 2;

  const quads = [
    { x: leftX, y: topY, title: "STRENGTHS", bg: "#FAFAFA" },
    { x: rightX, y: topY, title: "WEAKNESSES", bg: "#FFFFFF" },
    { x: leftX, y: botY, title: "OPPORTUNITIES", bg: "#FFFFFF" },
    { x: rightX, y: botY, title: "THREATS", bg: "#FAFAFA" },
  ];
  const nodes: Node[] = [];
  for (const q of quads) {
    nodes.push(rect(q.x, q.y, cw, ch, q.bg, "#D4D4D8", 16, q.title));
    nodes.push(label(q.x, q.y - ch / 2 + 28, cw - 32, 24, q.title, 13, 700, "#18181B"));
    nodes.push(label(q.x, q.y + 10, cw - 32, ch - 64, "Add concise observation notes here.", 14, 400, "#52525B"));
  }
  return insertRootNodes(core, nodes);
}

/** Inserts a connected 3-tier System Architecture flowchart (Client -> API -> DB) using unit-box normalized arrows. */
export function insertSystemArchitectureDiagram(core: EditorCore): boolean {
  const { width, height } = core.doc.artboard;
  const cy = height / 2;
  const step = Math.round(Math.min(width * 0.28, 220));
  const bw = 148, bh = 74;
  const arrow = (x: number): ShapeNode => ({
    id: newNodeId(),
    type: "shape",
    name: "Connector",
    transform: { x: Math.round(x), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(24, step - bw - 16),
    height: 16,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: "M 0 0.5 L 1 0.5" },
    fill: null,
    stroke: { color: "#71717A", width: 2, endArrow: "arrow" },
  });

  const nodes: Node[] = [
    rect(width / 2 - step, cy, bw, bh, "#FFFFFF", "#18181B", 12, "Client Box"),
    label(width / 2 - step, cy, bw - 16, 28, "Browser App", 14, 600, "#18181B", "center"),
    arrow(width / 2 - step / 2),
    rect(width / 2, cy, bw, bh, "#18181B", null, 12, "API Box"),
    label(width / 2, cy, bw - 16, 28, "Edge API", 14, 600, "#FFFFFF", "center"),
    arrow(width / 2 + step / 2),
    rect(width / 2 + step, cy, bw, bh, "#F4F4F5", "#71717A", 12, "DB Box"),
    label(width / 2 + step, cy, bw - 16, 28, "Postgres DB", 14, 600, "#18181B", "center"),
  ];
  return insertRootNodes(core, nodes);
}

/** Inserts a UI wireframe component (`kanban` | `pricing` | `navbar` | `modal` | `breadcrumbs` | `accordion` | `avatars`). */
export function insertUiWireframeKit(
  core: EditorCore,
  kind: "kanban" | "pricing" | "navbar" | "modal" | "breadcrumbs" | "accordion" | "avatars" | "timeline",
): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const nodes: Node[] = [];

  if (kind === "kanban") {
    const colW = 190, gap = 16;
    ["To Do", "In Progress", "Done"].forEach((col, i) => {
      const x = cx + (i - 1) * (colW + gap);
      nodes.push(rect(x, cy, colW, 280, "#F4F4F5", "#E4E4E7", 14, col));
      nodes.push(label(x, cy - 114, colW - 24, 24, col, 13, 700, "#18181B"));
      nodes.push(rect(x, cy - 58, colW - 24, 58, "#FFFFFF", "#E4E4E7", 10, `${col} Card 1`));
      nodes.push(rect(x, cy + 12, colW - 24, 58, "#FFFFFF", "#E4E4E7", 10, `${col} Card 2`));
    });
  } else if (kind === "pricing") {
    nodes.push(
      rect(cx, cy, 290, 340, "#FFFFFF", "#18181B", 18, "Pricing Card"),
      label(cx, cy - 122, 240, 24, "PRO STUDIO", 12, 700, "#71717A", "center"),
      label(cx, cy - 78, 240, 44, "$24 / mo", 34, 700, "#18181B", "center"),
      label(cx, cy - 8, 240, 72, "Unlimited projects\nVector & PDF export\nShared brand tokens", 14, 400, "#52525B", "center"),
      rect(cx, cy + 106, 220, 44, "#18181B", null, 12, "CTA Button"),
      label(cx, cy + 106, 200, 22, "Start Free Plan", 14, 600, "#FFFFFF", "center"),
    );
  } else if (kind === "navbar") {
    const bw = Math.round(Math.min(width * 0.86, 680));
    nodes.push(
      rect(cx, cy, bw, 60, "#FFFFFF", "#E4E4E7", 14, "Navbar Bar"),
      label(cx - bw / 2 + 84, cy, 120, 24, "STUDIO", 15, 700, "#18181B"),
      label(cx, cy, 240, 24, "Templates   Pricing   Docs", 13, 500, "#52525B", "center"),
      rect(cx + bw / 2 - 64, cy, 96, 36, "#18181B", null, 10, "Nav Action"),
      label(cx + bw / 2 - 64, cy, 80, 20, "Sign in", 13, 600, "#FFFFFF", "center"),
    );
  } else if (kind === "modal") {
    nodes.push(
      rect(cx, cy, 380, 230, "#FFFFFF", "#D4D4D8", 18, "Modal Dialog"),
      label(cx, cy - 66, 330, 28, "Confirm export preset?", 18, 700, "#18181B"),
      label(cx, cy - 18, 330, 44, "All visible layers will render at 2x scale with clean transparent edges.", 13, 400, "#52525B"),
      rect(cx + 96, cy + 64, 110, 38, "#18181B", null, 10, "Confirm"),
      label(cx + 96, cy + 64, 96, 20, "Export PNG", 13, 600, "#FFFFFF", "center"),
      rect(cx - 28, cy + 64, 100, 38, "#F4F4F5", "#E4E4E7", 10, "Cancel"),
      label(cx - 28, cy + 64, 88, 20, "Cancel", 13, 600, "#18181B", "center"),
    );
  } else if (kind === "breadcrumbs") {
    nodes.push(
      rect(cx, cy, 360, 44, "#FAFAFA", "#E4E4E7", 10, "Breadcrumb Bar"),
      label(cx, cy, 320, 22, "Home  /  Collections  /  2026 Editorial", 13, 500, "#52525B"),
    );
  } else if (kind === "accordion") {
    const items = ["How do exports preserve transparency?", "Can I switch fonts globally?"];
    items.forEach((q, i) => {
      const y = cy + (i === 0 ? -40 : 44);
      nodes.push(rect(cx, y, 420, 68, "#FFFFFF", "#E4E4E7", 12, `Accordion ${i + 1}`));
      nodes.push(label(cx, y, 380, 24, `+  ${q}`, 14, 600, "#18181B"));
    });
  } else if (kind === "avatars") {
    const colors = ["#18181B", "#3F3F46", "#71717A", "#A1A1AA"];
    colors.forEach((c, i) => {
      nodes.push({
        id: newNodeId(),
        type: "shape",
        name: `Avatar ${i + 1}`,
        transform: { x: Math.round(cx + (i - 1.5) * 38), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
        width: 52,
        height: 52,
        opacity: 1,
        visible: true,
        lock: "free",
        geometry: { kind: "ellipse" },
        fill: { type: "solid", color: c },
        stroke: { color: "#FFFFFF", width: 3 },
      });
    });
  } else {
    // milestone timeline dots + spine
    const rail: ShapeNode = {
      id: newNodeId(), type: "shape", name: "Timeline spine",
      transform: { x: Math.round(cx), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
      width: 440, height: 4, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "rect", cornerRadius: 2 }, fill: { type: "solid", color: "#D4D4D8" }, stroke: null,
    };
    nodes.push(rail);
    ["Phase 1", "Phase 2", "Launch"].forEach((txt, i) => {
      const x = cx + (i - 1) * 180;
      nodes.push({
        id: newNodeId(), type: "shape", name: `${txt} dot`,
        transform: { x: Math.round(x), y: Math.round(cy), rotation: 0, scaleX: 1, scaleY: 1 },
        width: 20, height: 20, opacity: 1, visible: true, lock: "free",
        geometry: { kind: "ellipse" }, fill: { type: "solid", color: "#18181B" }, stroke: { color: "#FFFFFF", width: 3 },
      });
      nodes.push(label(x, cy - 30, 120, 22, txt, 13, 600, "#18181B", "center"));
    });
  }

  return insertRootNodes(core, nodes);
}

/** Converts a selected ChartNode's data array into a clean CSV string. */
export function exportChartAsCsv(doc: Doc, chartId: NodeId): string | null {
  const node = doc.nodes[chartId];
  if (!node || node.type !== "chart") return null;
  const rows = ["label,value", ...node.data.map((d) => `${JSON.stringify(d.label)},${d.value}`)];
  return rows.join("\n");
}

/** Normalizes a selected ChartNode's values into exact 0..100 percentages. */
export function planNormalizeChartPercent(doc: Doc, chartId: NodeId, mode: EditMode): Plan {
  const node = doc.nodes[chartId];
  if (!node || node.type !== "chart") return refuse("Select a chart layer.");
  const sum = node.data.reduce((s, d) => s + Math.max(0, d.value), 0);
  if (sum <= 0) return refuse("Chart values sum to zero.");
  const data = node.data.map((d) => ({ ...d, value: Math.round((Math.max(0, d.value) / sum) * 1000) / 10 }));
  return checked(doc, { type: "update", id: chartId, patch: { data } }, mode, [chartId], "Normalized chart values to percentages.");
}

/** Applies clean zebra row styling to a selected TableNode, or sorts it by column `colIdx`, or strips empty rows. */
export function planTableOperation(
  doc: Doc,
  tableId: NodeId,
  op: { kind: "zebra" } | { kind: "sort"; colIdx: number } | { kind: "strip-empty" } | { kind: "right-align-numbers" },
  mode: EditMode,
): Plan {
  const node = doc.nodes[tableId];
  if (!node || node.type !== "table") return refuse("Select a table layer.");
  if (op.kind === "zebra") {
    const patch: Partial<TableNode> = {
      headerRow: true,
      headerFill: "#18181B",
      headerTextColor: "#FFFFFF",
      cellFill: "#FFFFFF",
      altRowFill: "#F4F4F5",
      borderColor: "#E4E4E7",
    };
    return checked(doc, { type: "update", id: tableId, patch }, mode, [tableId], "Applied zebra theme.");
  }
  if (op.kind === "right-align-numbers") {
    return checked(doc, { type: "update", id: tableId, patch: { align: "right" } }, mode, [tableId], "Aligned table columns right.");
  }
  if (op.kind === "strip-empty") {
    const kept = node.rows.filter((row) => row.some((cell) => cell.trim().length > 0));
    if (kept.length === 0) return refuse("Table has no populated rows.");
    return checked(doc, { type: "update", id: tableId, patch: { rows: kept } }, mode, [tableId], "Removed empty table rows.");
  }
  const start = node.headerRow ? 1 : 0;
  const header = node.rows.slice(0, start);
  const body = [...node.rows.slice(start)].sort((a, b) => {
    const av = a[op.colIdx] ?? "";
    const bv = b[op.colIdx] ?? "";
    const an = Number(av.replace(/[^0-9.-]/g, ""));
    const bn = Number(bv.replace(/[^0-9.-]/g, ""));
    return !Number.isNaN(an) && !Number.isNaN(bn) && /\d/.test(av) && /\d/.test(bv) ? bn - an : av.localeCompare(bv);
  });
  return checked(doc, { type: "update", id: tableId, patch: { rows: [...header, ...body] } }, mode, [tableId], "Sorted table rows.");
}
