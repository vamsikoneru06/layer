import { LIMITS, type BlendMode, type Color, type Doc, type NodeId, type RetouchKind, type ShapeGeometry, type ShapeNode } from "@vash/schema";
import type { Command } from "./commands";
import { newNodeId } from "./insert";
import { apply, invert, type Point } from "./math";
import { distanceToSegment, flattenPath } from "./outline";
import type { EditMode } from "./policy";
import { drawOrder, parentOf, topLevelOf, worldMatrix } from "./scene";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

/**
 * Freehand drawing ("doodles"). A stroke is an ordinary shape layer: an unfilled path with a round-capped stroke, so
 * it selects, moves, resizes, undoes, styles and exports like any other shape. Points arrive in artboard units.
 */

export type BrushKind = "pen" | "marker" | "highlighter";

export interface Brush {
  kind: BrushKind;
  color: Color;
  /** Stroke width in artboard units. */
  width: number;
  /** 0 keeps every wobble; 1 irons the line into smooth curves. */
  smoothing: number;
}

/** Symmetry mode applied to live ink strokes around the document centre. */
export type MirrorMode = "none" | "horizontal" | "vertical" | "quad" | "mandala";

/** What a drag with the draw tool does: lay down a stroke, or erase/retouch parts under it. */
export interface DrawSettings {
  /** Lay down strokes, erase strokes, erase/restore parts of a photo, or paint blur/pixelate on a photo. */
  mode: "brush" | "eraser" | "photo-erase" | "photo-restore" | "photo-blur" | "photo-pixelate";
  brush: Brush;
  /** Eraser diameter in screen px, so it feels the same at every zoom. */
  eraserSize: number;
  /** When true, completed freehand strokes snap to clean lines, circles, rectangles or polygons when recognised. */
  snapToShape?: boolean;
  /** Live symmetry mirroring around the artboard centre while drawing ink strokes. */
  mirror?: MirrorMode;
}

/** How each brush looks: a highlighter is see-through and multiplies, so the text under it stays readable. */
export const BRUSH_LOOKS: Record<BrushKind, { name: string; width: number; opacity: number; blend: BlendMode }> = {
  pen: { name: "Pen stroke", width: 6, opacity: 1, blend: "normal" },
  marker: { name: "Marker stroke", width: 18, opacity: 1, blend: "normal" },
  highlighter: { name: "Highlight", width: 28, opacity: 0.45, blend: "multiply" },
};

export const DEFAULT_DRAW: DrawSettings = {
  mode: "brush",
  brush: { kind: "pen", color: "#1D1D1F", width: BRUSH_LOOKS.pen.width, smoothing: 0.5 },
  eraserSize: 24,
};

/** Averages each point with its neighbours (ends stay put), `window` points either side. */
export function smoothPoints(points: readonly Point[], window: number): Point[] {
  if (window <= 0 || points.length < 3) return [...points];
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    const reach = Math.min(window, i, points.length - 1 - i);
    let x = 0;
    let y = 0;
    for (let k = i - reach; k <= i + reach; k++) {
      x += points[k]!.x;
      y += points[k]!.y;
    }
    const n = 2 * reach + 1;
    return { x: x / n, y: y / n };
  });
}

/** Ramer-Douglas-Peucker: drops points that sit within `tolerance` of the line through their neighbours. */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (points.length < 3) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let far = -1;
    let farDist = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = distanceToSegment(points[i]!, points[a]!, points[b]!);
      if (d > farDist) {
        far = i;
        farDist = d;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

const fmt = (n: number): string => {
  const r = Math.round(n * 10000) / 10000;
  return Object.is(r, -0) ? "0" : String(r);
};

export interface PathBox {
  /** Unit-box path data, as shape geometry holds it. */
  d: string;
  /** Centre and size of the box in the same units as the points. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Unit-box path data through `points`: straight segments, or (with `curved`) a Catmull-Rom spline through them as
 * cubic curves. The box is at least 1 unit on each side, so a dot or a straight line still has a size.
 */
export function pathThrough(points: readonly Point[], curved: boolean): PathBox | null {
  if (points.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const x = (minX + maxX) / 2;
  const y = (minY + maxY) / 2;
  const left = x - width / 2;
  const top = y - height / 2;
  const u = (p: Point) => `${fmt((p.x - left) / width)} ${fmt((p.y - top) / height)}`;
  const first = points[0]!;
  if (points.length === 1) return { d: `M${u(first)}L${u(first)}`, x, y, width, height };
  let d = `M${u(first)}`;
  if (!curved || points.length === 2) {
    for (let i = 1; i < points.length; i++) d += `L${u(points[i]!)}`;
    return { d, x, y, width, height };
  }
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${u(c1)} ${u(c2)} ${u(p2)}`;
  }
  return { d, x, y, width, height };
}

/**
 * The path for a stroke through `points`, simplified until it fits the document's path-length limit.
 * `tolerance` is how far (in the points' units) a simplified line may stray from the drawn one.
 */
export function fitStroke(points: readonly Point[], smoothing: number, tolerance: number): PathBox | null {
  const s = Math.max(0, Math.min(1, smoothing));
  const smoothed = smoothPoints(points, Math.round(s * 6));
  let tol = tolerance * (1 + s * 4);
  for (let attempt = 0; attempt < 16; attempt++) {
    const box = pathThrough(simplify(smoothed, tol), s > 0);
    if (!box || box.d.length <= LIMITS.pathChars) return box;
    tol *= 1.6;
  }
  return null;
}

/** A new stroke layer through `points` (artboard units), drawn with `brush`. */
export function strokeNode(points: readonly Point[], brush: Brush, tolerance: number, id: NodeId = newNodeId()): ShapeNode | null {
  const box = fitStroke(points, brush.smoothing, tolerance);
  if (!box) return null;
  const look = BRUSH_LOOKS[brush.kind];
  return {
    id,
    type: "shape",
    name: look.name,
    transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: box.width,
    height: box.height,
    opacity: look.opacity,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: box.d },
    fill: null,
    stroke: { color: brush.color, width: Math.max(0.5, Math.min(LIMITS.strokeWidthMax, brush.width)), cap: "round" },
    ...(look.blend !== "normal" ? { blend: look.blend } : {}),
  };
}

/** Lines the eraser works on: unfilled, stroked path shapes (drawn strokes and plain lines) that are visible and unlocked. */
export function isErasable(doc: Doc, id: NodeId): boolean {
  const n = doc.nodes[id];
  if (n?.type !== "shape" || n.geometry.kind !== "path" || n.fill || !n.stroke || !n.visible || n.lock !== "free") return false;
  return doc.nodes[topLevelOf(doc, id)]?.lock === "free";
}

/** Points along a line no further apart than `step`. */
function resample(line: readonly Point[], step: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!;
    out.push(a);
    const b = line[i + 1];
    if (!b) break;
    const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / step);
    for (let k = 1; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

function nearEraser(p: Point, eraser: readonly Point[], reach: number): boolean {
  if (eraser.length === 1) return Math.hypot(p.x - eraser[0]!.x, p.y - eraser[0]!.y) <= reach;
  for (let i = 0; i + 1 < eraser.length; i++) if (distanceToSegment(p, eraser[i]!, eraser[i + 1]!) <= reach) return true;
  return false;
}

/**
 * Erases along `eraser` (a pointer path in artboard units, `radius` wide either side): every erasable line it
 * touches is cut where it passed, the pieces left become lines of their own (same look, same place in the layer
 * order) and a line erased entirely is deleted. Null when nothing was touched.
 */
export function eraseCommand(doc: Doc, eraser: readonly Point[], radius: number): Command | null {
  if (eraser.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of eraser) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const commands: Command[] = [];
  // Later layers first: editing one never shifts the index of an earlier sibling still to come.
  const order = [...drawOrder(doc)].reverse();
  for (const id of order) {
    if (!isErasable(doc, id)) continue;
    const node = doc.nodes[id] as ShapeNode;
    if (node.geometry.kind !== "path" || !node.stroke) continue;
    const m = worldMatrix(doc, id);
    const scale = Math.hypot(m[0], m[1]);
    const reach = radius + (node.stroke.width * scale) / 2;
    const { width: w, height: h } = node;
    const lines = flattenPath(node.geometry.d, 1).map((line) => line.map((q) => apply(m, { x: (q.x - 0.5) * w, y: (q.y - 0.5) * h })));
    const all = lines.flat();
    const lx = all.map((p) => p.x);
    const ly = all.map((p) => p.y);
    if (Math.max(...lx) < minX - reach || Math.min(...lx) > maxX + reach || Math.max(...ly) < minY - reach || Math.min(...ly) > maxY + reach) continue;
    const step = Math.max(0.5, radius / 3);
    let touched = false;
    const pieces: Point[][] = [];
    for (const line of lines) {
      let run: Point[] = [];
      for (const p of resample(line, step)) {
        if (nearEraser(p, eraser, reach)) {
          touched = true;
          if (run.length >= 2) pieces.push(run);
          run = [];
        } else run.push(p);
      }
      if (run.length >= 2) pieces.push(run);
    }
    if (!touched) continue;
    const parent = parentOf(doc, id);
    const siblings = parent ? (doc.nodes[parent]?.type === "group" ? (doc.nodes[parent] as { children: NodeId[] }).children : []) : doc.root;
    const index = siblings.indexOf(id);
    const pm = parent ? worldMatrix(doc, parent) : null;
    const toParent = pm ? invert(pm) : null;
    const parentScale = pm ? Math.hypot(pm[0], pm[1]) || 1 : 1;
    commands.push({ type: "delete", id });
    pieces.forEach((piece, k) => {
      const local = toParent ? piece.map((p) => apply(toParent, p)) : piece;
      const box = pathThrough(simplify(local, 0.3 / parentScale), false);
      if (!box || box.d.length > LIMITS.pathChars) return;
      const stroke = node.stroke!;
      commands.push({
        type: "insert",
        parent,
        index: index + k,
        nodes: [
          {
            ...node,
            id: newNodeId(),
            transform: { x: box.x, y: box.y, rotation: 0, scaleX: 1, scaleY: 1 },
            width: box.width,
            height: box.height,
            geometry: { kind: "path", d: box.d },
            stroke: { ...stroke, width: Math.min(LIMITS.strokeWidthMax, (stroke.width * scale) / parentScale) },
          },
        ],
      });
    });
  }
  return commands.length ? { type: "batch", commands } : null;
}

/** Where a world point falls on a frame's photo, as fractions of the photo's width and height. */
export function photoFraction(doc: Doc, id: NodeId, world: Point): Point | null {
  const node = doc.nodes[id];
  if (node?.type !== "frame" || !node.content) return null;
  const asset = doc.assets[node.content.assetId];
  if (!asset || !("width" in asset) || !asset.width || !asset.height) return null;
  const inv = invert(worldMatrix(doc, id));
  if (!inv) return null;
  const local = apply(inv, world);
  const scale = Math.max(node.width / asset.width, node.height / asset.height) * node.content.scale;
  const dw = asset.width * scale;
  const dh = asset.height * scale;
  return { x: (local.x - node.content.offsetX + dw / 2) / dw, y: (local.y - node.content.offsetY + dh / 2) / dh };
}

/** The photo's drawn width in world units, to turn a brush size into a fraction of the photo. */
function photoWorldWidth(doc: Doc, id: NodeId): number {
  const node = doc.nodes[id];
  if (node?.type !== "frame" || !node.content) return 0;
  const asset = doc.assets[node.content.assetId];
  if (!asset || !("width" in asset) || !asset.width || !asset.height) return 0;
  const m = worldMatrix(doc, id);
  return asset.width * Math.max(node.width / asset.width, node.height / asset.height) * node.content.scale * Math.hypot(m[0], m[1]);
}

export const PHOTO_ERASE_FULL = "This photo has as many eraser strokes as it can hold. Undo some, or duplicate the photo and keep going.";

/** Samples `points` in photo fraction coordinates with simplified thickness `size`. */
function samplePhotoStroke(doc: Doc, id: NodeId, points: readonly Point[], radius: number): { size: number; points: number[] } | null {
  const width = photoWorldWidth(doc, id);
  if (width <= 0) return null;
  const size = Math.min(1, Math.max(0.0001, (radius * 2) / width));
  const local = points.map((p) => photoFraction(doc, id, p)).filter((p): p is Point => p !== null);
  if (local.length === 0) return null;
  let tolerance = size * 0.05;
  let kept = simplify(local, tolerance);
  while (kept.length * 2 > LIMITS.erasePoints) kept = simplify(local, (tolerance *= 2));
  const clamp = (v: number) => Math.min(2, Math.max(-1, Math.round(v * 1e5) / 1e5));
  const flat = kept.length === 1 ? [clamp(kept[0]!.x), clamp(kept[0]!.y)] : kept.flatMap((p) => [clamp(p.x), clamp(p.y)]);
  return { size, points: flat };
}

/**
 * Adds one eraser (or restore) stroke to a photo: `points` are where the pointer went, in world units, and `radius`
 * the brush's in world units. The stroke is stored in the photo's own fractions, so it stays on the same part of
 * the photo when the frame is moved, resized or the photo panned. Null when the frame has no photo or is full.
 */
export function photoEraseCommand(doc: Doc, id: NodeId, points: readonly Point[], radius: number, restore: boolean): Command | null {
  const node = doc.nodes[id];
  if (node?.type !== "frame" || !node.content || points.length === 0) return null;
  const strokes = node.erase ?? [];
  if (strokes.length >= LIMITS.eraseStrokes) return null;
  const sampled = samplePhotoStroke(doc, id, points, radius);
  if (!sampled) return null;
  return { type: "update", id, patch: { erase: [...strokes, { restore, ...sampled }] } };
}

/** Adds one blur, pixelate or restore retouch stroke over a photo. */
export function photoRetouchCommand(doc: Doc, id: NodeId, points: readonly Point[], radius: number, kind: RetouchKind): Command | null {
  const node = doc.nodes[id];
  if (node?.type !== "frame" || !node.content || points.length === 0) return null;
  const strokes = node.retouch ?? [];
  if (strokes.length >= LIMITS.eraseStrokes) return null;
  const sampled = samplePhotoStroke(doc, id, points, radius);
  if (!sampled) return null;
  return { type: "update", id, patch: { retouch: [...strokes, { kind, ...sampled }] } };
}

export interface RecognizedShape {
  kind: "line" | "ellipse" | "rect" | "triangle" | "polygon";
  geometry: ShapeGeometry;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

/**
 * Attempts to recognise a freehand doodle (`points` in artboard units) as a straight line, ellipse/circle,
 * rectangle, triangle or regular polygon. Returns null when the stroke does not look like a simple shape.
 */
export function recognizeDoodle(points: readonly Point[]): RecognizedShape | null {
  if (points.length < 2) return null;
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag < 8) return null;

  const first = points[0]!;
  const last = points[points.length - 1]!;
  const endDist = Math.hypot(last.x - first.x, last.y - first.y);

  // 1. Straight line check (open stroke with endpoints well apart and small deviation).
  if (endDist > diag * 0.55) {
    let maxDev = 0;
    for (const p of points) maxDev = Math.max(maxDev, distanceToSegment(p, first, last));
    if (maxDev <= Math.max(4, endDist * 0.08)) {
      let a = first;
      let b = last;
      const angle = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
      if (angle < 6 || Math.abs(angle - 180) < 6) {
        const midY = (a.y + b.y) / 2;
        a = { x: a.x, y: midY };
        b = { x: b.x, y: midY };
      } else if (Math.abs(angle - 90) < 6) {
        const midX = (a.x + b.x) / 2;
        a = { x: midX, y: a.y };
        b = { x: midX, y: b.y };
      }
      const box = pathThrough([a, b], false);
      if (box) return { kind: "line", geometry: { kind: "path", d: box.d }, x: box.x, y: box.y, width: box.width, height: box.height, rotation: 0 };
    }
  }

  // Closed shape checks require the ends to approach each other relative to the stroke's size.
  if (endDist > diag * 0.42 || points.length < 6) return null;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(4, w / 2);
  const ry = Math.max(4, h / 2);

  // Sample normalized radial error to an ellipse inscribed in the bounding box.
  const radErrors = points.map((p) => Math.abs(Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) - 1));
  const avgRadErr = radErrors.reduce((s, v) => s + v, 0) / radErrors.length;
  if (avgRadErr < 0.14) {
    return { kind: "ellipse", geometry: { kind: "ellipse" }, x: cx, y: cy, width: w, height: h, rotation: 0 };
  }

  // Polygon corner count via Ramer-Douglas-Peucker on a closed ring.
  const closed = [...points, first];
  const poly = simplify(closed, diag * 0.08);
  const corners = poly.length > 1 ? poly.slice(0, -1) : poly;

  // Enclosed shoelace area vs bounding box area distinguishes rectangles (~1) from triangles/diamonds (~0.5).
  let area2 = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    area2 += a.x * b.y - b.x * a.y;
  }
  const area = Math.abs(area2) / 2;
  const fillRatio = area / Math.max(1, w * h);

  if (corners.length === 4 && fillRatio > 0.72) {
    return { kind: "rect", geometry: { kind: "rect", cornerRadius: 0 }, x: cx, y: cy, width: w, height: h, rotation: 0 };
  }
  if (corners.length === 3 || (corners.length === 4 && fillRatio <= 0.62 && fillRatio > 0.3)) {
    const sides = corners.length === 3 ? 3 : 4;
    if (sides === 3) return { kind: "triangle", geometry: { kind: "polygon", sides: 3 }, x: cx, y: cy, width: w, height: h, rotation: 0 };
    return { kind: "polygon", geometry: { kind: "polygon", sides: 4 }, x: cx, y: cy, width: w, height: h, rotation: 0 };
  }
  if (corners.length >= 5 && corners.length <= 8) {
    return { kind: "polygon", geometry: { kind: "polygon", sides: corners.length }, x: cx, y: cy, width: w, height: h, rotation: 0 };
  }
  return null;
}

const RECOGNIZED_NAME: Record<RecognizedShape["kind"], string> = {
  line: "Line",
  ellipse: "Ellipse",
  rect: "Rectangle",
  triangle: "Triangle",
  polygon: "Polygon",
};

/** Turns a recognised doodle into a clean ShapeNode using `brush`, or null if not recognised. */
export function recognizedShapeNode(points: readonly Point[], brush: Brush, id: NodeId = newNodeId()): ShapeNode | null {
  const rec = recognizeDoodle(points);
  if (!rec) return null;
  const look = BRUSH_LOOKS[brush.kind];
  return {
    id,
    type: "shape",
    name: RECOGNIZED_NAME[rec.kind],
    transform: { x: rec.x, y: rec.y, rotation: rec.rotation, scaleX: 1, scaleY: 1 },
    width: Math.max(1, rec.width),
    height: Math.max(1, rec.height),
    opacity: look.opacity,
    visible: true,
    lock: "free",
    geometry: rec.geometry,
    fill: null,
    stroke: { color: brush.color, width: Math.max(0.5, Math.min(LIMITS.strokeWidthMax, brush.width)), cap: "round" },
    ...(look.blend !== "normal" ? { blend: look.blend } : {}),
  };
}

/** Returns mirrored polyline arms for `points` around `centre` according to `mirror`. */
export function mirroredPoints(points: readonly Point[], mirror: MirrorMode | undefined, centre: Point): Point[][] {
  if (!mirror || mirror === "none") return [[...points]];
  const flipX = (p: Point): Point => ({ x: 2 * centre.x - p.x, y: p.y });
  const flipY = (p: Point): Point => ({ x: p.x, y: 2 * centre.y - p.y });
  if (mirror === "horizontal") return [[...points], points.map(flipX)];
  if (mirror === "vertical") return [[...points], points.map(flipY)];
  if (mirror === "quad") return [[...points], points.map(flipX), points.map(flipY), points.map((p) => flipY(flipX(p)))];
  // 8-arm radial mandala symmetry around the artboard centre.
  const arms: Point[][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    arms.push(
      points.map((p) => {
        const dx = p.x - centre.x;
        const dy = p.y - centre.y;
        return { x: centre.x + dx * c - dy * s, y: centre.y + dx * s + dy * c };
      }),
    );
  }
  return arms;
}

/** Converts a selected hand-drawn path layer into a clean recognised shape, if it matches one. */
export function planRecognizeShape(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length !== 1) return refuse("Select one doodle stroke to recognise.");
  const node = doc.nodes[roots[0]!];
  if (node?.type !== "shape" || node.geometry.kind !== "path") return refuse("Select a drawn path layer.");
  const m = worldMatrix(doc, node.id);
  const lines = flattenPath(node.geometry.d, 2);
  const pts = lines[0]?.map((p) => apply(m, { x: (p.x - 0.5) * node.width, y: (p.y - 0.5) * node.height })) ?? [];
  const rec = recognizeDoodle(pts);
  if (!rec) return refuse("Could not recognise a geometric shape from this stroke.");
  return checked(
    doc,
    {
      type: "update",
      id: node.id,
      patch: {
        name: RECOGNIZED_NAME[rec.kind],
        geometry: rec.geometry,
        transform: { x: rec.x, y: rec.y, rotation: rec.rotation, scaleX: 1, scaleY: 1 },
        width: Math.max(1, rec.width),
        height: Math.max(1, rec.height),
      },
    },
    mode,
    [node.id],
    `Recognised ${RECOGNIZED_NAME[rec.kind].toLowerCase()}.`,
  );
}
