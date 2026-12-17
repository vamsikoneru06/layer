import { LIMITS, type Color, type Doc, type GroupNode, type Node, type NodeId, type ShapeNode, type TableNode, type TextNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { worldBounds } from "./hit-test";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, layerLimit, nodeCap, refuse, type Plan } from "./selection-utils";

export type ScaleRatio = 1.2 | 1.333 | 1.618;

/** Inserts a 4-level calibrated modular typography hierarchy (`H1`, `H2`, `Body`, `Caption`). */
export function insertTypographyScale(core: EditorCore, ratio: ScaleRatio = 1.333, baseSize = 24): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);
  const levels = [
    { name: "Display H1", content: "Clear Headline Here", size: Math.min(LIMITS.fontSizeMax, Math.round(baseSize * ratio * ratio)), weight: 700, y: cy - 110, h: 90 },
    { name: "Heading H2", content: "Supporting Subheading", size: Math.min(LIMITS.fontSizeMax, Math.round(baseSize * ratio)), weight: 600, y: cy - 25, h: 64 },
    { name: "Body copy", content: "Readable body text designed for balanced hierarchy across layouts.", size: baseSize, weight: 400, y: cy + 50, h: 68 },
    { name: "Caption", content: "LABEL · METADATA · SOURCE", size: Math.max(12, Math.round(baseSize / ratio)), weight: 600, y: cy + 120, h: 36 },
  ];
  const nodes: TextNode[] = levels.map((lvl) => ({
    id: newNodeId(),
    type: "text",
    name: lvl.name,
    transform: { x: cx, y: lvl.y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.min(W - 80, 680),
    height: lvl.h,
    opacity: 1,
    visible: true,
    lock: "free",
    content: lvl.content,
    font: { family: "Inter", weight: lvl.weight, style: "normal" },
    size: lvl.size,
    color: "#1D1D1F",
    align: "left",
    lineHeight: 1.25,
    letterSpacing: lvl.name === "Caption" ? 1.5 : 0,
    fit: "shrink",
    maxChars: null,
  }));
  const commands = nodes.map((n, idx) => ({
    type: "insert" as const,
    nodes: [n],
    parent: null,
    index: core.doc.root.length + idx,
  }));
  const ok = core.dispatch({ type: "batch", commands });
  if (ok) {
    core.select(nodes.map((n) => n.id));
    core.setChrome({ notice: `Added ${ratio}× typography scale.` });
  }
  return ok;
}

/** Inserts an editable grouped KPI Stat Card (card background + large value + label + delta tag). */
export function insertStatCard(
  core: EditorCore,
  spec: { metric?: string; label?: string; delta?: string; accent?: Color } = {},
): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const w = Math.min(380, Math.round(W * 0.42));
  const h = 190;
  const accent = spec.accent ?? "#12A594";
  const groupId = newNodeId();
  const bgId = newNodeId();
  const labelId = newNodeId();
  const metricId = newNodeId();
  const deltaId = newNodeId();

  const bg: ShapeNode = {
    id: bgId,
    type: "shape",
    name: "Card surface",
    transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 20 },
    fill: { type: "solid", color: "#FFFFFF" },
    stroke: { color: "#E5E5EA", width: 1.5 },
  };
  const label: TextNode = {
    id: labelId,
    type: "text",
    name: "Metric label",
    transform: { x: 0, y: -52, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 48,
    height: 28,
    opacity: 1,
    visible: true,
    lock: "free",
    content: (spec.label ?? "MONTHLY ACTIVE USERS").toUpperCase(),
    font: { family: "Inter", weight: 600, style: "normal" },
    size: 14,
    color: "#6E6E73",
    align: "left",
    lineHeight: 1.2,
    letterSpacing: 1.2,
    fit: "shrink",
    maxChars: null,
  };
  const metric: TextNode = {
    id: metricId,
    type: "text",
    name: "Metric value",
    transform: { x: 0, y: 4, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 48,
    height: 64,
    opacity: 1,
    visible: true,
    lock: "free",
    content: spec.metric ?? "42.8K",
    font: { family: "Poppins", weight: 700, style: "normal" },
    size: 52,
    color: "#1D1D1F",
    align: "left",
    lineHeight: 1.05,
    letterSpacing: -1,
    fit: "shrink",
    maxChars: null,
  };
  const delta: TextNode = {
    id: deltaId,
    type: "text",
    name: "Trend badge",
    transform: { x: 0, y: 58, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 48,
    height: 26,
    opacity: 1,
    visible: true,
    lock: "free",
    content: spec.delta ?? "+18.4% vs last quarter",
    font: { family: "Inter", weight: 600, style: "normal" },
    size: 14,
    color: accent,
    align: "left",
    lineHeight: 1.2,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: null,
  };
  const group: GroupNode = {
    id: groupId,
    type: "group",
    name: "Stat card",
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    children: [bgId, labelId, metricId, deltaId],
  };
  const ok = core.dispatch({ type: "insert", nodes: [group, bg, label, metric, delta], parent: null, index: core.doc.root.length });
  if (ok) core.select([groupId]);
  return ok;
}

export type FlowchartKind = "process" | "decision" | "terminal" | "sticky" | "database" | "callout";

/** Inserts a labelled editable flowchart diagram node onto the artboard. */
export function insertFlowchartNode(core: EditorCore, kind: FlowchartKind, labelText?: string): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);
  const w = kind === "sticky" ? 200 : kind === "decision" ? 180 : 220;
  const h = kind === "sticky" ? 200 : kind === "decision" ? 140 : kind === "terminal" ? 80 : 110;
  const shapeId = newNodeId();
  const textId = newNodeId();
  const groupId = newNodeId();

  const geometry: ShapeNode["geometry"] =
    kind === "terminal"
      ? { kind: "rect", cornerRadius: 40 }
      : kind === "decision"
        ? { kind: "path", d: "M0.5 0L1 0.5L0.5 1L0 0.5Z" }
        : kind === "database"
          ? { kind: "path", d: "M0 0.18C0 0.04 1 0.04 1 0.18V0.82C1 0.96 0 0.96 0 0.82Z" }
          : kind === "callout"
            ? { kind: "path", d: "M0.06 0H0.94Q1 0 1 0.08V0.68Q1 0.76 0.94 0.76H0.38L0.2 1L0.24 0.76H0.06Q0 0.76 0 0.68V0.08Q0 0 0.06 0Z" }
            : { kind: "rect", cornerRadius: kind === "sticky" ? 6 : 14 };

  const fillMap: Record<FlowchartKind, Color> = {
    process: "#F2F4F7",
    decision: "#FFF5D6",
    terminal: "#E6F4FE",
    sticky: "#FEF08A",
    database: "#E9F8F4",
    callout: "#FFFFFF",
  };
  const strokeMap: Record<FlowchartKind, Color> = {
    process: "#344054",
    decision: "#B45309",
    terminal: "#0071E3",
    sticky: "#CA8A04",
    database: "#12A594",
    callout: "#1D1D1F",
  };
  const defaultLabels: Record<FlowchartKind, string> = {
    process: "Process step",
    decision: "Condition?",
    terminal: "Start / End",
    sticky: "Note idea here",
    database: "Data store",
    callout: "Key callout",
  };

  const shape: ShapeNode = {
    id: shapeId,
    type: "shape",
    name: `${kind} box`,
    transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry,
    fill: { type: "solid", color: fillMap[kind] },
    stroke: { color: strokeMap[kind], width: 2 },
    shadow: kind === "sticky" ? { color: "#00000024", blur: 14, offsetX: 0, offsetY: 6 } : null,
  };
  const label: TextNode = {
    id: textId,
    type: "text",
    name: "Label",
    transform: { x: 0, y: kind === "callout" ? -10 : 0, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w - 36,
    height: h - 28,
    opacity: 1,
    visible: true,
    lock: "free",
    content: labelText ?? defaultLabels[kind],
    font: { family: "Inter", weight: 600, style: "normal" },
    size: 16,
    color: "#1D1D1F",
    align: "center",
    lineHeight: 1.25,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: null,
  };
  const group: GroupNode = {
    id: groupId,
    type: "group",
    name: defaultLabels[kind],
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    children: [shapeId, textId],
  };
  const ok = core.dispatch({ type: "insert", nodes: [group, shape, label], parent: null, index: core.doc.root.length });
  if (ok) core.select([groupId]);
  return ok;
}

export type ConnectorStyle = "straight" | "elbow" | "curved";

/** Connects any two selected layers with a directed vector connector arrow (`straight`, `elbow`, or `curved`). */
export function planConnector(doc: Doc, ids: readonly NodeId[], style: ConnectorStyle, mode: EditMode): Plan {
  if (ids.length !== 2) return refuse("Select two layers to connect them with an arrow.");
  if (Object.keys(doc.nodes).length + 1 > nodeCap(doc)) return refuse(layerLimit(doc));
  const b1 = worldBounds(doc, ids[0]!);
  const b2 = worldBounds(doc, ids[1]!);
  if (!b1 || !b2) return refuse("Select two visible layers.");
  const c1 = { x: (b1.minX + b1.maxX) / 2, y: (b1.minY + b1.maxY) / 2 };
  const c2 = { x: (b2.minX + b2.maxX) / 2, y: (b2.minY + b2.maxY) / 2 };
  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const p1 = Math.abs(dx) >= Math.abs(dy) ? { x: dx >= 0 ? b1.maxX : b1.minX, y: c1.y } : { x: c1.x, y: dy >= 0 ? b1.maxY : b1.minY };
  const p2 = Math.abs(dx) >= Math.abs(dy) ? { x: dx >= 0 ? b2.minX : b2.maxX, y: c2.y } : { x: c2.x, y: dy >= 0 ? b2.minY : b2.maxY };

  const minX = Math.min(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const w = Math.max(8, Math.abs(p2.x - p1.x));
  const h = Math.max(8, Math.abs(p2.y - p1.y));
  const nx = (v: number) => Math.round(((v - minX) / w) * 10000) / 10000;
  const ny = (v: number) => Math.round(((v - minY) / h) * 10000) / 10000;
  const sx = nx(p1.x), sy = ny(p1.y), ex = nx(p2.x), ey = ny(p2.y);

  let d: string;
  if (style === "elbow") {
    const mx = Math.round(((sx + ex) / 2) * 10000) / 10000;
    d = `M${sx} ${sy}L${mx} ${sy}L${mx} ${ey}L${ex} ${ey}`;
  } else if (style === "curved") {
    const mx = Math.round(((sx + ex) / 2) * 10000) / 10000;
    d = `M${sx} ${sy}C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`;
  } else {
    d = `M${sx} ${sy}L${ex} ${ey}`;
  }

  const node: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: `${style} connector`,
    transform: { x: minX + w / 2, y: minY + h / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d },
    fill: null,
    stroke: { color: "#1D1D1F", width: 2.5, cap: "round", endArrow: "triangle" },
  };
  return checked(doc, { type: "insert", nodes: [node], parent: null, index: doc.root.length }, mode, [node.id], "Connected selected layers.");
}

export type DiagramWidgetKind = "progress-ring" | "star-rating" | "timeline-roadmap";

/** Inserts a clean editable progress ring arc, 5-star rating bar, or 3-step roadmap widget. */
export function insertDiagramWidget(core: EditorCore, kind: DiagramWidgetKind, value = 72): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);

  if (kind === "progress-ring") {
    const pct = Math.max(5, Math.min(99, value));
    const endDeg = -90 + (pct / 100) * 360;
    const rad = (endDeg * Math.PI) / 180;
    const r = 0.42;
    const ex = 0.5 + r * Math.cos(rad);
    const ey = 0.5 + r * Math.sin(rad);
    const large = pct > 50 ? 1 : 0;
    const f = (v: number) => String(Math.round(v * 1000) / 1000);
    const gid = newNodeId(), trackId = newNodeId(), arcId = newNodeId(), txtId = newNodeId();
    const size = 200;
    const track: ShapeNode = {
      id: trackId, type: "shape", name: "Track", transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
      width: size, height: size, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "ellipse" }, fill: null, stroke: { color: "#E5E5EA", width: 14 },
    };
    const arc: ShapeNode = {
      id: arcId, type: "shape", name: "Progress arc", transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
      width: size, height: size, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "path", d: `M0.5 ${f(0.5 - r)}A${r} ${r} 0 ${large} 1 ${f(ex)} ${f(ey)}` },
      fill: null, stroke: { color: "#12A594", width: 14, cap: "round" },
    };
    const txt: TextNode = {
      id: txtId, type: "text", name: "Percentage", transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 120, height: 50, opacity: 1, visible: true, lock: "free",
      content: `${pct}%`, font: { family: "Poppins", weight: 700, style: "normal" },
      size: 36, color: "#1D1D1F", align: "center", lineHeight: 1.1, letterSpacing: -1, fit: "shrink", maxChars: null,
    };
    const group: GroupNode = {
      id: gid, type: "group", name: `${pct}% progress ring`, transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: size, height: size, opacity: 1, visible: true, lock: "free", children: [trackId, arcId, txtId],
    };
    const ok = core.dispatch({ type: "insert", nodes: [group, track, arc, txt], parent: null, index: core.doc.root.length });
    if (ok) core.select([gid]);
    return ok;
  }

  if (kind === "star-rating") {
    const ratingText = "★★★★★";
    return addOnTop(core, {
      id: newNodeId(), type: "text", name: "5-star rating",
      transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 }, width: 220, height: 56, opacity: 1, visible: true, lock: "free",
      content: ratingText, font: { family: "Inter", weight: 700, style: "normal" }, size: 36, color: "#F59E0B",
      align: "center", lineHeight: 1.1, letterSpacing: 4, fit: "shrink", maxChars: null,
    });
  }

  // timeline-roadmap: horizontal bar + 3 milestone dots & captions
  const gid = newNodeId();
  const trackId = newNodeId();
  const nodes: Node[] = [];
  const children: NodeId[] = [trackId];
  nodes.push({
    id: trackId, type: "shape", name: "Timeline bar", transform: { x: 0, y: -24, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 480, height: 6, opacity: 1, visible: true, lock: "free",
    geometry: { kind: "rect", cornerRadius: 3 }, fill: { type: "solid", color: "#D1D1D6" }, stroke: null,
  });
  const steps = ["Phase 1\nDiscover", "Phase 2\nBuild", "Phase 3\nLaunch"];
  steps.forEach((lbl, idx) => {
    const x = (idx - 1) * 200;
    const dotId = newNodeId();
    const capId = newNodeId();
    children.push(dotId, capId);
    nodes.push({
      id: dotId, type: "shape", name: `Milestone ${idx + 1}`, transform: { x, y: -24, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 24, height: 24, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "ellipse" }, fill: { type: "solid", color: "#1D1D1F" }, stroke: { color: "#FFFFFF", width: 3 },
    });
    nodes.push({
      id: capId, type: "text", name: `Step ${idx + 1}`, transform: { x, y: 20, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 150, height: 48, opacity: 1, visible: true, lock: "free",
      content: lbl, font: { family: "Inter", weight: 600, style: "normal" }, size: 15, color: "#1D1D1F",
      align: "center", lineHeight: 1.25, letterSpacing: 0, fit: "shrink", maxChars: null,
    });
  });
  const group: GroupNode = {
    id: gid, type: "group", name: "Roadmap timeline", transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 520, height: 120, opacity: 1, visible: true, lock: "free", children,
  };
  const ok = core.dispatch({ type: "insert", nodes: [group, ...nodes], parent: null, index: core.doc.root.length });
  if (ok) core.select([gid]);
  return ok;
}

/** Inserts an editable 7-column calendar table for any given `year` & 1-based `month` (`1..12`). */
export function insertCalendarGrid(core: EditorCore, year: number, month: number): boolean {
  const safeY = Math.max(1970, Math.min(2100, Math.round(year)));
  const safeM = Math.max(1, Math.min(12, Math.round(month)));
  const firstDay = new Date(safeY, safeM - 1, 1).getDay();
  const daysInMonth = new Date(safeY, safeM, 0).getDate();
  const rows: string[][] = [["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]];
  let week = new Array<string>(7).fill("");
  for (let d = 1; d <= daysInMonth; d++) {
    const col = (firstDay + d - 1) % 7;
    week[col] = String(d);
    if (col === 6 || d === daysInMonth) {
      rows.push(week);
      week = new Array<string>(7).fill("");
    }
  }
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const { width: W, height: H } = core.doc.artboard;
  const table: TableNode = {
    id: newNodeId(),
    type: "table",
    name: `${monthNames[safeM - 1]} ${safeY}`,
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.min(640, Math.round(W * 0.72)),
    height: Math.min(460, rows.length * 64),
    opacity: 1,
    visible: true,
    lock: "free",
    rows,
    headerRow: true,
    headerFill: "#1D1D1F",
    headerTextColor: "#FFFFFF",
    cellFill: "#FFFFFF",
    altRowFill: "#F5F5F7",
    textColor: "#1D1D1F",
    borderColor: "#E5E5EA",
    borderWidth: 1,
    font: { family: "Inter", weight: 500, style: "normal" },
    fontSize: 16,
    align: "center",
  };
  return addOnTop(core, table);
}

/** Inserts an auto-packed non-overlapping spiral Word / Tag Cloud from comma/newline entries (`word:weight`). */
export function insertWordCloud(core: EditorCore, rawText: string): boolean {
  const tokens = rawText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 18);
  if (tokens.length === 0) return false;
  const items = tokens.map((tok, i) => {
    const [wordRaw, wRaw] = tok.split(":");
    const weight = wRaw && Number.isFinite(Number(wRaw)) ? Math.max(1, Math.min(10, Number(wRaw))) : Math.max(1, 8 - Math.floor(i / 2));
    return { word: (wordRaw ?? tok).trim(), weight };
  });
  const palette = ["#1D1D1F", "#0071E3", "#12A594", "#F76B15", "#344054"];
  const { width: W, height: H } = core.doc.artboard;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);

  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const children: NodeId[] = [];
  const textNodes: TextNode[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const size = Math.round(16 + item.weight * 4);
    const estW = Math.max(48, Math.round(item.word.length * size * 0.62));
    const estH = Math.round(size * 1.25);

    let px = 0;
    let py = 0;
    for (let step = 0; step < 180; step++) {
      const angle = step * 0.45;
      const r = step * 3.2;
      const candX = Math.cos(angle) * r;
      const candY = Math.sin(angle) * r * 0.65;
      const overlaps = placed.some(
        (b) => Math.abs(candX - b.x) < (estW + b.w) / 2 + 8 && Math.abs(candY - b.y) < (estH + b.h) / 2 + 6,
      );
      if (!overlaps) {
        px = candX;
        py = candY;
        break;
      }
    }
    placed.push({ x: px, y: py, w: estW, h: estH });
    const id = newNodeId();
    children.push(id);
    textNodes.push({
      id,
      type: "text",
      name: item.word,
      transform: { x: Math.round(px), y: Math.round(py), rotation: 0, scaleX: 1, scaleY: 1 },
      width: estW,
      height: estH,
      opacity: 1,
      visible: true,
      lock: "free",
      content: item.word,
      font: { family: "Inter", weight: item.weight >= 6 ? 700 : 500, style: "normal" },
      size,
      color: palette[i % palette.length]!,
      align: "center",
      lineHeight: 1.15,
      letterSpacing: 0,
      fit: "shrink",
      maxChars: null,
    });
  }
  const gid = newNodeId();
  const group: GroupNode = {
    id: gid,
    type: "group",
    name: "Word cloud",
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 480,
    height: 320,
    opacity: 1,
    visible: true,
    lock: "free",
    children,
  };
  const ok = core.dispatch({ type: "insert", nodes: [group, ...textNodes], parent: null, index: core.doc.root.length });
  if (ok) core.select([gid]);
  return ok;
}

export const SYMBOL_GLYPHS: readonly { symbol: string; name: string }[] = [
  { symbol: "→", name: "Right arrow" },
  { symbol: "↗", name: "North-east arrow" },
  { symbol: "✓", name: "Checkmark" },
  { symbol: "✕", name: "Cross" },
  { symbol: "★", name: "Star" },
  { symbol: "✦", name: "Spark" },
  { symbol: "∑", name: "Sigma" },
  { symbol: "π", name: "Pi" },
  { symbol: "∞", name: "Infinity" },
  { symbol: "©", name: "Copyright" },
  { symbol: "™", name: "Trademark" },
  { symbol: "₹", name: "Rupee" },
];

/** Inserts a crisp standalone symbol/badge glyph layer in the artboard centre. */
export function insertSymbolGlyph(core: EditorCore, symbol: string, label?: string): boolean {
  const { width: W, height: H } = core.doc.artboard;
  return addOnTop(core, {
    id: newNodeId(),
    type: "text",
    name: label ?? symbol,
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: 120,
    height: 120,
    opacity: 1,
    visible: true,
    lock: "free",
    content: symbol,
    font: { family: "Inter", weight: 700, style: "normal" },
    size: 72,
    color: "#1D1D1F",
    align: "center",
    lineHeight: 1.1,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: null,
  });
}
