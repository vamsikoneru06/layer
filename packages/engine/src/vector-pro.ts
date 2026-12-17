import type { Color, Doc, Node, NodeId, ShapeNode } from "@vash/schema";
import { planBoolean } from "./boolean";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const round4 = (n: number) => Math.round(n * 10000) / 10000;

interface Pt2 { x: number; y: number }

function parsePolyPoints(d: string): { points: Pt2[]; closed: boolean } | null {
  const tokens = d.match(/[MLCQZmlcqz]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g);
  if (!tokens) return null;
  const points: Pt2[] = [];
  let closed = false;
  let i = 0;
  let cmd = "";
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (/^[MLCQZmlcqz]$/.test(t)) {
      cmd = t;
      if (t.toUpperCase() === "Z") closed = true;
      i++;
      continue;
    }
    if (cmd.toUpperCase() === "C" && i + 5 < tokens.length) {
      points.push({ x: Number(tokens[i + 4]), y: Number(tokens[i + 5]) });
      i += 6;
    } else if (cmd.toUpperCase() === "Q" && i + 3 < tokens.length) {
      points.push({ x: Number(tokens[i + 2]), y: Number(tokens[i + 3]) });
      i += 4;
    } else if (i + 1 < tokens.length) {
      points.push({ x: Number(t), y: Number(tokens[i + 1]) });
      i += 2;
    } else {
      i++;
    }
  }
  return points.length >= 2 ? { points, closed } : null;
}

/** Unit-box SVG path (`0..1`) for a parametric gear/cogwheel. */
export function gearPath(teeth = 10, innerRatio = 0.72): string {
  const count = Math.max(5, Math.min(32, Math.round(teeth)));
  const rOut = 0.48;
  const rIn = rOut * Math.max(0.4, Math.min(0.9, innerRatio));
  const step = (Math.PI * 2) / count;
  const pts: string[] = [];
  for (let i = 0; i < count; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * 0.72;
    const coords = [
      [0.5 + Math.cos(a0) * rIn, 0.5 + Math.sin(a0) * rIn],
      [0.5 + Math.cos(a1) * rOut, 0.5 + Math.sin(a1) * rOut],
      [0.5 + Math.cos(a2) * rOut, 0.5 + Math.sin(a2) * rOut],
      [0.5 + Math.cos(a3) * rIn, 0.5 + Math.sin(a3) * rIn],
    ];
    for (const [x, y] of coords) {
      pts.push(`${pts.length === 0 ? "M" : "L"}${round4(x!)} ${round4(y!)}`);
    }
  }
  return `${pts.join(" ")} Z`;
}

/** Unit-box `0..1` continuous-curvature superellipse / squircle path. */
export function squirclePath(exponent = 3.6): string {
  const n = Math.max(2, Math.min(8, exponent));
  const samples = 48;
  const cmds: string[] = [];
  for (let i = 0; i < samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    const x = 0.5 + 0.48 * Math.sign(cos) * Math.pow(Math.abs(cos), 2 / n);
    const y = 0.5 + 0.48 * Math.sign(sin) * Math.pow(Math.abs(sin), 2 / n);
    cmds.push(`${i === 0 ? "M" : "L"}${round4(x)} ${round4(y)}`);
  }
  return `${cmds.join(" ")} Z`;
}

/** Unit-box `0..1` arrow block shape path. */
export function arrowShapePath(): string {
  return "M0.04 0.34 L0.58 0.34 L0.58 0.14 L0.96 0.5 L0.58 0.86 L0.58 0.66 L0.04 0.66 Z";
}

/** Unit-box `0..1` banner ribbon path. */
export function ribbonBannerPath(): string {
  return "M0.04 0.22 L0.96 0.22 L0.84 0.5 L0.96 0.78 L0.04 0.78 L0.16 0.5 Z";
}

/** Unit-box `0..1` speech bubble callout path with lower-left pointer tail. */
export function calloutBubblePath(): string {
  return "M0.1 0.12 L0.9 0.12 Q0.96 0.12 0.96 0.2 L0.96 0.66 Q0.96 0.74 0.9 0.74 L0.38 0.74 L0.2 0.92 L0.24 0.74 L0.1 0.74 Q0.04 0.74 0.04 0.66 L0.04 0.2 Q0.04 0.12 0.1 0.12 Z";
}

/** Unit-box `0..1` starburst promotional seal path. */
export function starburstSealPath(points = 16): string {
  const count = Math.max(8, Math.min(36, Math.round(points)));
  const cmds: string[] = [];
  for (let i = 0; i < count * 2; i++) {
    const r = i % 2 === 0 ? 0.48 : 0.39;
    const a = (i / (count * 2)) * Math.PI * 2 - Math.PI / 2;
    cmds.push(`${i === 0 ? "M" : "L"}${round4(0.5 + Math.cos(a) * r)} ${round4(0.5 + Math.sin(a) * r)}`);
  }
  return `${cmds.join(" ")} Z`;
}

/** Architectural chamfer / bevel-cut octagon rectangle (`cut` fraction 0.05..0.4) in `0..1` unit box. */
export function chamferRectPath(cut = 0.16): string {
  const c = round4(Math.max(0.04, Math.min(0.4, cut)));
  const inv = round4(1 - c);
  return `M${c} 0.02 L${inv} 0.02 L0.98 ${c} L0.98 ${inv} L${inv} 0.98 L${c} 0.98 L0.02 ${inv} L0.02 ${c} Z`;
}

export type VectorProKind = "gear" | "squircle" | "arrow" | "ribbon" | "callout" | "seal" | "chamfer";

/** Builds a unit-box (`0..1`) SVG path for any extended geometric vector primitive. */
export function vectorProPath(kind: VectorProKind): string {
  switch (kind) {
    case "gear": return gearPath();
    case "squircle": return squirclePath();
    case "arrow": return arrowShapePath();
    case "ribbon": return ribbonBannerPath();
    case "callout": return calloutBubblePath();
    case "seal": return starburstSealPath();
    case "chamfer": return chamferRectPath();
  }
}

/** Inserts an extended vector shape primitive onto the canvas center. */
export function insertVectorProShape(core: EditorCore, kind: VectorProKind, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const side = Math.round(Math.min(width, height) * 0.28);
  const label: Record<VectorProKind, string> = {
    gear: "Gear",
    squircle: "Squircle",
    arrow: "Block arrow",
    ribbon: "Ribbon banner",
    callout: "Speech callout",
    seal: "Starburst seal",
    chamfer: "Chamfer box",
  };
  const node: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: label[kind],
    transform: { x: Math.round(width / 2), y: Math.round(height / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: Math.round(kind === "ribbon" || kind === "arrow" ? side * 0.65 : side),
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: vectorProPath(kind) },
    fill: { type: "solid", color },
    stroke: null,
  };
  return addOnTop(core, node);
}

/** Subdivides every segment of a vector path by inserting exact midpoints for sculpted anchor control. */
export function planSubdividePath(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single vector path shape.");
  const n = doc.nodes[selection[0]!];
  if (!n || n.type !== "shape" || n.geometry.kind !== "path") return refuse("Only custom vector paths can be subdivided.");
  const parsed = parsePolyPoints(n.geometry.d);
  if (!parsed || parsed.points.length < 2) return refuse("Path needs at least 2 points.");
  const out: Pt2[] = [];
  const pts = parsed.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    out.push(a);
    const next = i + 1 < pts.length ? pts[i + 1]! : parsed.closed ? pts[0]! : null;
    if (next) out.push({ x: round4((a.x + next.x) / 2), y: round4((a.y + next.y) / 2) });
  }
  const d = `${out.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")}${parsed.closed ? " Z" : ""}`;
  return checked(doc, { type: "update", id: n.id, patch: { geometry: { kind: "path", d } } }, mode, [n.id], "Subdivided path segments.");
}

/** Mirrors a unit-box (`0..1`) path horizontally or vertically. */
export function planMirrorPath(doc: Doc, selection: readonly NodeId[], axis: "x" | "y", mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (!n || n.type !== "shape" || n.geometry.kind !== "path") continue;
    const parsed = parsePolyPoints(n.geometry.d);
    if (!parsed || parsed.points.length < 2) continue;
    const flipped = parsed.points.map((p) => ({
      x: axis === "x" ? round4(1 - p.x) : p.x,
      y: axis === "y" ? round4(1 - p.y) : p.y,
    }));
    const d = `${flipped.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")}${parsed.closed ? " Z" : ""}`;
    commands.push({ type: "update", id, patch: { geometry: { kind: "path", d } } });
  }
  if (commands.length === 0) return refuse("Select a vector path shape first.");
  return checked(doc, { type: "batch", commands }, mode, roots, `Mirrored path (${axis.toUpperCase()}).`);
}

/** Computes perimeter length (design px) & bounding box area (px²) for a selected path or shape. */
export function pathMetrics(node: Node): { perimeter: number; area: number; pointCount: number } {
  const w = node.width * Math.abs(node.transform.scaleX);
  const h = node.height * Math.abs(node.transform.scaleY);
  if (node.type !== "shape") return { perimeter: Math.round((w + h) * 2), area: Math.round(w * h), pointCount: 4 };
  if (node.geometry.kind === "ellipse") {
    const rx = w / 2;
    const ry = h / 2;
    const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
    return { perimeter: Math.round(perimeter), area: Math.round(Math.PI * rx * ry), pointCount: 4 };
  }
  if (node.geometry.kind === "path") {
    const parsed = parsePolyPoints(node.geometry.d);
    if (parsed && parsed.points.length >= 2) {
      let perim = 0;
      let area2 = 0;
      const pts = parsed.points.map((p) => ({ x: p.x * w, y: p.y * h }));
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        if (i + 1 < pts.length || parsed.closed) perim += Math.hypot(b.x - a.x, b.y - a.y);
        if (parsed.closed) area2 += a.x * b.y - b.x * a.y;
      }
      return { perimeter: Math.round(perim), area: Math.round(Math.abs(area2) / 2 || w * h), pointCount: pts.length };
    }
  }
  return { perimeter: Math.round((w + h) * 2), area: Math.round(w * h), pointCount: node.geometry.kind === "polygon" ? node.geometry.sides : 4 };
}

/** Converts an open path into a variable-width tapered calligraphy ribbon polygon in `0..1` unit box. */
export function planPathToCalligraphyRibbon(doc: Doc, selection: readonly NodeId[], mode: EditMode, maxWidthPx = 14): Plan {
  if (selection.length !== 1) return refuse("Select one open vector path.");
  const n = doc.nodes[selection[0]!];
  if (!n || n.type !== "shape" || n.geometry.kind !== "path") return refuse("Select a vector path layer.");
  const parsed = parsePolyPoints(n.geometry.d);
  if (!parsed || parsed.points.length < 2) return refuse("Path needs at least 2 points.");
  const pts = parsed.points;
  const maxUnitWidth = Math.max(0.04, Math.min(0.28, maxWidthPx / Math.max(20, Math.min(n.width, n.height))));
  const left: Pt2[] = [];
  const right: Pt2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(pts.length - 1, i + 1)]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const t = i / Math.max(1, pts.length - 1);
    const half = (Math.sin(t * Math.PI) * 0.85 + 0.15) * (maxUnitWidth * 0.5);
    left.push({ x: round4(Math.max(0, Math.min(1, pts[i]!.x + nx * half))), y: round4(Math.max(0, Math.min(1, pts[i]!.y + ny * half))) });
    right.unshift({ x: round4(Math.max(0, Math.min(1, pts[i]!.x - nx * half))), y: round4(Math.max(0, Math.min(1, pts[i]!.y - ny * half))) });
  }
  const poly = [...left, ...right];
  const d = `${poly.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")} Z`;
  const fill = n.fill ?? { type: "solid" as const, color: n.stroke?.color ?? "#1D1D1F" };
  return checked(doc, { type: "update", id: n.id, patch: { geometry: { kind: "path", d }, fill, stroke: null } }, mode, [n.id], "Converted stroke into tapered calligraphy ribbon.");
}

/** Inserts an array of expanding offset/scaled ring copies around a selected shape. */
export function planOffsetArray(doc: Doc, selection: readonly NodeId[], count: number, stepPx: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single shape.");
  const src = doc.nodes[selection[0]!];
  if (!src || src.type !== "shape") return refuse("Select a shape layer.");
  const copies = Math.max(2, Math.min(10, Math.round(count)));
  const commands: Command[] = [];
  for (let i = 1; i <= copies; i++) {
    const clone: ShapeNode = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} ring ${i}`,
      width: Math.max(8, Math.round(src.width + i * stepPx * 2)),
      height: Math.max(8, Math.round(src.height + i * stepPx * 2)),
      opacity: Math.round(Math.max(0.15, src.opacity * (1 - i / (copies + 2))) * 100) / 100,
      fill: null,
      stroke: src.stroke ?? { color: src.fill?.type === "solid" ? src.fill.color : "#1D1D1F", width: 2 },
    };
    commands.push({ type: "insert", nodes: [clone], parent: null, index: doc.root.length + i - 1 });
  }
  return checked(doc, { type: "batch", commands }, mode, [src.id], `Added ${copies} offset rings.`);
}

/** Sets uniform corner radius across all selected rectangular shapes and frames. */
export function planSetCornerRadiusAll(doc: Doc, selection: readonly NodeId[], radius: number, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  const r = Math.max(0, round4(radius));
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (!n) continue;
    if (n.type === "shape" && n.geometry.kind === "rect") {
      commands.push({ type: "update", id, patch: { geometry: { kind: "rect", cornerRadius: r } } });
    } else if (n.type === "frame" && n.shape.kind === "rect") {
      commands.push({ type: "update", id, patch: { shape: { kind: "rect", cornerRadius: r } } });
    }
  }
  if (commands.length === 0) return refuse("Select rectangular shapes or photo frames.");
  return checked(doc, { type: "batch", commands }, mode, roots, `Corner radius set to ${r} px.`);
}

/** Punches the top selected layer out of all lower layers (multi-target boolean punch). */
export function punchSelectionOut(core: EditorCore): boolean {
  const { doc, selection } = core.getState();
  if (selection.length < 2) return false;
  const res = planBoolean(doc, selection, "subtract");
  if ("error" in res) return false;
  const ok = core.dispatch(res.command);
  if (ok) core.select([res.id]);
  return ok;
}

/** Inserts a radial sunburst rays group normalized in `0..1` unit-box coordinates. */
export function insertRadialSunburst(core: EditorCore, rays = 18, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const count = Math.max(6, Math.min(36, Math.round(rays)));
  const r = Math.round(Math.min(width, height) * 0.42);
  const cmds: Command[] = [];
  for (let i = 0; i < count; i++) {
    const a1 = (i / count) * Math.PI * 2;
    const a2 = a1 + (Math.PI / count) * 0.72;
    const x1 = 0.5 + Math.cos(a1) * 0.48;
    const y1 = 0.5 + Math.sin(a1) * 0.48;
    const x2 = 0.5 + Math.cos(a2) * 0.48;
    const y2 = 0.5 + Math.sin(a2) * 0.48;
    const node: ShapeNode = {
      id: newNodeId(),
      type: "shape",
      name: `Ray ${i + 1}`,
      transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
      width: r * 2,
      height: r * 2,
      opacity: 0.14,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: `M0.5 0.5 L${round4(x1)} ${round4(y1)} L${round4(x2)} ${round4(y2)} Z` },
      fill: { type: "solid", color },
      stroke: null,
    };
    cmds.push({ type: "insert", nodes: [node], parent: null, index: core.doc.root.length + i });
  }
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Inserts an editable dot-matrix grid overlay cleanly centered on the artboard. */
export function insertDotMatrixPattern(core: EditorCore, cols = 8, rows = 6, color: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const totalW = Math.round(width * 0.55);
  const totalH = Math.round(height * 0.4);
  const sx = (width - totalW) / 2;
  const sy = (height - totalH) / 2;
  const dot = Math.max(8, Math.round(Math.min(totalW / cols, totalH / rows) * 0.36));
  const cmds: Command[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const node: ShapeNode = {
        id: newNodeId(),
        type: "shape",
        name: `Dot ${r + 1}-${c + 1}`,
        transform: {
          x: Math.round(sx + ((c + 0.5) / cols) * totalW),
          y: Math.round(sy + ((r + 0.5) / rows) * totalH),
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
        },
        width: dot,
        height: dot,
        opacity: 0.85,
        visible: true,
        lock: "free",
        geometry: { kind: "ellipse" },
        fill: { type: "solid", color },
        stroke: null,
      };
      cmds.push({ type: "insert", nodes: [node], parent: null, index: core.doc.root.length + cmds.length });
    }
  }
  return core.dispatch({ type: "batch", commands: cmds });
}

/** Runs Douglas-Peucker simplification cleanly on polyline coordinates (`0..1` unit box). */
export function simplifyPathTolerance(d: string, epsilon = 0.03): string | null {
  const parsed = parsePolyPoints(d);
  if (!parsed || parsed.points.length < 3) return null;
  const pts = parsed.points;
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;

  const distSeg = (p: Pt2, a: Pt2, b: Pt2) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };

  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const dist = distSeg(pts[i]!, pts[s]!, pts[e]!);
      if (dist > maxD) {
        maxD = dist;
        idx = i;
      }
    }
    if (maxD > epsilon && idx > s) {
      keep[idx] = true;
      stack.push([s, idx], [idx, e]);
    }
  }
  const res = pts.filter((_, i) => keep[i]);
  return `${res.map((p, i) => `${i === 0 ? "M" : "L"}${round4(p.x)} ${round4(p.y)}`).join(" ")}${parsed.closed ? " Z" : ""}`;
}

/** Merges multiple selected custom vector path shapes into a single `0..1` compound SVG path shape. */
export function planMergePathsToCompound(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const shapes = selection.map((id) => doc.nodes[id]).filter((n): n is ShapeNode => Boolean(n && n.type === "shape" && n.geometry.kind === "path"));
  if (shapes.length < 2) return refuse("Select at least two custom vector path layers.");
  const first = shapes[0]!;
  const bx = first.transform.x;
  const by = first.transform.y;
  const subpaths: string[] = [];
  for (const s of shapes) {
    const parsed = parsePolyPoints(s.geometry.kind === "path" ? s.geometry.d : "");
    if (!parsed || parsed.points.length < 2) continue;
    const mapped = parsed.points.map((p) => {
      const wx = s.transform.x + (p.x - 0.5) * s.width - bx;
      const wy = s.transform.y + (p.y - 0.5) * s.height - by;
      return {
        x: round4(wx / Math.max(1, first.width) + 0.5),
        y: round4(wy / Math.max(1, first.height) + 0.5),
      };
    });
    subpaths.push(`${mapped.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")}${parsed.closed ? " Z" : ""}`);
  }
  const compound: ShapeNode = {
    ...structuredClone(first),
    id: newNodeId(),
    name: "Compound path",
    geometry: { kind: "path", d: subpaths.join(" ") },
  };
  const commands: Command[] = [
    ...shapes.map((s) => ({ type: "delete", id: s.id }) as Command),
    { type: "insert", nodes: [compound], parent: null, index: Math.max(0, doc.root.length - shapes.length) },
  ];
  return checked(doc, { type: "batch", commands }, mode, shapes.map((s) => s.id), "Merged shapes into compound path.");
}
