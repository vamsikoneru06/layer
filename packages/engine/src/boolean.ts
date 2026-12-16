import { LIMITS, type Doc, type NodeId, type ShapeGeometry, type ShapeNode } from "@vash/schema";
import type { Command } from "./commands";
import { newNodeId } from "./insert";
import { apply, type Point } from "./math";
import { insideRings, pathRings, polygonRing } from "./outline";
import { simplify } from "./draw";
import { worldMatrix } from "./scene";

/**
 * Boolean shape operations: union, subtract, intersect and exclude on two or more shapes, giving one path shape.
 *
 * Every outline is flattened to straight edges in artboard units. All edges are split wherever they cross or touch,
 * then each piece is kept if the result is filled on one side of it and empty on the other (tested with the same
 * nonzero rule the canvas fills with). Kept pieces are turned so the filled side is on their left and chained into
 * closed rings, which the canvas fills correctly, holes included.
 */
export type BooleanOp = "union" | "subtract" | "intersect" | "exclude";

export const BOOLEAN_LABELS: Record<BooleanOp, string> = { union: "Union", subtract: "Subtract", intersect: "Intersect", exclude: "Exclude" };

type Ring = Point[];

const CORNER_STEPS = 10;
const ELLIPSE_STEPS = 96;
/** How far either side of an edge the fill is sampled, in artboard units. */
const SIDE = 1e-3;
/** Endpoints closer than this are the same point when edges are chained into rings. */
const SNAP = 1e-6;

/** The outline of a shape as closed rings in its own centred coordinates, as render.ts draws it. */
export function outlineRings(geometry: ShapeGeometry, w: number, h: number): Ring[] {
  switch (geometry.kind) {
    case "rect": {
      const radii = (geometry.corners ?? [geometry.cornerRadius, geometry.cornerRadius, geometry.cornerRadius, geometry.cornerRadius]).map((v) =>
        Math.min(v, w / 2, h / 2),
      );
      if (radii.every((r) => r <= 0)) return [[{ x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: h / 2 }]];
      const ring: Ring = [];
      const corners = [
        { cx: w / 2 - radii[1]!, cy: -h / 2 + radii[1]!, r: radii[1]!, from: -Math.PI / 2 },
        { cx: w / 2 - radii[2]!, cy: h / 2 - radii[2]!, r: radii[2]!, from: 0 },
        { cx: -w / 2 + radii[3]!, cy: h / 2 - radii[3]!, r: radii[3]!, from: Math.PI / 2 },
        { cx: -w / 2 + radii[0]!, cy: -h / 2 + radii[0]!, r: radii[0]!, from: Math.PI },
      ];
      for (const c of corners) {
        if (c.r <= 0) {
          ring.push({ x: c.cx, y: c.cy });
          continue;
        }
        for (let i = 0; i <= CORNER_STEPS; i++) {
          const t = c.from + (i / CORNER_STEPS) * (Math.PI / 2);
          ring.push({ x: c.cx + c.r * Math.cos(t), y: c.cy + c.r * Math.sin(t) });
        }
      }
      return [ring];
    }
    case "ellipse":
      return [Array.from({ length: ELLIPSE_STEPS }, (_, i) => {
        const t = (i / ELLIPSE_STEPS) * Math.PI * 2;
        return { x: (w / 2) * Math.cos(t), y: (h / 2) * Math.sin(t) };
      })];
    case "polygon":
      return [polygonRing(geometry.sides, w, h)];
    case "path":
      return pathRings(geometry.d, w, h);
  }
}

interface Edge {
  a: Point;
  b: Point;
}

/** Where segment p→p2 meets q→q2: parameters along each, or null when they're parallel or miss. */
function crossing(p: Point, p2: Point, q: Point, q2: Point): { t: number; u: number } | null {
  const rx = p2.x - p.x, ry = p2.y - p.y;
  const sx = q2.x - q.x, sy = q2.y - q.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qpx = q.x - p.x, qpy = q.y - p.y;
  const t = (qpx * sy - qpy * sx) / den;
  const u = (qpx * ry - qpy * rx) / den;
  return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? { t, u } : null;
}

/** Parameter of p's projection onto a→b when p lies on that segment (strictly inside it), else null. */
function onSegment(p: Point, a: Point, b: Point): number | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return null;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  if (t <= 1e-9 || t >= 1 - 1e-9) return null;
  const cx = a.x + t * dx - p.x, cy = a.y + t * dy - p.y;
  return cx * cx + cy * cy <= 1e-12 * Math.max(1, len2) ? t : null;
}

/** Splits every edge at every point where another edge crosses or touches it. */
function splitEdges(edges: readonly Edge[]): Edge[] {
  const cuts: { t: number; p: Point }[][] = edges.map(() => []);
  const box = edges.map((e) => ({ minX: Math.min(e.a.x, e.b.x), maxX: Math.max(e.a.x, e.b.x), minY: Math.min(e.a.y, e.b.y), maxY: Math.max(e.a.y, e.b.y) }));
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!;
    const bi = box[i]!;
    for (let j = i + 1; j < edges.length; j++) {
      const bj = box[j]!;
      if (bj.minX > bi.maxX + 1e-9 || bj.maxX < bi.minX - 1e-9 || bj.minY > bi.maxY + 1e-9 || bj.maxY < bi.minY - 1e-9) continue;
      const f = edges[j]!;
      const hit = crossing(e.a, e.b, f.a, f.b);
      if (hit) {
        const p = { x: e.a.x + hit.t * (e.b.x - e.a.x), y: e.a.y + hit.t * (e.b.y - e.a.y) };
        if (hit.t > 1e-9 && hit.t < 1 - 1e-9) cuts[i]!.push({ t: hit.t, p });
        if (hit.u > 1e-9 && hit.u < 1 - 1e-9) cuts[j]!.push({ t: hit.u, p });
      }
      // Touching and overlapping: an end of one edge lying on the other cuts it there.
      for (const [end, k, other] of [[f.a, i, e], [f.b, i, e], [e.a, j, f], [e.b, j, f]] as const) {
        const t = onSegment(end, other.a, other.b);
        if (t !== null) cuts[k]!.push({ t, p: end });
      }
    }
  }
  const out: Edge[] = [];
  edges.forEach((e, i) => {
    const list = cuts[i]!.sort((x, y) => x.t - y.t);
    let from = e.a;
    for (const c of list) {
      out.push({ a: from, b: c.p });
      from = c.p;
    }
    out.push({ a: from, b: e.b });
  });
  return out.filter((e) => Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) > SNAP);
}

const key = (p: Point) => `${Math.round(p.x / SNAP)},${Math.round(p.y / SNAP)}`;

/** Is the combined result filled, given which of the shapes (bottom first) cover a point? */
function filled(op: BooleanOp, inside: readonly boolean[]): boolean {
  switch (op) {
    case "union":
      return inside.some(Boolean);
    case "intersect":
      return inside.every(Boolean);
    case "subtract":
      return inside[0]! && !inside.slice(1).some(Boolean);
    case "exclude":
      return inside.filter(Boolean).length % 2 === 1;
  }
}

/** The outline of `op` over the shapes (bottom first, each a set of rings in one space), as closed rings. */
export function combineRings(op: BooleanOp, shapes: readonly Ring[][]): Ring[] {
  const edges: Edge[] = [];
  for (const rings of shapes) {
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) edges.push({ a: ring[i]!, b: ring[(i + 1) % ring.length]! });
    }
  }
  const seen = new Set<string>();
  const kept: Edge[] = [];
  for (const e of splitEdges(edges)) {
    // Overlapping edges of two shapes split into the same pieces; one copy is enough.
    const ka = key(e.a), kb = key(e.b);
    const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const len = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
    const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
    const n = { x: (-(e.b.y - e.a.y) / len) * SIDE, y: ((e.b.x - e.a.x) / len) * SIDE };
    const left = filled(op, shapes.map((rings) => insideRings(rings, { x: mid.x + n.x, y: mid.y + n.y })));
    const right = filled(op, shapes.map((rings) => insideRings(rings, { x: mid.x - n.x, y: mid.y - n.y })));
    if (left === right) continue;
    kept.push(left ? e : { a: e.b, b: e.a });
  }
  // Chain the kept edges end to start into rings.
  const from = new Map<string, Edge[]>();
  for (const e of kept) {
    const k = key(e.a);
    const list = from.get(k);
    if (list) list.push(e);
    else from.set(k, [e]);
  }
  const used = new Set<Edge>();
  const rings: Ring[] = [];
  for (const start of kept) {
    if (used.has(start)) continue;
    const ring: Ring = [];
    let e: Edge | undefined = start;
    while (e && !used.has(e)) {
      used.add(e);
      ring.push(e.a);
      e = from.get(key(e.b))?.find((next) => !used.has(next));
    }
    const tidy = dropStraightPoints(ring);
    if (tidy.length >= 3) rings.push(tidy);
  }
  return rings;
}

/** Removes points where the outline carries straight on, so the path stays short. */
function dropStraightPoints(ring: Ring): Ring {
  const out: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i - 1 + ring.length) % ring.length]!;
    const b = ring[i]!;
    const c = ring[(i + 1) % ring.length]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const scale = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y);
    if (Math.abs(cross) > 1e-9 * Math.max(1, scale)) out.push(b);
  }
  return out;
}

const fmt = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

/** Unit-box path data for closed rings, with the box they fit (artboard units), within the path length limit. */
export function ringsToPath(rings: readonly Ring[]): { d: string; x: number; y: number; width: number; height: number } | null {
  if (rings.length === 0) return null;
  const all = rings.flat();
  const minX = Math.min(...all.map((p) => p.x)), maxX = Math.max(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y)), maxY = Math.max(...all.map((p) => p.y));
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const left = (minX + maxX) / 2 - width / 2;
  const top = (minY + maxY) / 2 - height / 2;
  const u = (p: Point) => `${fmt((p.x - left) / width)} ${fmt((p.y - top) / height)}`;
  let tol = 0;
  for (let attempt = 0; attempt < 16; attempt++) {
    const d = rings
      .map((ring) => (tol > 0 ? simplify([...ring, ring[0]!], tol).slice(0, -1) : ring))
      .filter((ring) => ring.length >= 3)
      .map((ring) => `M${ring.map(u).join("L")}Z`)
      .join("");
    if (d && d.length <= LIMITS.pathChars) return { d, x: (minX + maxX) / 2, y: (minY + maxY) / 2, width, height };
    tol = tol === 0 ? 0.25 : tol * 1.6;
  }
  return null;
}

/** Why the selection can't be combined, or null when it can. */
export function booleanBlocker(doc: Doc, ids: readonly NodeId[]): string | null {
  if (ids.length < 2) return "Select two or more shapes to combine them.";
  for (const id of ids) {
    const n = doc.nodes[id];
    if (n?.type !== "shape") return "Only shapes can be combined. Groups, text, photos and stickers can't.";
    if (n.lock !== "free") return "Unlock the shapes to combine them.";
    if (n.geometry.kind === "path" && !n.fill && !/[zZ]/.test(n.geometry.d)) return "Lines and drawings have no area to combine.";
  }
  return null;
}

/**
 * Combines the selected top-level shapes into one path shape that takes the bottom shape's look (fill, stroke,
 * texture, opacity, blend and shadow). It replaces them at the topmost one's place in the layer order.
 */
export function planBoolean(doc: Doc, ids: readonly NodeId[], op: BooleanOp): { command: Command; id: NodeId } | { error: string } {
  const blocked = booleanBlocker(doc, ids);
  if (blocked) return { error: blocked };
  const ordered = doc.root.filter((id) => ids.includes(id));
  if (ordered.length !== ids.length) return { error: "Shapes inside a group can't be combined. Ungroup them first." };
  const shapes = ordered.map((id) => {
    const n = doc.nodes[id] as ShapeNode;
    const m = worldMatrix(doc, id);
    return outlineRings(n.geometry, n.width, n.height).map((ring) => ring.map((p) => apply(m, p)));
  });
  const box = ringsToPath(combineRings(op, shapes));
  if (!box) return { error: op === "intersect" ? "The shapes don't overlap, so nothing is left." : "Nothing is left of the shapes after that." };
  const bottom = doc.nodes[ordered[0]!] as ShapeNode;
  const id = newNodeId();
  const node: ShapeNode = {
    ...bottom,
    id,
    name: BOOLEAN_LABELS[op],
    transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: box.width,
    height: box.height,
    geometry: { kind: "path", d: box.d },
  };
  const top = ordered[ordered.length - 1]!;
  const index = doc.root.slice(0, doc.root.indexOf(top)).filter((r) => !ids.includes(r)).length;
  return {
    id,
    command: { type: "batch", commands: [...ordered.map((d): Command => ({ type: "delete", id: d })), { type: "insert", nodes: [node], parent: null, index }] },
  };
}
