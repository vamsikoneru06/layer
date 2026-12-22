import type { Doc, Node, NodeId } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { worldBounds } from "./hit-test";
import type { EditMode } from "./policy";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Distributes selected layers so their horizontal or vertical CENTERS sit equally spaced. */
export function planDistributeCenters(doc: Doc, selection: readonly NodeId[], axis: "x" | "y", mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length < 3) return refuse("Select at least 3 layers to distribute centers.");
  const items = roots
    .map((id) => doc.nodes[id])
    .filter((n): n is Node => Boolean(n))
    .map((n) => ({ n, v: axis === "x" ? n.transform.x : n.transform.y }))
    .sort((a, b) => a.v - b.v);
  const first = items[0]!.v;
  const last = items[items.length - 1]!.v;
  const step = (last - first) / (items.length - 1);
  const commands: Command[] = items.map((item, i) => ({
    type: "update",
    id: item.n.id,
    patch: {
      transform: {
        ...item.n.transform,
        [axis]: round2(first + i * step),
      },
    },
  }));
  return checked(doc, { type: "batch", commands }, mode, roots, `Distributed centers along ${axis.toUpperCase()}.`);
}

/** Swaps core visual content (text string/style, frame photo, or shape fill/geometry) while keeping positions/sizes intact. */
export function planSwapContents(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length !== 2) return refuse("Select exactly 2 layers of the same type.");
  const a = doc.nodes[roots[0]!];
  const b = doc.nodes[roots[1]!];
  if (!a || !b || a.type !== b.type) return refuse("Layers must share the same type to swap contents.");
  if (a.type === "text" && b.type === "text") {
    return checked(
      doc,
      {
        type: "batch",
        commands: [
          { type: "update", id: a.id, patch: { content: b.content, color: b.color } },
          { type: "update", id: b.id, patch: { content: a.content, color: a.color } },
        ],
      },
      mode,
      roots,
      "Swapped text content.",
    );
  }
  if (a.type === "frame" && b.type === "frame") {
    return checked(
      doc,
      {
        type: "batch",
        commands: [
          { type: "update", id: a.id, patch: { content: structuredClone(b.content) } },
          { type: "update", id: b.id, patch: { content: structuredClone(a.content) } },
        ],
      },
      mode,
      roots,
      "Swapped frame photos.",
    );
  }
  if (a.type === "shape" && b.type === "shape") {
    return checked(
      doc,
      {
        type: "batch",
        commands: [
          { type: "update", id: a.id, patch: { fill: structuredClone(b.fill), stroke: structuredClone(b.stroke) } },
          { type: "update", id: b.id, patch: { fill: structuredClone(a.fill), stroke: structuredClone(a.stroke) } },
        ],
      },
      mode,
      roots,
      "Swapped shape styles.",
    );
  }
  return refuse("Swapping contents supports matching frames, shapes, or text layers.");
}

/** Matches rotation or opacity across all selected layers to the first (key) layer. */
export function planMatchProperty(doc: Doc, selection: readonly NodeId[], prop: "rotation" | "opacity" | "size", mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length < 2) return refuse("Select at least 2 layers.");
  const key = doc.nodes[roots[0]!];
  if (!key) return refuse("Select layers first.");
  const commands: Command[] = roots.slice(1).map((id) => ({
    type: "update",
    id,
    patch:
      prop === "rotation"
        ? { transform: { ...doc.nodes[id]!.transform, rotation: key.transform.rotation } }
        : prop === "opacity"
          ? { opacity: key.opacity }
          : { width: key.width, height: key.height },
  }));
  return checked(doc, { type: "batch", commands }, mode, roots, `Matched ${prop}.`);
}

/** Packs selected layers into responsive N-column masonry layout across the artboard margins. */
export function planMasonryArrange(doc: Doc, selection: readonly NodeId[], columns: number, gap: number, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length < 2) return refuse("Select at least 2 layers for masonry.");
  const cols = Math.max(2, Math.min(6, Math.round(columns)));
  const margin = 48;
  const colW = (doc.artboard.width - margin * 2 - gap * (cols - 1)) / cols;
  const colHeights = new Array<number>(cols).fill(margin);
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (!n) continue;
    let bestCol = 0;
    for (let c = 1; c < cols; c++) {
      if (colHeights[c]! < colHeights[bestCol]!) bestCol = c;
    }
    const aspect = n.height / Math.max(1, n.width);
    const nextH = Math.max(24, round2(colW * aspect));
    const cx = round2(margin + bestCol * (colW + gap) + colW / 2);
    const cy = round2(colHeights[bestCol]! + nextH / 2);
    colHeights[bestCol]! += nextH + gap;
    commands.push({
      type: "update",
      id,
      patch: { width: round2(colW), height: nextH, transform: { ...n.transform, x: cx, y: cy, scaleX: 1, scaleY: 1 } },
    });
  }
  return checked(doc, { type: "batch", commands }, mode, roots, `Arranged into ${cols}-column masonry.`);
}

/** Arranges selected layers in an isometric diagonal staircase cascade. */
export function planStaircaseArrange(doc: Doc, selection: readonly NodeId[], stepX: number, stepY: number, mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length < 2) return refuse("Select at least 2 layers.");
  const first = doc.nodes[roots[0]!];
  if (!first) return refuse("Missing selection.");
  const commands: Command[] = roots.map((id, i) => ({
    type: "update",
    id,
    patch: {
      transform: {
        ...doc.nodes[id]!.transform,
        x: round2(first.transform.x + i * stepX),
        y: round2(first.transform.y + i * stepY),
      },
    },
  }));
  return checked(doc, { type: "batch", commands }, mode, roots, "Arranged layers in staircase.");
}

/** Fits the selected layer cleanly inside or filling the artboard (`contain` or `cover`). */
export function planFitToArtboard(doc: Doc, selection: readonly NodeId[], fitMode: "contain" | "cover" | "center", mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single layer.");
  const n = doc.nodes[selection[0]!];
  if (!n) return refuse("Select a layer.");
  const { width: W, height: H } = doc.artboard;
  if (fitMode === "center") {
    return checked(doc, { type: "update", id: n.id, patch: { transform: { ...n.transform, x: round2(W / 2), y: round2(H / 2) } } }, mode, [n.id], "Centered layer on page.");
  }
  const s = fitMode === "cover" ? Math.max(W / Math.max(1, n.width), H / Math.max(1, n.height)) : Math.min(W / Math.max(1, n.width), H / Math.max(1, n.height));
  return checked(
    doc,
    {
      type: "update",
      id: n.id,
      patch: {
        width: round2(n.width * s),
        height: round2(n.height * s),
        transform: { ...n.transform, x: round2(W / 2), y: round2(H / 2), scaleX: 1, scaleY: 1 },
      },
    },
    mode,
    [n.id],
    `Fitted layer (${fitMode}).`,
  );
}

/** Mirrors a layer's X or Y coordinates + rotation across the artboard centerline. */
export function planMirrorAcrossCanvas(doc: Doc, selection: readonly NodeId[], axis: "x" | "y", mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length === 0) return refuse("Select a layer first.");
  const { width: W, height: H } = doc.artboard;
  const commands: Command[] = roots.map((id) => {
    const n = doc.nodes[id]!;
    return {
      type: "update",
      id,
      patch: {
        transform: {
          ...n.transform,
          x: axis === "x" ? round2(W - n.transform.x) : n.transform.x,
          y: axis === "y" ? round2(H - n.transform.y) : n.transform.y,
          rotation: round2(-n.transform.rotation),
        },
      },
    };
  });
  return checked(doc, { type: "batch", commands }, mode, roots, `Mirrored across ${axis === "x" ? "vertical" : "horizontal"} center.`);
}

/** Resets shadow, glow, innerShadow, blend mode and opacity on selected layers. */
export function planResetAllStyles(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length === 0) return refuse("Select a layer first.");
  const commands: Command[] = roots.map((id) => ({
    type: "update",
    id,
    patch: { opacity: 1, blend: "normal", shadow: null, glow: null, innerShadow: null },
  }));
  return checked(doc, { type: "batch", commands }, mode, roots, "Cleared layer effects and opacity.");
}

/** Computes horizontal and vertical guide coordinates hugging the current selection bounds. */
export function guidesFromSelection(doc: Doc, selection: readonly NodeId[]): Array<{ axis: "x" | "y"; at: number }> {
  if (selection.length === 0) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const id of selection) {
    const b = worldBounds(doc, id);
    if (!b) continue;
    minX = Math.min(minX, b.minX);
    minY = Math.min(minY, b.minY);
    maxX = Math.max(maxX, b.maxX);
    maxY = Math.max(maxY, b.maxY);
  }
  if (!Number.isFinite(minX)) return [];
  return [
    { axis: "x", at: Math.round(minX) },
    { axis: "x", at: Math.round(maxX) },
    { axis: "y", at: Math.round(minY) },
    { axis: "y", at: Math.round(maxY) },
  ];
}

/** Selects sibling nodes or nodes matching a specific layer type. */
export function selectByLayerKind(doc: Doc, kind: Node["type"]): NodeId[] {
  return doc.root.filter((id) => doc.nodes[id]?.type === kind);
}

/** Computes anchor-aligned coordinate for any of the 9 box reference points (TL..BR). */
export type AnchorPoint9 = "tl" | "tc" | "tr" | "ml" | "mc" | "mr" | "bl" | "bc" | "br";

export function anchorReadout(n: Node, anchor: AnchorPoint9): { x: number; y: number } {
  const hw = (n.width * n.transform.scaleX) / 2;
  const hh = (n.height * n.transform.scaleY) / 2;
  const dx = anchor.endsWith("l") ? -hw : anchor.endsWith("r") ? hw : 0;
  const dy = anchor.startsWith("t") ? -hh : anchor.startsWith("b") ? hh : 0;
  return { x: Math.round(n.transform.x + dx), y: Math.round(n.transform.y + dy) };
}

export function planMoveByAnchor(doc: Doc, id: NodeId, anchor: AnchorPoint9, targetX: number, targetY: number, mode: EditMode): Plan {
  const n = doc.nodes[id];
  if (!n) return refuse("Layer not found.");
  const hw = (n.width * n.transform.scaleX) / 2;
  const hh = (n.height * n.transform.scaleY) / 2;
  const dx = anchor.endsWith("l") ? -hw : anchor.endsWith("r") ? hw : 0;
  const dy = anchor.startsWith("t") ? -hh : anchor.startsWith("b") ? hh : 0;
  return checked(
    doc,
    { type: "update", id, patch: { transform: { ...n.transform, x: round2(targetX - dx), y: round2(targetY - dy) } } },
    mode,
    [id],
    "Moved layer by anchor point.",
  );
}

/** Creates radial polar guide positions (for reference/center snaps). */
export function polarGuideRingPoints(cx: number, cy: number, radius: number, count: number): Array<{ x: number; y: number; angle: number }> {
  const pts: Array<{ x: number; y: number; angle: number }> = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    pts.push({ x: round2(cx + Math.cos(a) * radius), y: round2(cy + Math.sin(a) * radius), angle: round2((a * 180) / Math.PI) });
  }
  return pts;
}

export function nudgeSelectionStep(core: EditorCore, dx: number, dy: number): boolean {
  const { doc, selection, mode } = core.getState();
  const roots = topLevelSelection(doc, selection);
  if (roots.length === 0) return false;
  const commands: Command[] = roots.map((id) => ({
    type: "update",
    id,
    patch: { transform: { ...doc.nodes[id]!.transform, x: round2(doc.nodes[id]!.transform.x + dx), y: round2(doc.nodes[id]!.transform.y + dy) } },
  }));
  const plan = checked(doc, { type: "batch", commands }, mode, roots);
  if (!plan.ok) return false;
  return core.dispatch(plan.command);
}
