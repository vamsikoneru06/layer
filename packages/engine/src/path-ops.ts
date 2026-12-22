import { LIMITS, type Doc, type NodeId, type ShapeNode } from "@vash/schema";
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

const fmtU = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

function boxFromWorldPoints(lines: Array<{ points: Ring; closed: boolean }>): { minX: number; minY: number; width: number; height: number } {
  const all = lines.flatMap((l) => l.points);
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y));
  const maxY = Math.max(...all.map((p) => p.y));
  return { minX, minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

/** Smoothly fillets every corner of a polygon or path shape with quadratic curves of `radius` artboard px. */
export function planRoundCorners(doc: Doc, ids: readonly NodeId[], mode: EditMode, radius: number): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length === 0) return refuse("Select a polygon or path shape.");
  if (!Number.isFinite(radius) || radius <= 0) return refuse("Enter a corner radius greater than 0.");
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (n?.type !== "shape" || (n.geometry.kind !== "polygon" && n.geometry.kind !== "path")) continue;
    const lines = shapePolylines(doc, n);
    if (lines.length === 0) continue;
    const { minX, minY, width, height } = boxFromWorldPoints(lines);
    const u = (p: Point) => `${fmtU((p.x - minX) / width)} ${fmtU((p.y - minY) / height)}`;
    const parts: string[] = [];
    for (const { points, closed } of lines) {
      if (points.length < 3) {
        parts.push(`M${points.map(u).join("L")}`);
        continue;
      }
      const len = points.length;
      const segs: string[] = [];
      for (let i = 0; i < len; i++) {
        if (!closed && (i === 0 || i === len - 1)) {
          segs.push(`${i === 0 ? "M" : "L"}${u(points[i]!)}`);
          continue;
        }
        const prev = points[(i - 1 + len) % len]!;
        const curr = points[i]!;
        const next = points[(i + 1) % len]!;
        const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
        const r = Math.min(radius, d1 * 0.45, d2 * 0.45);
        if (r < 0.25) {
          segs.push(`${i === 0 ? "M" : "L"}${u(curr)}`);
          continue;
        }
        const entry = { x: curr.x + ((prev.x - curr.x) / d1) * r, y: curr.y + ((prev.y - curr.y) / d1) * r };
        const exit = { x: curr.x + ((next.x - curr.x) / d2) * r, y: curr.y + ((next.y - curr.y) / d2) * r };
        segs.push(`${i === 0 ? "M" : "L"}${u(entry)}Q${u(curr)} ${u(exit)}`);
      }
      if (closed) segs.push("Z");
      parts.push(segs.join(""));
    }
    const d = parts.join("");
    if (d.length <= LIMITS.pathChars) {
      commands.push({
        type: "update",
        id: n.id,
        patch: {
          geometry: { kind: "path", d },
          transform: { x: minX + width / 2, y: minY + height / 2, rotation: 0, scaleX: 1, scaleY: 1 },
          width,
          height,
        },
      });
    }
  }
  if (commands.length === 0) return refuse("Select a polygon or path shape to round corners.");
  return checked(doc, { type: "batch", commands }, mode, roots);
}

/** Reduces point count on selected path shapes using Ramer-Douglas-Peucker with `tolerance` artboard px. */
export function planSimplifyPath(doc: Doc, ids: readonly NodeId[], mode: EditMode, tolerance = 4): Plan {
  const roots = topLevelSelection(doc, ids);
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (n?.type !== "shape" || n.geometry.kind !== "path") continue;
    const closed = /[zZ]/.test(n.geometry.d);
    const lines = flattenPath(n.geometry.d, closed ? 3 : 2).map((ring) =>
      ring.map((p) => ({ x: (p.x - 0.5) * n.width, y: (p.y - 0.5) * n.height })),
    );
    const simplified = lines.map((ring) => {
      const s = simplify(ring, Math.max(0.5, tolerance));
      return s.length >= (closed ? 3 : 2) ? s : ring;
    });
    const all = simplified.flat();
    if (all.length === 0) continue;
    const minX = Math.min(...all.map((p) => p.x)), maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y)), maxY = Math.max(...all.map((p) => p.y));
    const width = Math.max(1, maxX - minX), height = Math.max(1, maxY - minY);
    const u = (p: Point) => `${fmtU((p.x - minX) / width)} ${fmtU((p.y - minY) / height)}`;
    const d = simplified.map((r) => `M${r.map(u).join("L")}${closed ? "Z" : ""}`).join("");
    if (d && d.length <= LIMITS.pathChars) {
      commands.push({ type: "update", id: n.id, patch: { geometry: { kind: "path", d } } });
    }
  }
  if (commands.length === 0) return refuse("Select a path shape to simplify.");
  return checked(doc, { type: "batch", commands }, mode, roots);
}

/** Reverses subpath point direction on selected path shapes. */
export function planReversePath(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, ids);
  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (n?.type !== "shape" || n.geometry.kind !== "path") continue;
    const closed = /[zZ]/.test(n.geometry.d);
    const lines = flattenPath(n.geometry.d, closed ? 3 : 2);
    if (lines.length === 0) continue;
    const u = (p: Point) => `${fmtU(p.x)} ${fmtU(p.y)}`;
    const d = lines.map((r) => `M${[...r].reverse().map(u).join("L")}${closed ? "Z" : ""}`).join("");
    if (d && d.length <= LIMITS.pathChars) {
      commands.push({ type: "update", id: n.id, patch: { geometry: { kind: "path", d } } });
    }
  }
  if (commands.length === 0) return refuse("Select a path shape to reverse.");
  return checked(doc, { type: "batch", commands }, mode, roots);
}
