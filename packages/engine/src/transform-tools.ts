import type { Doc, Node, NodeId, Transform } from "@vash/schema";
import type { Command } from "./commands";
import { aabb, boxCorners, fromTransform, type Box } from "./math";

export type TransformEdge = "left" | "center-x" | "right" | "top" | "center-y" | "bottom";
export type AlignTarget = "selection" | "artboard";
export type TransformAxis = "x" | "y";

interface Range {
  min: number;
  max: number;
}

const EPSILON = 1e-6;

const rangeOf = (box: Box, axis: TransformAxis): Range => (axis === "x" ? { min: box.minX, max: box.maxX } : { min: box.minY, max: box.maxY });

/** Axis-aligned bounds of a layer as it appears on the artboard, rotation and scale included. */
const boundsOf = (node: Node): Box => aabb(boxCorners(node.width, node.height, fromTransform(node.transform)));

/** `0 - v` rather than `-v`, so a zero stays +0 (vitest tells -0 and 0 apart). */
const negate = (v: number) => 0 - v;

const batch = (commands: Command[]): Command | null => (commands.length > 0 ? { type: "batch", commands } : null);

/**
 * The layers these tools act on: top-level layers in `ids` that are unlocked. Group children are
 * ignored, and locked layers (`lock` other than "free", which includes layout-locked ones) are left
 * alone. They are excluded before counting, so a locked layer never blocks or shifts the rest.
 */
export function movableLayers(doc: Doc, ids: readonly NodeId[]): NodeId[] {
  const picked = new Set(ids);
  return doc.root.filter((id) => picked.has(id) && doc.nodes[id]?.lock === "free");
}

const nodesOf = (doc: Doc, ids: readonly NodeId[]): Node[] => movableLayers(doc, ids).map((id) => doc.nodes[id]!);

const moveBy = (node: Node, dx: number, dy: number): Command => ({
  type: "update",
  id: node.id,
  patch: { transform: { ...node.transform, x: node.transform.x + dx, y: node.transform.y + dy } },
});

/** Sets one transform field of a layer, leaving the rest as they are. */
const setTransform = (node: Node, change: Partial<Transform>): Command => ({
  type: "update",
  id: node.id,
  patch: { transform: { ...node.transform, ...change } },
});

const EDGES: Record<TransformEdge, { axis: TransformAxis; pick: (r: Range) => number }> = {
  left: { axis: "x", pick: (r) => r.min },
  "center-x": { axis: "x", pick: (r) => (r.min + r.max) / 2 },
  right: { axis: "x", pick: (r) => r.max },
  top: { axis: "y", pick: (r) => r.min },
  "center-y": { axis: "y", pick: (r) => (r.min + r.max) / 2 },
  bottom: { axis: "y", pick: (r) => r.max },
};

/**
 * Lines up one edge (or centre line) of each layer. "selection" aligns to the combined bounds of the
 * layers and needs two or more; "artboard" aligns each layer to the design's edges.
 */
export function alignNodes(doc: Doc, ids: readonly NodeId[], edge: TransformEdge, to: AlignTarget): Command | null {
  const nodes = nodesOf(doc, ids);
  if (nodes.length === 0 || (to === "selection" && nodes.length < 2)) return null;
  const { axis, pick } = EDGES[edge];

  const target: Range =
    to === "artboard"
      ? { min: 0, max: axis === "x" ? doc.artboard.width : doc.artboard.height }
      : nodes.map((n) => rangeOf(boundsOf(n), axis)).reduce((all, r) => ({ min: Math.min(all.min, r.min), max: Math.max(all.max, r.max) }));
  const goal = pick(target);

  return batch(
    nodes.flatMap((node) => {
      const delta = goal - pick(rangeOf(boundsOf(node), axis));
      if (Math.abs(delta) < EPSILON) return [];
      return [axis === "x" ? moveBy(node, delta, 0) : moveBy(node, 0, delta)];
    }),
  );
}

/**
 * Spaces three or more layers so the gaps between their bounds are equal. The outermost two stay where
 * they are; the layers in between move.
 */
export function distributeNodes(doc: Doc, ids: readonly NodeId[], axis: TransformAxis): Command | null {
  const nodes = nodesOf(doc, ids);
  if (nodes.length < 3) return null;

  const items = nodes.map((node) => ({ node, range: rangeOf(boundsOf(node), axis) })).sort((a, b) => a.range.min - b.range.min);
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const sizes = items.reduce((sum, item) => sum + (item.range.max - item.range.min), 0);
  const gap = (last.range.max - first.range.min - sizes) / (items.length - 1);

  const commands: Command[] = [];
  let cursor = first.range.max + gap;
  for (const item of items.slice(1, -1)) {
    const delta = cursor - item.range.min;
    if (Math.abs(delta) >= EPSILON) commands.push(axis === "x" ? moveBy(item.node, delta, 0) : moveBy(item.node, 0, delta));
    cursor += item.range.max - item.range.min + gap;
  }
  return batch(commands);
}

/**
 * Mirrors each layer in place, about its own centre, across the vertical (`x`) or horizontal (`y`)
 * screen axis. A rotated layer's rotation is negated too, so it looks mirrored on screen rather than
 * mirrored along its own axes.
 */
export function flipNodes(doc: Doc, ids: readonly NodeId[], axis: TransformAxis): Command | null {
  return batch(
    nodesOf(doc, ids).map((node) =>
      setTransform(node, axis === "x" ? { rotation: negate(node.transform.rotation), scaleX: negate(node.transform.scaleX) } : { rotation: negate(node.transform.rotation), scaleY: negate(node.transform.scaleY) }),
    ),
  );
}

/** Into [0, 360), so turning a layer through a full circle returns it to 0. */
const normalizeDegrees = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Turns each layer by `degrees` (clockwise is positive), about its own centre. */
export function rotateNodes(doc: Doc, ids: readonly NodeId[], degrees: number): Command | null {
  if (!Number.isFinite(degrees) || degrees % 360 === 0) return null;
  return batch(
    nodesOf(doc, ids).map((node) => setTransform(node, { rotation: normalizeDegrees(node.transform.rotation + degrees) })),
  );
}

/** Straightens each rotated layer back to 0 degrees, keeping its centre. */
export function resetRotation(doc: Doc, ids: readonly NodeId[]): Command | null {
  return batch(nodesOf(doc, ids).filter((node) => node.transform.rotation !== 0).map((node) => setTransform(node, { rotation: 0 })));
}
