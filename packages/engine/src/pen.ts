import { LIMITS, type Color, type Doc, type NodeId, type ShapeNode } from "@vash/schema";
import type { Command } from "./commands";
import { newNodeId } from "./insert";
import { apply, fromTransform, invert, type Mat, type Point } from "./math";
import { worldMatrix } from "./scene";

/**
 * The pen tool and point editing. A path is a list of anchors, each with an incoming and an outgoing handle (a
 * corner has both handles on the anchor). Anchors are in artboard units while drawing, and in a shape's own units
 * (centred on the shape, before its rotation and scale) while editing points.
 */
export interface Anchor {
  p: Point;
  in: Point;
  out: Point;
}

export interface AnchorPath {
  anchors: Anchor[];
  closed: boolean;
}

const fmt = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;

/** A corner anchor at `p`. */
export const corner = (p: Point): Anchor => ({ p, in: p, out: p });

/** An anchor at `p` with its outgoing handle at `handle` and the incoming one mirrored, as a pen drag makes. */
export const smooth = (p: Point, handle: Point): Anchor => ({ p, out: handle, in: { x: 2 * p.x - handle.x, y: 2 * p.y - handle.y } });

/** The box round the anchors and handles (a curve never leaves its handles' hull), at least 1 unit a side. */
function bounds(anchors: readonly Anchor[]): { x: number; y: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const a of anchors) {
    for (const q of [a.p, a.in, a.out]) {
      minX = Math.min(minX, q.x);
      minY = Math.min(minY, q.y);
      maxX = Math.max(maxX, q.x);
      maxY = Math.max(maxY, q.y);
    }
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

/** Unit-box path data for the anchors, and the box (centre and size) it fills, in the anchors' units. */
export function anchorsPath(path: AnchorPath): { d: string; x: number; y: number; width: number; height: number } | null {
  const { anchors, closed } = path;
  if (anchors.length === 0) return null;
  const box = bounds(anchors);
  const left = box.x - box.width / 2;
  const top = box.y - box.height / 2;
  const u = (p: Point) => `${fmt((p.x - left) / box.width)} ${fmt((p.y - top) / box.height)}`;
  const segment = (a: Anchor, b: Anchor) => (same(a.out, a.p) && same(b.in, b.p) ? `L${u(b.p)}` : `C${u(a.out)} ${u(b.in)} ${u(b.p)}`);
  let d = `M${u(anchors[0]!.p)}`;
  if (anchors.length === 1) d += `L${u(anchors[0]!.p)}`;
  for (let i = 1; i < anchors.length; i++) d += segment(anchors[i - 1]!, anchors[i]!);
  if (closed && anchors.length > 2) {
    const last = anchors[anchors.length - 1]!;
    if (!same(last.out, last.p) || !same(anchors[0]!.in, anchors[0]!.p)) d += segment(last, anchors[0]!);
    d += "Z";
  }
  return { ...box, d };
}

/** A new stroked path layer through the anchors (artboard units), as the pen tool draws it. */
export function penNode(path: AnchorPath, color: Color, width: number, id: NodeId = newNodeId()): ShapeNode | null {
  const box = anchorsPath(path);
  if (!box || box.d.length > LIMITS.pathChars) return null;
  return {
    id,
    type: "shape",
    name: "Pen path",
    transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: box.width,
    height: box.height,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: box.d },
    fill: null,
    stroke: { color, width: Math.max(0.5, Math.min(LIMITS.strokeWidthMax, width)), cap: "round" },
  };
}

const TOKEN = /([MLCZmlcz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

/**
 * The anchors of a path shape, in the shape's own units, when its path is one run of absolute moves, lines and
 * cubic curves (what the pen, the brush and shape combining write). Null for anything else: arcs, several runs,
 * relative commands.
 */
export function anchorsOf(doc: Doc, id: NodeId): AnchorPath | null {
  const node = doc.nodes[id];
  if (node?.type !== "shape" || node.geometry.kind !== "path") return null;
  const { width: w, height: h } = node;
  const tokens: Array<string | number> = [];
  for (const m of node.geometry.d.matchAll(TOKEN)) tokens.push(m[1] ?? Number(m[2]));
  const at = (x: number, y: number): Point => ({ x: (x - 0.5) * w, y: (y - 0.5) * h });
  const anchors: Anchor[] = [];
  let closed = false;
  let i = 0;
  let command = "";
  const nums = (n: number): number[] | null => {
    const out = tokens.slice(i, i + n);
    if (out.length < n || out.some((t) => typeof t !== "number")) return null;
    i += n;
    return out as number[];
  };
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (typeof t === "string") {
      command = t;
      i++;
      if (command === "Z") {
        if (closed || i < tokens.length) return null; // only one run, closed at the very end
        closed = true;
        continue;
      }
      if (command !== command.toUpperCase()) return null;
      if (command === "M" && anchors.length > 0) return null;
    } else if (!command || command === "Z") return null;
    if (command === "M" || command === "L") {
      const n = nums(2);
      if (!n) return null;
      anchors.push(corner(at(n[0]!, n[1]!)));
      if (command === "M") command = "L";
    } else if (command === "C") {
      const n = nums(6);
      if (!n || anchors.length === 0) return null;
      anchors[anchors.length - 1]!.out = at(n[0]!, n[1]!);
      const p = at(n[4]!, n[5]!);
      anchors.push({ p, in: at(n[2]!, n[3]!), out: p });
    }
  }
  if (anchors.length < 2) return null;
  // A closed path that returns to its start with a curve stores the start twice: fold it into one anchor.
  if (closed && anchors.length > 2) {
    const first = anchors[0]!;
    const last = anchors[anchors.length - 1]!;
    if (same(first.p, last.p)) {
      first.in = last.in;
      anchors.pop();
    }
  }
  return { anchors, closed };
}

/**
 * Puts edited anchors (in the shape's own units) back into the shape: new path data, and a box and centre that
 * fit the anchors, so the parts of the path that didn't move stay exactly where they were.
 */
export function pointsCommand(doc: Doc, id: NodeId, path: AnchorPath): Command | null {
  const node = doc.nodes[id];
  if (node?.type !== "shape" || node.geometry.kind !== "path") return null;
  const box = anchorsPath(path);
  if (!box || box.d.length > LIMITS.pathChars) return null;
  const local = fromTransform(node.transform);
  const centre = apply(local, { x: box.x, y: box.y });
  return {
    type: "update",
    id,
    patch: { geometry: { kind: "path", d: box.d }, width: box.width, height: box.height, transform: { ...node.transform, x: centre.x, y: centre.y } },
  };
}

/** The shape's own units to artboard units, and back. */
export function shapeToWorld(doc: Doc, id: NodeId): { toWorld: Mat; toLocal: Mat } | null {
  const toWorld = worldMatrix(doc, id);
  const toLocal = invert(toWorld);
  return toLocal ? { toWorld, toLocal } : null;
}

/** Moves one anchor (with both its handles) or one handle; with `mirror`, the opposite handle turns with it. */
export function moveAnchorPart(path: AnchorPath, index: number, part: "p" | "in" | "out", to: Point, mirror: boolean): AnchorPath {
  const anchors = path.anchors.map((a, i) => {
    if (i !== index) return a;
    if (part === "p") {
      const dx = to.x - a.p.x;
      const dy = to.y - a.p.y;
      return { p: to, in: { x: a.in.x + dx, y: a.in.y + dy }, out: { x: a.out.x + dx, y: a.out.y + dy } };
    }
    const other = part === "in" ? "out" : "in";
    const next = { ...a, [part]: to };
    if (mirror) next[other] = { x: 2 * a.p.x - to.x, y: 2 * a.p.y - to.y };
    return next;
  });
  return { ...path, anchors };
}

/** Anchors in artboard units, for drawing them on the overlay. */
export function anchorsInWorld(path: AnchorPath, m: Mat): AnchorPath {
  const f = (p: Point) => apply(m, p);
  return { ...path, anchors: path.anchors.map((a) => ({ p: f(a.p), in: f(a.in), out: f(a.out) })) };
}

