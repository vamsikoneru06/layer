import type { Color, Doc, Node, NodeId, ShapeNode, TextNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** Unit-box (0..1) rounded star with quadratic curve tips. */
export function smoothStarPath(points = 6, inner = 0.48): string {
  const n = Math.max(3, Math.min(20, Math.round(points)));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const aTip = (i / n) * Math.PI * 2 - Math.PI / 2;
    const aNext = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    const aBase = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    const tx = 0.5 + Math.cos(aTip) * 0.48;
    const ty = 0.5 + Math.sin(aTip) * 0.48;
    const mx = 0.5 + Math.cos(aNext) * (0.48 * inner);
    const my = 0.5 + Math.sin(aNext) * (0.48 * inner);
    const nx = 0.5 + Math.cos(aBase) * 0.48;
    const ny = 0.5 + Math.sin(aBase) * 0.48;
    if (i === 0) out.push(`M${r4(tx)} ${r4(ty)}`);
    out.push(`Q${r4(mx)} ${r4(my)} ${r4(nx)} ${r4(ny)}`);
  }
  return `${out.join(" ")} Z`;
}

/** Unit-box (0..1) crest shield path (`classic` | `kite` | `heraldic`). */
export function crestShieldPath(variant: "classic" | "kite" | "heraldic" = "classic"): string {
  if (variant === "kite") return "M0.15 0.05 L0.85 0.05 L0.9 0.35 L0.5 0.96 L0.1 0.35 Z";
  if (variant === "heraldic") return "M0.12 0.05 L0.5 0.14 L0.88 0.05 L0.88 0.55 Q0.88 0.84 0.5 0.96 Q0.12 0.84 0.12 0.55 Z";
  return "M0.14 0.06 L0.86 0.06 L0.86 0.52 Q0.86 0.82 0.5 0.95 Q0.14 0.82 0.14 0.52 Z";
}

/** Unit-box (0..1) technical crosshair reticle path. */
export function reticlePath(): string {
  return "M0.5 0.05 L0.5 0.25 M0.5 0.75 L0.5 0.95 M0.05 0.5 L0.25 0.5 M0.75 0.5 L0.95 0.5 M0.5 0.2 A0.3 0.3 0 1 0 0.5 0.8 A0.3 0.3 0 1 0 0.5 0.2 Z";
}

/** Unit-box (0..1) typographic bracket/brace vector path. */
export function bracePath(kind: "curly" | "square" | "angle" = "curly"): string {
  if (kind === "square") return "M0.65 0.04 L0.3 0.04 L0.3 0.96 L0.65 0.96";
  if (kind === "angle") return "M0.7 0.06 L0.25 0.5 L0.7 0.94";
  return "M0.65 0.04 Q0.42 0.04 0.42 0.22 L0.42 0.4 Q0.42 0.48 0.24 0.5 Q0.42 0.52 0.42 0.6 L0.42 0.78 Q0.42 0.96 0.65 0.96";
}

/** Unit-box (0..1) decorative divider path (`wave` | `zigzag` | `double`). */
export function dividerPath(kind: "wave" | "zigzag" | "double" = "wave"): string {
  if (kind === "double") return "M0.02 0.35 L0.98 0.35 M0.02 0.65 L0.98 0.65";
  if (kind === "zigzag") {
    const pts: string[] = [];
    for (let i = 0; i <= 12; i++) pts.push(`${i === 0 ? "M" : "L"}${r4(i / 12)} ${i % 2 === 0 ? 0.2 : 0.8}`);
    return pts.join(" ");
  }
  return "M0.02 0.5 Q0.14 0.15 0.26 0.5 T0.5 0.5 T0.74 0.5 T0.98 0.5";
}

/** Unit-box (0..1) open circular gauge arc between `startDeg` and `endDeg`. */
export function arcWedgePath(startDeg = -135, endDeg = 135): string {
  const s = ((startDeg - 90) * Math.PI) / 180;
  const e = ((endDeg - 90) * Math.PI) / 180;
  const r = 0.42;
  const sx = r4(0.5 + Math.cos(s) * r);
  const sy = r4(0.5 + Math.sin(s) * r);
  const ex = r4(0.5 + Math.cos(e) * r);
  const ey = r4(0.5 + Math.sin(e) * r);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M${sx} ${sy} A${r} ${r} 0 ${large} 1 ${ex} ${ey}`;
}

/** Unit-box (0..1) perforated ticket stub silhouette. */
export function ticketStubPath(): string {
  return "M0.08 0.18 L0.92 0.18 Q0.96 0.18 0.96 0.24 L0.96 0.4 A0.08 0.1 0 0 0 0.96 0.6 L0.96 0.76 Q0.96 0.82 0.92 0.82 L0.08 0.82 Q0.04 0.82 0.04 0.76 L0.04 0.6 A0.08 0.1 0 0 0 0.04 0.4 L0.04 0.24 Q0.04 0.18 0.08 0.18 Z";
}

/** Unit-box (0..1) geometric cloud cluster path. */
export function cloudPath(): string {
  return "M0.24 0.78 L0.78 0.78 Q0.94 0.78 0.94 0.62 Q0.94 0.46 0.78 0.46 Q0.74 0.22 0.5 0.22 Q0.28 0.22 0.24 0.44 Q0.08 0.46 0.08 0.62 Q0.08 0.78 0.24 0.78 Z";
}

/** Unit-box (0..1) keyhole arch window silhouette. */
export function archWindowPath(): string {
  return "M0.1 0.96 L0.1 0.42 A0.4 0.4 0 0 1 0.9 0.42 L0.9 0.96 Z";
}

export type Vector300ShapeKind = "smooth-star" | "shield" | "reticle" | "brace" | "divider" | "gauge-arc" | "ticket" | "cloud" | "arch-window";

export function vector300Path(kind: Vector300ShapeKind): string {
  switch (kind) {
    case "smooth-star": return smoothStarPath();
    case "shield": return crestShieldPath("classic");
    case "reticle": return reticlePath();
    case "brace": return bracePath("curly");
    case "divider": return dividerPath("wave");
    case "gauge-arc": return arcWedgePath();
    case "ticket": return ticketStubPath();
    case "cloud": return cloudPath();
    case "arch-window": return archWindowPath();
  }
}

/** Inserts an extended architectural / UI vector shape cleanly sized onto the artboard. */
export function insertVector300Shape(core: EditorCore, kind: Vector300ShapeKind, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const side = Math.round(Math.min(width, height) * 0.28);
  const stroked = kind === "reticle" || kind === "brace" || kind === "divider" || kind === "gauge-arc";
  const node: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: kind.replace(/-/g, " "),
    transform: { x: Math.round(width / 2), y: Math.round(height / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: kind === "divider" ? Math.max(36, Math.round(side * 0.25)) : side,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: vector300Path(kind) },
    fill: stroked ? null : { type: "solid", color },
    stroke: stroked ? { color, width: kind === "gauge-arc" ? 12 : 4, cap: "round" } : null,
  };
  return addOnTop(core, node);
}

/** Inserts a shaded 3-face isometric 3D cube onto the canvas center. */
export function insertIsometricCube(core: EditorCore, baseColor: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const side = Math.round(Math.min(width, height) * 0.34);
  const faces: Array<{ name: string; d: string; fill: Color }> = [
    { name: "Cube top", d: "M0.5 0.04 L0.94 0.27 L0.5 0.5 L0.06 0.27 Z", fill: "#E5E5EA" },
    { name: "Cube left", d: "M0.06 0.27 L0.5 0.5 L0.5 0.96 L0.06 0.73 Z", fill: "#71717A" },
    { name: "Cube right", d: "M0.5 0.5 L0.94 0.27 L0.94 0.73 L0.5 0.96 Z", fill: baseColor },
  ];
  const cmds: Command[] = faces.map((f, i) => ({
    type: "insert",
    nodes: [{
      id: newNodeId(), type: "shape", name: f.name, transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: side, height: side, opacity: 1, visible: true, lock: "free", geometry: { kind: "path", d: f.d }, fill: { type: "solid", color: f.fill }, stroke: null,
    }],
    parent: null,
    index: core.doc.root.length + i,
  }));
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts a honeycomb hexagonal grid cluster onto the artboard center. */
export function insertHoneycombGrid(core: EditorCore, cols = 3, rows = 2, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const cell = Math.max(40, Math.round(Math.min(width, height) * 0.12));
  const startX = Math.round(width / 2 - (cols * cell * 0.85) / 2);
  const startY = Math.round(height / 2 - (rows * cell * 0.75) / 2);
  const cmds: Command[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = Math.round(startX + col * cell * 0.92 + (row % 2 === 1 ? cell * 0.46 : 0));
      const y = Math.round(startY + row * cell * 0.82);
      const hex: ShapeNode = {
        id: newNodeId(), type: "shape", name: `Hex ${row + 1}-${col + 1}`, transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
        width: cell, height: cell, opacity: 0.88, visible: true, lock: "free", geometry: { kind: "polygon", sides: 6 },
        fill: null, stroke: { color, width: 2.5 },
      };
      cmds.push({ type: "insert", nodes: [hex], parent: null, index: core.doc.root.length + cmds.length });
    }
  }
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts Fibonacci golden-angle phyllotaxis dot spiral cluster (`0..N` dots). */
export function insertPhyllotaxisDots(core: EditorCore, count = 24, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const maxR = Math.min(width, height) * 0.34;
  const n = Math.max(8, Math.min(48, Math.round(count)));
  const cmds: Command[] = [];
  for (let i = 1; i <= n; i++) {
    const r = maxR * Math.sqrt(i / n);
    const a = i * goldenAngle;
    const dotSize = Math.max(6, Math.round(16 * (0.4 + 0.6 * (i / n))));
    const dot: ShapeNode = {
      id: newNodeId(), type: "shape", name: `Spiral dot ${i}`,
      transform: { x: Math.round(cx + Math.cos(a) * r), y: Math.round(cy + Math.sin(a) * r), rotation: 0, scaleX: 1, scaleY: 1 },
      width: dotSize, height: dotSize, opacity: 0.85, visible: true, lock: "free", geometry: { kind: "ellipse" },
      fill: { type: "solid", color }, stroke: null,
    };
    cmds.push({ type: "insert", nodes: [dot], parent: null, index: core.doc.root.length + i - 1 });
  }
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts an editable annotation pin + callout pill pointing to canvas center. */
export function insertCalloutWithLeader(core: EditorCore, text = "Key detail", color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const pin: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Pin dot", transform: { x: cx - 70, y: cy + 40, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 14, height: 14, opacity: 1, visible: true, lock: "free", geometry: { kind: "ellipse" }, fill: { type: "solid", color }, stroke: null,
  };
  const stem: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Pin stem", transform: { x: cx - 35, y: cy + 10, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 70, height: 60, opacity: 1, visible: true, lock: "free", geometry: { kind: "path", d: "M0 1 L0.45 0 L1 0" }, fill: null, stroke: { color, width: 2 },
  };
  const badge: TextNode = {
    id: newNodeId(), type: "text", name: "Callout label", transform: { x: cx + 48, y: cy - 20, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 140, height: 34, opacity: 1, visible: true, lock: "free", content: text,
    font: { family: "Inter", weight: 600, style: "normal" }, size: 14, color: "#FFFFFF",
    highlight: { color, padding: 8, radius: 8 }, align: "center", lineHeight: 1.2, letterSpacing: 0, fit: "shrink", maxChars: null,
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [pin], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [stem], parent: null, index: core.doc.root.length + 1 },
      { type: "insert", nodes: [badge], parent: null, index: core.doc.root.length + 2 },
    ],
  });
}

/** Deterministic hand-drawn organic jitter applied to unit-box `0..1` path vertices. */
export function planHandDrawnJitter(doc: Doc, selection: readonly NodeId[], amplitude = 0.015, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (!n || n.type !== "shape" || n.geometry.kind !== "path") continue;
    let idx = 0;
    const jittered = n.geometry.d.replace(/[-+]?\d*\.?\d+/g, (num) => {
      const v = Number(num);
      const delta = Math.sin(++idx * 12.9898) * amplitude;
      return String(r4(Math.max(0, Math.min(1, v + delta))));
    });
    commands.push({ type: "update", id, patch: { geometry: { kind: "path", d: jittered } } });
  }
  if (commands.length === 0) return refuse("Select a custom vector path first.");
  return checked(doc, { type: "batch", commands }, mode, roots, "Applied hand-drawn ink jitter.");
}

/** Wraps selected layers inside a clean padded rectangular backdrop card. */
export function planWrapWithPaddingBox(doc: Doc, selection: readonly NodeId[], padding: number, mode: EditMode, fillColor: Color = "#F4F4F5"): Plan {
  const nodes = selection.map((id) => doc.nodes[id]).filter((n): n is Node => Boolean(n));
  if (nodes.length === 0) return refuse("Select at least one layer.");
  const minX = Math.min(...nodes.map((n) => n.transform.x - n.width / 2));
  const minY = Math.min(...nodes.map((n) => n.transform.y - n.height / 2));
  const maxX = Math.max(...nodes.map((n) => n.transform.x + n.width / 2));
  const maxY = Math.max(...nodes.map((n) => n.transform.y + n.height / 2));
  const box: ShapeNode = {
    id: newNodeId(), type: "shape", name: "Padding container",
    transform: { x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(maxX - minX + padding * 2), height: Math.round(maxY - minY + padding * 2),
    opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 16 },
    fill: { type: "solid", color: fillColor }, stroke: { color: "#E4E4E7", width: 1.5 },
  };
  const firstIdx = Math.max(0, Math.min(...nodes.map((n) => doc.root.indexOf(n.id)).filter((i) => i >= 0)));
  return checked(doc, { type: "insert", nodes: [box], parent: null, index: firstIdx }, mode, [box.id], "Wrapped selection with container card.");
}

/** Linearly morphs vertices between two `0..1` unit-box path strings with matching point count (`t` 0..1). */
export function morphPathsNormalized(d1: string, d2: string, t: number): string {
  const nums1 = d1.match(/[-+]?\d*\.?\d+/g)?.map(Number) ?? [];
  const nums2 = d2.match(/[-+]?\d*\.?\d+/g)?.map(Number) ?? [];
  if (nums1.length === 0 || nums1.length !== nums2.length) return t < 0.5 ? d1 : d2;
  let k = 0;
  return d1.replace(/[-+]?\d*\.?\d+/g, () => {
    const a = nums1[k]!;
    const b = nums2[k]!;
    k++;
    return String(r4(a + (b - a) * Math.max(0, Math.min(1, t))));
  });
}
