import { type Doc, type NodeId, type ShapeNode } from "@vash/schema";
import { combineRings, outlineRings, ringsToPath } from "./boolean";
import type { Command } from "./commands";
import { simplify } from "./draw";
import { newNodeId } from "./insert";
import { apply, type Point } from "./math";
import { flattenPath } from "./outline";
import type { EditMode } from "./policy";
import { parentOf, worldMatrix } from "./scene";
import { checked, layerLimit, nodeCap, refuse, siblingsOf, topLevelSelection, type Plan } from "./selection-utils";

type Ring = Point[];

const CAP_STEPS = 10;
const SIMPLIFY_TOL = 0.6;

/** Builds a thick band around an open or closed polyline of points as closed polygon pieces. */
function polylinePieces(points: readonly Point[], closed: boolean, halfWidth: number, round: boolean): Ring[][] {
  if (points.length < 2 || halfWidth <= 0) return [];
  const pieces: Ring[][] = [];
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const nx = (-dy / len) * halfWidth;
    const ny = (dx / len) * halfWidth;
    pieces.push([
      [
        { x: a.x + nx, y: a.y + ny },
        { x: b.x + nx, y: b.y + ny },
        { x: b.x - nx, y: b.y - ny },
        { x: a.x - nx, y: a.y - ny },
      ],
    ]);
  }
  // Round caps and joins add discs at vertices; butt joins add a disc at interior corners so corners stay filled.
  for (let i = 0; i < points.length; i++) {
    const isEnd = !closed && (i === 0 || i === points.length - 1);
    if (isEnd && !round) continue;
    const p = points[i]!;
    const disc: Ring = [];
    for (let s = 0; s < CAP_STEPS * 2; s++) {
      const a = (s / (CAP_STEPS * 2)) * Math.PI * 2;
      disc.push({ x: p.x + Math.cos(a) * halfWidth, y: p.y + Math.sin(a) * halfWidth });
    }
    pieces.push([disc]);
  }
  return pieces;
}

/** Merges polygon pieces pairwise in a balanced tree so union stays fast even on multi-segment paths. */
function unionAll(pieces: Ring[][]): Ring[] {
  if (pieces.length === 0) return [];
  let level = pieces;
  while (level.length > 1) {
    const next: Ring[][] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(combineRings("union", [level[i]!, level[i + 1]!]));
      else next.push(level[i]!);
    }
    level = next;
  }
  return level[0]!;
}

/** Extracts world-space polylines from a shape node, noting whether each subpath is closed. */
function shapePolylines(doc: Doc, node: ShapeNode): Array<{ points: Ring; closed: boolean }> {
  const m = worldMatrix(doc, node.id);
  if (node.geometry.kind === "path") {
    const d = node.geometry.d;
    const closed = /[zZ]/.test(d);
    const raw = flattenPath(d, closed ? 3 : 2);
    return raw.map((ring) => {
      const world = ring.map((p) => apply(m, { x: (p.x - 0.5) * node.width, y: (p.y - 0.5) * node.height }));
      const tidied = world.length > 40 ? simplify(world, SIMPLIFY_TOL) : world;
      return { points: tidied.length >= 2 ? tidied : world, closed };
    });
  }
  return outlineRings(node.geometry, node.width, node.height).map((ring) => ({
    points: ring.map((p) => apply(m, p)),
    closed: true,
  }));
}

/** Why Outline stroke cannot run on `ids`, or null when it can. */
export function outlineStrokeBlocker(doc: Doc, ids: readonly NodeId[]): string | null {
  const roots = topLevelSelection(doc, ids);
  if (roots.length === 0) return "Select a shape with a stroke.";
  const eligible = roots.filter((id) => {
    const n = doc.nodes[id];
    return n?.type === "shape" && n.stroke && n.stroke.width > 0;
  });
  if (eligible.length === 0) return "Select a shape with a visible stroke.";
  return null;
}

/**
 * Converts each selected shape's stroke into a filled vector path. If the shape has no fill, it is
 * converted in place; if it has a fill, the stroke is stripped and the outlined stroke layer is placed above it.
 */
export function planOutlineStroke(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const blocked = outlineStrokeBlocker(doc, ids);
  if (blocked) return refuse(blocked);
  const roots = topLevelSelection(doc, ids);
  const commands: Command[] = [];
  const nextSelection: NodeId[] = [];
  let added = 0;

  for (const id of roots) {
    const n = doc.nodes[id];
    if (n?.type !== "shape" || !n.stroke || n.stroke.width <= 0) continue;
    const lines = shapePolylines(doc, n);
    const round = n.stroke.cap === "round";
    const pieces = lines.flatMap((line) => polylinePieces(line.points, line.closed, n.stroke!.width / 2, round));
    const box = ringsToPath(unionAll(pieces));
    if (!box) continue;

    if (n.fill === null) {
      commands.push({
        type: "update",
        id: n.id,
        patch: {
          geometry: { kind: "path", d: box.d },
          transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
          width: box.width,
          height: box.height,
          fill: { type: "solid", color: n.stroke.color },
          stroke: null,
        },
      });
      nextSelection.push(n.id);
    } else {
      added++;
      const strokeId = newNodeId();
      const strokeNode: ShapeNode = {
        id: strokeId,
        type: "shape",
        name: `${n.name} stroke`,
        transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
        width: box.width,
        height: box.height,
        opacity: n.opacity,
        visible: n.visible,
        lock: n.lock,
        blend: n.blend,
        geometry: { kind: "path", d: box.d },
        fill: { type: "solid", color: n.stroke.color },
        stroke: null,
      };
      const parent = parentOf(doc, n.id);
      const index = siblingsOf(doc, parent).indexOf(n.id) + 1;
      commands.push({ type: "update", id: n.id, patch: { stroke: null } });
      commands.push({ type: "insert", nodes: [strokeNode], parent, index });
      nextSelection.push(strokeId);
    }
  }
  if (commands.length === 0) return refuse("Nothing could be outlined.");
  if (Object.keys(doc.nodes).length + added > nodeCap(doc)) return refuse(layerLimit(doc));
  return checked(doc, { type: "batch", commands }, mode, nextSelection);
}

/** Why Offset path cannot run on `ids`, or null when it can. */
export function offsetPathBlocker(doc: Doc, ids: readonly NodeId[]): string | null {
  const roots = topLevelSelection(doc, ids);
  if (roots.length === 0) return "Select a closed shape to offset.";
  for (const id of roots) {
    const n = doc.nodes[id];
    if (n?.type !== "shape") return "Offset path works on shapes only.";
    if (n.geometry.kind === "path" && !/[zZ]/.test(n.geometry.d)) return "Close the path before offsetting it.";
  }
  return null;
}

/**
 * Expands (`distance > 0`) or insets (`distance < 0`) each selected closed shape by `distance` artboard pixels.
 * When `keepOriginal` is true, inserts the offset shape above the original; otherwise replaces its geometry in place.
 */
export function planOffsetPath(
  doc: Doc,
  ids: readonly NodeId[],
  mode: EditMode,
  distance: number,
  options: { keepOriginal?: boolean } = {},
): Plan {
  const blocked = offsetPathBlocker(doc, ids);
  if (blocked) return refuse(blocked);
  if (!Number.isFinite(distance) || distance === 0) return refuse("Enter a non-zero offset distance.");
  const roots = topLevelSelection(doc, ids);
  const commands: Command[] = [];
  const nextSelection: NodeId[] = [];
  let added = 0;

  for (const id of roots) {
    const n = doc.nodes[id] as ShapeNode;
    const m = worldMatrix(doc, n.id);
    const rings = outlineRings(n.geometry, n.width, n.height).map((ring) => {
      const world = ring.map((p) => apply(m, p));
      return world.length > 48 ? simplify(world, SIMPLIFY_TOL) : world;
    });
    const band = unionAll(rings.flatMap((ring) => polylinePieces(ring, true, Math.abs(distance), true)));
    const result = distance > 0 ? combineRings("union", [rings, band]) : combineRings("subtract", [rings, band]);
    const box = ringsToPath(result);
    if (!box) return refuse(distance < 0 ? "The inset is larger than the shape." : "That offset is too complex to build.");

    if (options.keepOriginal) {
      added++;
      const copyId = newNodeId();
      const copy: ShapeNode = {
        ...n,
        id: copyId,
        name: `${n.name} offset`,
        transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
        width: box.width,
        height: box.height,
        geometry: { kind: "path", d: box.d },
      };
      const parent = parentOf(doc, n.id);
      const index = siblingsOf(doc, parent).indexOf(n.id) + 1;
      commands.push({ type: "insert", nodes: [copy], parent, index });
      nextSelection.push(copyId);
    } else {
      commands.push({
        type: "update",
        id: n.id,
        patch: {
          geometry: { kind: "path", d: box.d },
          transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
          width: box.width,
          height: box.height,
        },
      });
      nextSelection.push(n.id);
    }
  }
  if (Object.keys(doc.nodes).length + added > nodeCap(doc)) return refuse(layerLimit(doc));
  return checked(doc, { type: "batch", commands }, mode, nextSelection);
}
