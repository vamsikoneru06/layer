import type { Color, Doc, Node, NodeId, ShapeNode } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { worldBounds } from "./hit-test";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { parentOf } from "./scene";
import { checked, refuse, siblingsOf, subtreeOf, topLevelSelection, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

export type BentoPreset = "editorial" | "metrics" | "split-hero";
export type PageScaffoldPreset = "two-col" | "three-col" | "hero-split" | "sidebar";

function makeCard(x: number, y: number, w: number, h: number, fill: Color, stroke: Color | null, radius = 18, name = "Grid cell"): ShapeNode {
  return {
    id: newNodeId(),
    type: "shape",
    name,
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(24, Math.round(w)),
    height: Math.max(24, Math.round(h)),
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: radius },
    fill: { type: "solid", color: fill },
    stroke: stroke ? { color: stroke, width: 1.5 } : null,
  };
}

function insertRootBatch(core: EditorCore, nodes: readonly ShapeNode[]): boolean {
  const base = core.doc.root.length;
  return core.dispatch({
    type: "batch",
    commands: nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: base + i })),
  });
}

/** Inserts an auto-spaced Bento grid layout scaled proportionally to the artboard. */
export function insertBentoGrid(core: EditorCore, preset: BentoPreset = "editorial", accent: Color = "#1D1D1F"): boolean {
  const { width, height } = core.doc.artboard;
  const pad = Math.round(Math.min(width, height) * 0.07);
  const gap = Math.round(Math.min(width, height) * 0.02);
  const iw = width - pad * 2;
  const ih = height - pad * 2;
  const nodes: ShapeNode[] = [];

  if (preset === "editorial") {
    const leftW = Math.round(iw * 0.56);
    const rightW = iw - leftW - gap;
    const rightX = pad + leftW + gap + rightW / 2;
    const halfH = (ih - gap) / 2;
    nodes.push(
      makeCard(pad + leftW / 2, pad + ih / 2, leftW, ih, "#F4F4F5", "#E4E4E7", 20, "Bento feature"),
      makeCard(rightX, pad + halfH / 2, rightW, halfH, accent, null, 20, "Bento highlight"),
      makeCard(rightX, pad + halfH + gap + halfH / 2, rightW, halfH, "#FFFFFF", "#D4D4D8", 20, "Bento detail"),
    );
  } else if (preset === "metrics") {
    const cols = 3;
    const colW = (iw - gap * (cols - 1)) / cols;
    const topH = Math.round(ih * 0.34);
    const botH = ih - topH - gap;
    for (let i = 0; i < 3; i++) {
      nodes.push(makeCard(pad + i * (colW + gap) + colW / 2, pad + topH / 2, colW, topH, i === 0 ? accent : "#F4F4F5", i === 0 ? null : "#E4E4E7", 16, `Metric ${i + 1}`));
    }
    const wideW = Math.round(iw * 0.62);
    const sideW = iw - wideW - gap;
    nodes.push(
      makeCard(pad + wideW / 2, pad + topH + gap + botH / 2, wideW, botH, "#FFFFFF", "#D4D4D8", 18, "Primary chart slot"),
      makeCard(pad + wideW + gap + sideW / 2, pad + topH + gap + botH / 2, sideW, botH, "#F4F4F5", "#E4E4E7", 18, "Summary slot"),
    );
  } else {
    const topH = Math.round(ih * 0.6);
    const botH = ih - topH - gap;
    const halfW = (iw - gap) / 2;
    nodes.push(
      makeCard(width / 2, pad + topH / 2, iw, topH, accent, null, 22, "Hero card"),
      makeCard(pad + halfW / 2, pad + topH + gap + botH / 2, halfW, botH, "#F4F4F5", "#E4E4E7", 18, "Feature A"),
      makeCard(pad + halfW + gap + halfW / 2, pad + topH + gap + botH / 2, halfW, botH, "#F4F4F5", "#E4E4E7", 18, "Feature B"),
    );
  }

  return insertRootBatch(core, nodes);
}

/** Inserts structural dashed wireframe layout containers (2-col, 3-col, hero-split, sidebar). */
export function insertPageScaffold(core: EditorCore, preset: PageScaffoldPreset = "two-col"): boolean {
  const { width, height } = core.doc.artboard;
  const m = Math.round(Math.min(width, height) * 0.06);
  const gap = Math.round(m * 0.5);
  const iw = width - m * 2;
  const ih = height - m * 2;
  const frame = (x: number, y: number, w: number, h: number, name: string): ShapeNode => ({
    id: newNodeId(),
    type: "shape",
    name,
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(w),
    height: Math.round(h),
    opacity: 0.75,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 12 },
    fill: null,
    stroke: { color: "#A1A1AA", width: 2, dash: "dashed" },
  });

  const nodes: ShapeNode[] = [];
  if (preset === "two-col") {
    const cw = (iw - gap) / 2;
    nodes.push(frame(m + cw / 2, height / 2, cw, ih, "Column 1"), frame(m + cw + gap + cw / 2, height / 2, cw, ih, "Column 2"));
  } else if (preset === "three-col") {
    const cw = (iw - gap * 2) / 3;
    for (let i = 0; i < 3; i++) nodes.push(frame(m + i * (cw + gap) + cw / 2, height / 2, cw, ih, `Column ${i + 1}`));
  } else if (preset === "sidebar") {
    const sw = Math.round(iw * 0.28);
    const mw = iw - sw - gap;
    nodes.push(frame(m + sw / 2, height / 2, sw, ih, "Sidebar slot"), frame(m + sw + gap + mw / 2, height / 2, mw, ih, "Main slot"));
  } else {
    const hh = Math.round(ih * 0.58);
    const bh = ih - hh - gap;
    nodes.push(frame(width / 2, m + hh / 2, iw, hh, "Hero band"), frame(width / 2, m + hh + gap + bh / 2, iw, bh, "Lower band"));
  }
  return insertRootBatch(core, nodes);
}

/** Snaps selected layers' X and width to the nearest 12-column artboard layout grid. */
export function planSnapSelectionTo12ColGrid(doc: Doc, selection: readonly NodeId[], gutter = 20, margin = 48, mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length === 0) return refuse("Select layers to snap to the 12-column grid.");
  const colW = (doc.artboard.width - margin * 2 - gutter * 11) / 12;
  if (colW <= 8) return refuse("Artboard is too narrow for those grid margins.");

  const cmds: Command[] = [];
  for (const id of ids) {
    const node = doc.nodes[id];
    if (!node) continue;
    const left = node.transform.x - node.width / 2;
    const startCol = Math.max(0, Math.min(11, Math.round((left - margin) / (colW + gutter))));
    const span = Math.max(1, Math.min(12 - startCol, Math.round((node.width + gutter) / (colW + gutter))));
    const newW = Math.round(span * colW + (span - 1) * gutter);
    const newLeft = margin + startCol * (colW + gutter);
    cmds.push({
      type: "update",
      id: node.id,
      patch: { width: newW, transform: { ...node.transform, x: Math.round(newLeft + newW / 2) } },
    });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, "Snapped selection to 12-column grid.");
}

/** Resolves overlaps among selected layers by gently pushing lower layers downward cleanly. */
export function planPushOverlaps(doc: Doc, selection: readonly NodeId[], gap = 16, mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length < 2) return refuse("Select 2 or more layers to push overlaps apart.");
  const boxes = ids
    .map((id) => ({ id, node: doc.nodes[id]!, box: worldBounds(doc, id) }))
    .filter((item): item is { id: NodeId; node: Node; box: NonNullable<ReturnType<typeof worldBounds>> } => Boolean(item.node && item.box))
    .sort((a, b) => a.box.minY - b.box.minY || a.box.minX - b.box.minX);

  const placed: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];
  const cmds: Command[] = [];

  for (const item of boxes) {
    let shiftY = 0;
    let cur = { ...item.box };
    for (let iter = 0; iter < placed.length; iter++) {
      const p = placed[iter]!;
      const overlapX = cur.minX < p.maxX + gap && cur.maxX + gap > p.minX;
      const overlapY = cur.minY < p.maxY + gap && cur.maxY + gap > p.minY;
      if (overlapX && overlapY) {
        const delta = p.maxY + gap - cur.minY;
        shiftY += delta;
        cur = { minX: cur.minX, maxX: cur.maxX, minY: cur.minY + delta, maxY: cur.maxY + delta };
        iter = -1;
      }
    }
    placed.push(cur);
    if (Math.abs(shiftY) > 0.5) {
      cmds.push({ type: "update", id: item.id, patch: { transform: { ...item.node.transform, y: r2(item.node.transform.y + shiftY) } } });
    }
  }
  if (cmds.length === 0) return refuse("No overlapping layers found.");
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, `Pushed ${cmds.length} overlapping layers apart.`);
}

/** Flows and wraps selected layers into neat left-to-right rows up to `maxRowWidth`. */
export function planFlowWrapSelection(doc: Doc, selection: readonly NodeId[], maxRowWidth = 800, gapX = 20, gapY = 20, mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length < 2) return refuse("Select 2 or more layers to flow wrap.");
  const items = ids.map((id) => doc.nodes[id]).filter((n): n is Node => Boolean(n));
  const startX = Math.min(...items.map((n) => n.transform.x - n.width / 2));
  let curX = startX;
  let curY = Math.min(...items.map((n) => n.transform.y - n.height / 2));
  let rowH = 0;

  const cmds: Command[] = [];
  for (const n of items) {
    if (curX > startX && curX - startX + n.width > maxRowWidth) {
      curX = startX;
      curY += rowH + gapY;
      rowH = 0;
    }
    cmds.push({ type: "update", id: n.id, patch: { transform: { ...n.transform, x: r2(curX + n.width / 2), y: r2(curY + n.height / 2) } } });
    curX += n.width + gapX;
    rowH = Math.max(rowH, n.height);
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, "Flow-wrapped selection.");
}

/** Snaps selection center to a golden ratio focal quadrant (`0.382` / `0.618`). */
export function planGoldenFocalSnap(doc: Doc, selection: readonly NodeId[], quadrant: "tl" | "tr" | "bl" | "br" = "tl", mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length === 0) return refuse("Select layers to place on the golden intersection.");
  const fx = doc.artboard.width * (quadrant.endsWith("l") ? 0.382 : 0.618);
  const fy = doc.artboard.height * (quadrant.startsWith("t") ? 0.382 : 0.618);
  const cmds: Command[] = ids.map((id) => {
    const n = doc.nodes[id]!;
    return { type: "update", id, patch: { transform: { ...n.transform, x: Math.round(fx), y: Math.round(fy) } } };
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, "Placed on golden ratio point.");
}

/** Clones selected top-level layers symmetrically reflected across the artboard horizontal or vertical midline. */
export function planReflectiveClone(doc: Doc, selection: readonly NodeId[], axis: "x" | "y" = "x", mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length === 0) return refuse("Select layers to mirror clone.");
  const createdIds: NodeId[] = [];
  const cmds: Command[] = [];
  const cx = doc.artboard.width / 2;
  const cy = doc.artboard.height / 2;

  for (const id of ids) {
    const sub = subtreeOf((k) => doc.nodes[k], id);
    if (sub.length === 0) continue;
    const idMap = new Map(sub.map((n) => [n.id, newNodeId()]));
    const clones = sub.map((n) => {
      const c = structuredClone(n);
      c.id = idMap.get(n.id)!;
      c.name = `${n.name} (mirror)`;
      if (c.type === "group") c.children = c.children.map((ch) => idMap.get(ch) ?? ch);
      if (n.id === id) {
        c.transform = {
          ...c.transform,
          x: axis === "x" ? r2(cx + (cx - c.transform.x)) : c.transform.x,
          y: axis === "y" ? r2(cy + (cy - c.transform.y)) : c.transform.y,
          rotation: r2(-c.transform.rotation),
        };
      }
      return c;
    });
    const rootClone = clones[0]!;
    createdIds.push(rootClone.id);
    const parent = parentOf(doc, id);
    const sibs = siblingsOf(doc, parent);
    cmds.push({ type: "insert", nodes: clones, parent, index: sibs.indexOf(id) + 1 });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, createdIds, "Created reflective mirror clone.");
}

/** Arranges selected layers along a rising or falling diagonal cascade. */
export function planDiagonalLineUp(doc: Doc, selection: readonly NodeId[], padding = 96, mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length < 2) return refuse("Select 2 or more layers to stagger diagonally.");
  const w = doc.artboard.width - padding * 2;
  const h = doc.artboard.height - padding * 2;
  const cmds: Command[] = ids.map((id, i) => {
    const t = i / (ids.length - 1);
    const n = doc.nodes[id]!;
    return { type: "update", id, patch: { transform: { ...n.transform, x: Math.round(padding + t * w), y: Math.round(padding + t * h) } } };
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, "Arranged along diagonal axis.");
}

/** Rounds coordinates, dimensions, and rotation to clean pixel-grid integers. */
export function planPixelPerfectSnap(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const ids = selection.length > 0 ? selection : Object.keys(doc.nodes);
  const cmds: Command[] = [];
  for (const id of ids) {
    const n = doc.nodes[id];
    if (!n) continue;
    const x = Math.round(n.transform.x);
    const y = Math.round(n.transform.y);
    const w = Math.max(1, Math.round(n.width));
    const h = Math.max(1, Math.round(n.height));
    const rot = Math.round(n.transform.rotation * 10) / 10;
    if (x !== n.transform.x || y !== n.transform.y || w !== n.width || h !== n.height || rot !== n.transform.rotation) {
      cmds.push({ type: "update", id, patch: { width: w, height: h, transform: { ...n.transform, x, y, rotation: rot } } });
    }
  }
  if (cmds.length === 0) return refuse("Layers are already aligned to exact pixels.");
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, `Snapped ${cmds.length} layers to whole pixels.`);
}

/** Duplicates a single selected layer into a `cols × rows` grid matrix. */
export function planMatrixDuplicate(doc: Doc, selection: readonly NodeId[], cols: number, rows: number, gapX: number, gapY: number, mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single layer to repeat in a matrix.");
  const srcId = selection[0]!;
  const src = doc.nodes[srcId];
  if (!src) return refuse("Layer not found.");
  const cCount = Math.max(1, Math.min(8, Math.round(cols)));
  const rCount = Math.max(1, Math.min(8, Math.round(rows)));
  if (cCount * rCount <= 1) return refuse("Matrix needs at least 2 cells.");

  const sub = subtreeOf((k) => doc.nodes[k], srcId);
  const parent = parentOf(doc, srcId);
  const baseIdx = siblingsOf(doc, parent).indexOf(srcId) + 1;
  const cmds: Command[] = [];
  const created: NodeId[] = [srcId];
  let idxOffset = 0;

  for (let r = 0; r < rCount; r++) {
    for (let c = 0; c < cCount; c++) {
      if (r === 0 && c === 0) continue;
      const idMap = new Map(sub.map((n) => [n.id, newNodeId()]));
      const clones = sub.map((n) => {
        const clone = structuredClone(n);
        clone.id = idMap.get(n.id)!;
        if (clone.type === "group") clone.children = clone.children.map((ch) => idMap.get(ch) ?? ch);
        if (n.id === srcId) {
          clone.name = `${n.name} (${r + 1},${c + 1})`;
          clone.transform = {
            ...clone.transform,
            x: r2(clone.transform.x + c * (src.width + gapX)),
            y: r2(clone.transform.y + r * (src.height + gapY)),
          };
        }
        return clone;
      });
      created.push(clones[0]!.id);
      cmds.push({ type: "insert", nodes: clones, parent, index: baseIdx + idxOffset++ });
    }
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, created, `Repeated into ${cCount}×${rCount} matrix.`);
}

/** Stacks selected layers top-to-bottom with uniform vertical spacing and alignment. */
export function planVerticalStacker(doc: Doc, selection: readonly NodeId[], gap = 16, align: "left" | "center" | "right" = "left", mode: EditMode): Plan {
  const ids = topLevelSelection(doc, selection);
  if (ids.length < 2) return refuse("Select 2 or more layers to stack vertically.");
  const items = ids
    .map((id) => doc.nodes[id])
    .filter((n): n is Node => Boolean(n))
    .sort((a, b) => a.transform.y - b.transform.y);

  const leftEdge = Math.min(...items.map((n) => n.transform.x - n.width / 2));
  const rightEdge = Math.max(...items.map((n) => n.transform.x + n.width / 2));
  const centerEdge = (leftEdge + rightEdge) / 2;

  let curTop = Math.min(...items.map((n) => n.transform.y - n.height / 2));
  const cmds: Command[] = [];
  for (const n of items) {
    const x = align === "left" ? leftEdge + n.width / 2 : align === "right" ? rightEdge - n.width / 2 : centerEdge;
    cmds.push({ type: "update", id: n.id, patch: { transform: { ...n.transform, x: r2(x), y: r2(curTop + n.height / 2) } } });
    curTop += n.height + gap;
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, ids, "Stacked layers vertically.");
}

/** Audits root layers sitting in the outer danger edge zone (`marginPx` inside artboard without bleeding off). */
export function checkEdgeBleed(doc: Doc, marginPx = 24): Array<{ nodeId: NodeId; name: string; edge: string }> {
  const { width, height } = doc.artboard;
  const warnings: Array<{ nodeId: NodeId; name: string; edge: string }> = [];
  for (const id of doc.root) {
    const b = worldBounds(doc, id);
    const n = doc.nodes[id];
    if (!b || !n || !n.visible) continue;
    if (b.minX > 0 && b.minX < marginPx) warnings.push({ nodeId: id, name: n.name, edge: "left" });
    if (b.maxX < width && width - b.maxX < marginPx) warnings.push({ nodeId: id, name: n.name, edge: "right" });
    if (b.minY > 0 && b.minY < marginPx) warnings.push({ nodeId: id, name: n.name, edge: "top" });
    if (b.maxY < height && height - b.maxY < marginPx) warnings.push({ nodeId: id, name: n.name, edge: "bottom" });
  }
  return warnings;
}

/** Estimates left/right and top/bottom visual weight distribution (`score`: 0..100). */
export function computeVisualBalance(doc: Doc): { score: number; horizontalBias: number; verticalBias: number } {
  const cx = doc.artboard.width / 2;
  const cy = doc.artboard.height / 2;
  let totalWeight = 0;
  let weightedX = 0;
  let weightedY = 0;

  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n || !n.visible) continue;
    const area = Math.max(1, n.width * n.height * n.opacity);
    totalWeight += area;
    weightedX += area * (n.transform.x - cx);
    weightedY += area * (n.transform.y - cy);
  }
  if (totalWeight === 0) return { score: 100, horizontalBias: 0, verticalBias: 0 };
  const hBias = r2(Math.max(-1, Math.min(1, weightedX / (totalWeight * (cx || 1)))));
  const vBias = r2(Math.max(-1, Math.min(1, weightedY / (totalWeight * (cy || 1)))));
  const mag = Math.hypot(hBias, vBias);
  return { score: Math.max(0, Math.round((1 - Math.min(1, mag)) * 100)), horizontalBias: hBias, verticalBias: vBias };
}
