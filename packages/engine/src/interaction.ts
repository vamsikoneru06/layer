import { LIMITS, type Doc, type FrameContent, type NodeId, type RetouchKind, type Transform } from "@vash/schema";
import type { Command } from "./commands";
import { anchorsOf, anchorsInWorld, corner, moveAnchorPart, penNode, pointsCommand, smooth, type AnchorPath } from "./pen";
import { DEFAULT_DRAW, eraseCommand, mirroredPoints, PHOTO_ERASE_FULL, photoEraseCommand, photoRetouchCommand, recognizedShapeNode, strokeNode, type DrawSettings } from "./draw";
import type { EditorCore } from "./editor-core";
import { handleAt, HANDLE_DIRECTIONS, HANDLE_TOUCH_RADIUS, selectionFrame, type Handle, type ResizeHandle } from "./handles";
import { hitTest, nodesInBox, worldBounds } from "./hit-test";
import { aabb, apply, boxCorners, invert, multiply, rotation as rotationMat, skew as skewMat, type Box, type Mat, type Point } from "./math";
import { newNodeId } from "./insert";
import { frameAt, inFrame, swapPhotos, zoomPhoto } from "./photos";
import { drawOrder, parentOf, topLevelOf, worldMatrix } from "./scene";
import { createSnapper, measureDistanceLines, spacingSnap, type Guide, type SpacingIndicator, type Snapper } from "./snapping";
import { toWorld, zoomAt } from "./viewport";
import { planSlicePath } from "./vector-craft";

/** A pointer event in CSS px relative to the canvas. `button`: 0 primary, 1 middle. */
export interface PointerInput {
  x: number;
  y: number;
  button: number;
  shift: boolean;
  alt: boolean;
  /** A finger rather than a mouse or pen: handles reach further and a press must travel further to become a move. */
  touch?: boolean;
}

export interface WheelInput {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  /** Ctrl/⌘ held or a trackpad pinch: zoom instead of pan. */
  zoom: boolean;
}

/**
 * What a primary drag does. `select` (the default) selects, moves and resizes layers; `hand` only pans the view;
 * `draw` lays down freehand strokes or erases them (see draw.ts).
 * A view setting like the viewport: not part of the document, so not in the undo history.
 */
export type Tool = "select" | "hand" | "draw" | "pen" | "eyedropper" | "lasso" | "knife";

function pointInPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x, yi = poly[i]!.y;
    const xj = poly[j]!.x, yj = poly[j]!.y;
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Top-level visible layers whose centre or bounding box corners fall inside the lasso polygon. */
export function nodesInPolygon(doc: Doc, poly: readonly Point[]): NodeId[] {
  if (poly.length < 3) return [];
  const out: NodeId[] = [];
  for (const id of drawOrder(doc)) {
    const n = doc.nodes[id];
    if (!n || !n.visible) continue;
    const top = topLevelOf(doc, id);
    if (out.includes(top)) continue;
    const b = worldBounds(doc, top);
    if (!b) continue;
    const samples: Point[] = [
      { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: b.maxY },
      { x: b.minX, y: b.maxY },
    ];
    if (samples.some((pt) => pointInPolygon(pt, poly))) out.push(top);
  }
  return out;
}

export interface Interaction {
  pointerDown(e: PointerInput): void;
  pointerMove(e: PointerInput): void;
  pointerUp(e: PointerInput): void;
  wheel(e: WheelInput): void;
  /** Space held: primary drags pan the canvas. */
  setSpace(held: boolean): void;
  /** Alt held: shows distance measurements from the selection to the hovered layer or artboard. */
  setAlt(held: boolean): void;
  /** The pointer tool. Changing it ends nothing in progress; it applies to the next press. */
  setTool(tool: Tool): void;
  tool(): Tool;
  /** The draw tool's brush and eraser. Applies to the next stroke. */
  setDraw(settings: DrawSettings): void;
  draw(): DrawSettings;
  cancel(): void;
  /** Ends the path the pen is drawing (kept when it has two points or more). False when none was being drawn. */
  finishPen(): boolean;
  /** CSS cursor for the current pointer position / drag. */
  cursor(): string;
}

/** Screen px a press must travel before it becomes a move. */
const DRAG_THRESHOLD = 3;
const TOUCH_DRAG_THRESHOLD = 8;
const SNAP_PX = 6;
const NO_SNAP = { dx: 0, dy: 0, guides: [] as Guide[] };
const MIN_SIZE = 1;
/** Tolerance for "exactly equal" spacing once a move has been placed, in design px. */
const SPACING_EXACT = 1e-6;

interface Start {
  transform: Transform;
  width: number;
  height: number;
  world: Mat;
  /** Parent world → local linear inverse, for converting world deltas into the node's parent space. */
  parentInverse: Mat;
}

type Drag =
  | { kind: "press"; at: Point; ids: NodeId[] }
  | { kind: "move"; at: Point; ids: NodeId[]; starts: Map<NodeId, Start>; box: Box; snapper: Snapper; others: Box[] | null }
  | { kind: "resize"; handle: ResizeHandle; id: NodeId; start: Start; snapper: Snapper | null }
  | { kind: "rotate"; id: NodeId; start: Start; centre: Point; fromAngle: number }
  | { kind: "marquee"; from: Point; base: NodeId[] }
  | { kind: "lasso"; points: Point[]; base: NodeId[] }
  | { kind: "knife"; from: Point; to: Point }
  | { kind: "pan"; last: Point }
  /** Crop mode: moving the photo inside its frame (`linear` maps world deltas into the frame). */
  | { kind: "photo"; id: NodeId; at: Point; start: FrameContent; linear: Mat }
  /** Draw tool: a stroke being laid down (previewed as the layer(s) `ids`). */
  | { kind: "ink"; ids: NodeId[]; points: Point[]; index: number }
  /** Draw tool with the eraser: the pointer's path so far. */
  | { kind: "erase"; points: Point[] }
  /** Draw tool painting a photo away (or back): the frame and the pointer's path so far. */
  | { kind: "photoErase"; id: NodeId; points: Point[]; restore: boolean }
  /** Draw tool painting blur or pixelate over a photo. */
  | { kind: "photoRetouch"; id: NodeId; points: Point[]; mode: RetouchKind }
  /** Pen tool: dragging out the handles of the anchor just placed. */
  | { kind: "penHandle"; at: Point }
  /** Point editing: dragging an anchor or one of its handles. `path` is in the shape's units, from before the drag. */
  | { kind: "point"; id: NodeId; index: number; part: "p" | "in" | "out"; path: AnchorPath; toLocal: Mat; mirror: boolean };

/** How long scrolling must pause before a crop-mode zoom is committed as one undo step. */
const WHEEL_COMMIT_MS = 400;

const CURSORS: Record<ResizeHandle, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" };

const shiftBox = (b: Box, dx: number, dy: number): Box => ({ minX: b.minX + dx, minY: b.minY + dy, maxX: b.maxX + dx, maxY: b.maxY + dy });

/**
 * World bounds of each visible top-level layer that is not being dragged. A group's visible children are merged
 * into one box, so the group is measured as a whole (the same leaves the snapper uses for its targets).
 */
function otherLayerBounds(doc: Doc, dragged: readonly NodeId[]): Box[] {
  const skip = new Set(dragged);
  const byTop = new Map<NodeId, Box>();
  for (const id of drawOrder(doc)) {
    const top = topLevelOf(doc, id);
    const b = skip.has(top) ? null : worldBounds(doc, id);
    if (!b) continue;
    const seen = byTop.get(top);
    byTop.set(
      top,
      seen ? { minX: Math.min(seen.minX, b.minX), minY: Math.min(seen.minY, b.minY), maxX: Math.max(seen.maxX, b.maxX), maxY: Math.max(seen.maxY, b.maxY) } : b,
    );
  }
  return [...byTop.values()];
}

export function createInteraction(core: EditorCore, hooks?: { onEyedrop?: (pt: Point) => void }): Interaction {
  let drag: Drag | null = null;
  let space = false;
  let lastPointer: PointerInput | null = null;
  let tool: Tool = "select";
  let drawing: DrawSettings = DEFAULT_DRAW;
  let hoverHandle: Handle | null = null;
  let hoverPhoto = false;
  let wheelTimer: ReturnType<typeof setTimeout> | null = null;
  /** The path the pen is drawing: its layer id, anchors in artboard units, and where in the stack it goes. */
  let pen: { id: NodeId; path: AnchorPath; index: number } | null = null;

  /** Commits a crop-mode scroll zoom still waiting for the scroll to pause. */
  function flushWheel(): void {
    if (!wheelTimer) return;
    clearTimeout(wheelTimer);
    wheelTimer = null;
    if (core.history.inTransaction) core.commitTransaction();
  }

  function beginPhotoDrag(id: NodeId, at: Point): void {
    const node = core.doc.nodes[id];
    if (node?.type !== "frame" || !node.content) return;
    const w = worldMatrix(core.doc, id);
    core.beginTransaction();
    drag = { kind: "photo", id, at, start: node.content, linear: invert([w[0], w[1], w[2], w[3], 0, 0]) ?? [1, 0, 0, 1, 0, 0] };
  }

  function photoTo(d: Extract<Drag, { kind: "photo" }>, e: PointerInput): void {
    const p = world(e);
    const delta = apply(d.linear, { x: p.x - d.at.x, y: p.y - d.at.y });
    const cmd = zoomPhoto(core.doc, d.id, { offsetX: d.start.offsetX + delta.x, offsetY: d.start.offsetY + delta.y });
    if (cmd && !core.preview(cmd)) return finish(false);
    // Outline the frame the photo would be swapped into if dropped here.
    const over = frameAt(core.doc, p);
    const target = over && over !== d.id ? over : null;
    if (core.getState().hover !== target) core.setChrome({ hover: target });
  }

  const view = () => core.getState().viewport;
  const world = (e: Point) => toWorld(view(), e);

  function startOf(id: NodeId): Start {
    const doc = core.doc;
    const node = doc.nodes[id]!;
    const parent = parentOf(doc, id);
    const pw = parent ? worldMatrix(doc, parent) : ([1, 0, 0, 1, 0, 0] as const);
    const linear = invert([pw[0], pw[1], pw[2], pw[3], 0, 0]) ?? ([1, 0, 0, 1, 0, 0] as const);
    return { transform: node.transform, width: node.width, height: node.height, world: worldMatrix(doc, id), parentInverse: linear };
  }

  function singleHandle(e: PointerInput): Handle | null {
    const s = core.getState();
    if (s.selection.length !== 1) return null;
    const frame = selectionFrame(s.doc, s.selection);
    return frame ? handleAt(frame, s.viewport, e, { layoutLocked: s.layoutLocked, radius: e.touch ? HANDLE_TOUCH_RADIUS : undefined }) : null;
  }

  function beginMove(d: Extract<Drag, { kind: "press" }>): Drag {
    const doc = core.doc;
    const starts = new Map(d.ids.map((id) => [id, startOf(id)]));
    const corners = d.ids.flatMap((id) => boxCorners(doc.nodes[id]!.width, doc.nodes[id]!.height, worldMatrix(doc, id)));
    core.beginTransaction();
    core.setChrome({ dragging: true, hover: null });
    // Equal spacing is part of object snapping, so it is off when objects snapping is off.
    const others = core.snapOptions.objects ? otherLayerBounds(doc, d.ids) : null;
    return { kind: "move", at: d.at, ids: d.ids, starts, box: aabb(corners), snapper: createSnapper(doc, new Set(d.ids), core.snapOptions), others };
  }

  function moveTo(d: Extract<Drag, { kind: "move" }>, e: PointerInput): void {
    const p = world(e);
    const threshold = SNAP_PX / view().zoom;
    let dx = p.x - d.at.x;
    let dy = p.y - d.at.y;
    // The editor preference turns all snapping off; the snap options pick which kinds apply.
    const snapping = core.getState().prefs.snapping;
    const snap = snapping ? d.snapper.snapBox(shiftBox(d.box, dx, dy), threshold) : NO_SNAP;
    dx += snap.dx;
    dy += snap.dy;
    let spacing: SpacingIndicator[] = [];
    if (d.others && snapping) {
      // Equal spacing only fills the axes that snapBox left free: an axis with a guide has already snapped.
      const freeX = snap.guides.every((g) => g.axis !== "x");
      const freeY = snap.guides.every((g) => g.axis !== "y");
      const equal = spacingSnap(shiftBox(d.box, dx, dy), d.others, threshold);
      dx += freeX ? equal.dx : 0;
      dy += freeY ? equal.dy : 0;
      // Mark the gaps where the layer finally lands, so a refused axis never shows a marker it did not use.
      spacing = spacingSnap(shiftBox(d.box, dx, dy), d.others, SPACING_EXACT).indicators;
    }
    const commands: Command[] = [];
    for (const [id, s] of d.starts) {
      const local = apply(s.parentInverse, { x: dx, y: dy });
      commands.push({ type: "update", id, patch: { transform: { ...s.transform, x: s.transform.x + local.x, y: s.transform.y + local.y } } });
    }
    if (!core.preview({ type: "batch", commands })) return finish(false);
    const hud = e.alt ? { dx, dy, dist: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI, at: p } : null;
    core.setChrome({ guides: snap.guides, spacing, measureHud: hud });
  }

  function resizeTo(d: Extract<Drag, { kind: "resize" }>, e: PointerInput): void {
    const { start: s, handle } = d;
    const dir = HANDLE_DIRECTIONS[handle];
    let pointer = world(e);
    let guides: Guide[] = [];
    if (d.snapper && core.getState().prefs.snapping) {
      // Axis-aligned layers snap the dragged edge(s).
      const threshold = SNAP_PX / view().zoom;
      const sx = dir.x !== 0 ? d.snapper.snapValue("x", pointer.x, threshold) : null;
      const sy = dir.y !== 0 ? d.snapper.snapValue("y", pointer.y, threshold) : null;
      pointer = { x: sx?.value ?? pointer.x, y: sy?.value ?? pointer.y };
      guides = [sx?.guide, sy?.guide].filter((g): g is Guide => Boolean(g));
    }
    const inv = invert(s.world);
    if (!inv) return;
    const p = apply(inv, pointer);
    const anchor = e.alt ? { x: 0, y: 0 } : { x: (-dir.x * s.width) / 2, y: (-dir.y * s.height) / 2 };
    const span = (axis: "x" | "y", size: number) => {
      const d0 = dir[axis];
      if (d0 === 0) return size;
      const raw = e.alt ? 2 * p[axis] * d0 : (p[axis] - anchor[axis]) * d0;
      return Math.max(MIN_SIZE, raw);
    };
    let width = span("x", s.width);
    let height = span("y", s.height);
    if (e.shift && dir.x !== 0 && dir.y !== 0) {
      const f = Math.max(width / s.width, height / s.height);
      width = Math.max(MIN_SIZE, s.width * f);
      height = Math.max(MIN_SIZE, s.height * f);
    }
    // New centre in the node's unscaled local space, then into the parent's space.
    const centre = e.alt ? { x: 0, y: 0 } : { x: dir.x === 0 ? 0 : anchor.x + (dir.x * width) / 2, y: dir.y === 0 ? 0 : anchor.y + (dir.y * height) / 2 };
    const t = s.transform;
    const rs = multiply(rotationMat(t.rotation), skewMat(t.skewX ?? 0, t.skewY ?? 0));
    const offset = apply(rs, { x: centre.x * t.scaleX, y: centre.y * t.scaleY });
    const ok = core.preview({ type: "update", id: d.id, patch: { width, height, transform: { ...t, x: t.x + offset.x, y: t.y + offset.y } } });
    if (!ok) return finish(false);
    core.setChrome({ guides });
  }

  function rotateTo(d: Extract<Drag, { kind: "rotate" }>, e: PointerInput): void {
    const p = world(e);
    const angle = (Math.atan2(p.y - d.centre.y, p.x - d.centre.x) * 180) / Math.PI;
    let next = d.start.transform.rotation + angle - d.fromAngle;
    if (e.shift) next = Math.round(next / 15) * 15;
    next = ((((next + 180) % 360) + 360) % 360) - 180;
    if (!core.preview({ type: "update", id: d.id, patch: { transform: { ...d.start.transform, rotation: next } } })) finish(false);
  }

  /** How far a fitted stroke may stray from the pointer's path: about half a screen pixel. */
  const inkTolerance = () => 0.5 / view().zoom;
  const eraserRadius = () => drawing.eraserSize / 2 / view().zoom;

  function inkTo(d: Extract<Drag, { kind: "ink" }>): void {
    const ab = core.doc.artboard;
    const arms = mirroredPoints(d.points, drawing.mirror, { x: ab.width / 2, y: ab.height / 2 });
    const nodes = arms.flatMap((pts, i) => {
      const id = d.ids[i];
      if (!id) return [];
      const n = strokeNode(pts, drawing.brush, inkTolerance(), id);
      return n ? [n] : [];
    });
    if (nodes.length === 0) return;
    if (!core.preview({ type: "insert", nodes, parent: null, index: d.index })) finish(false);
  }

  function eraseTo(d: Extract<Drag, { kind: "erase" }>): void {
    const base = core.history.baseDoc ?? core.doc;
    const cmd = eraseCommand(base, d.points, eraserRadius());
    if (cmd && !core.preview(cmd)) finish(false);
  }

  function photoEraseTo(d: Extract<Drag, { kind: "photoErase" }>): void {
    const base = core.history.baseDoc ?? core.doc;
    const node = base.nodes[d.id];
    const commands: Command[] = [];
    if (!d.restore || node?.type !== "frame" || node.erase?.length) {
      const cmd = photoEraseCommand(base, d.id, d.points, eraserRadius(), d.restore);
      if (cmd) commands.push(cmd);
    }
    if (d.restore && node?.type === "frame" && node.retouch?.length) {
      const cmd = photoRetouchCommand(base, d.id, d.points, eraserRadius(), "restore");
      if (cmd) commands.push(cmd);
    }
    if (commands.length === 0) {
      core.setChrome({ notice: PHOTO_ERASE_FULL });
      return finish(false);
    }
    const batchCmd: Command = commands.length === 1 ? commands[0]! : { type: "batch", commands };
    if (!core.preview(batchCmd)) finish(false);
  }

  function photoRetouchTo(d: Extract<Drag, { kind: "photoRetouch" }>): void {
    const base = core.history.baseDoc ?? core.doc;
    const cmd = photoRetouchCommand(base, d.id, d.points, eraserRadius(), d.mode);
    if (!cmd) {
      core.setChrome({ notice: PHOTO_ERASE_FULL });
      return finish(false);
    }
    if (!core.preview(cmd)) finish(false);
  }

  /** Screen px within which a press picks up a pen anchor or a handle. */
  const ANCHOR_REACH = 8;

  function previewPen(): void {
    if (!pen) return;
    const node = penNode(pen.path, drawing.brush.color, drawing.brush.width, pen.id);
    if (node && !core.preview({ type: "insert", nodes: [node], parent: null, index: pen.index })) {
      endPen(false);
      return;
    }
    core.setChrome({ penPath: pen.path });
  }

  function endPen(keep: boolean): boolean {
    const p = pen;
    if (!p) return false;
    pen = null;
    if (drag?.kind === "penHandle") drag = null;
    if (keep && p.path.anchors.length >= 2) {
      core.commitTransaction();
      core.select([p.id]);
    } else core.cancelTransaction();
    core.setChrome({ penPath: null });
    return true;
  }

  function penDown(p: Point): void {
    const s = core.getState();
    if (pen) {
      const first = pen.path.anchors[0]!;
      const near = Math.hypot(p.x - first.p.x, p.y - first.p.y) * view().zoom <= ANCHOR_REACH;
      if (near && pen.path.anchors.length >= 3) {
        pen.path = { ...pen.path, closed: true };
        previewPen();
        endPen(true);
        return;
      }
      pen.path = { ...pen.path, anchors: [...pen.path.anchors, corner(p)] };
    } else {
      const max = s.doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
      if (Object.keys(s.doc.nodes).length >= max) {
        core.setChrome({ notice: `A design can have up to ${max} layers.` });
        return;
      }
      if (s.selection.length) core.select([]);
      core.beginTransaction();
      pen = { id: newNodeId(), path: { anchors: [corner(p)], closed: false }, index: s.doc.root.length };
    }
    drag = { kind: "penHandle", at: p };
    previewPen();
  }

  /** The anchor or handle of the point-edited shape under the pointer, nearest first. */
  function anchorPartAt(id: NodeId, e: PointerInput): { index: number; part: "p" | "in" | "out"; path: AnchorPath; toLocal: Mat } | null {
    const doc = core.doc;
    const path = anchorsOf(doc, id);
    const toWorld = worldMatrix(doc, id);
    const toLocal = invert(toWorld);
    if (!path || !toLocal) return null;
    const p = world(e);
    const reach = ANCHOR_REACH / view().zoom;
    let best: { index: number; part: "p" | "in" | "out"; d: number } | null = null;
    path.anchors.forEach((a, index) => {
      for (const part of ["p", "in", "out"] as const) {
        const q = apply(toWorld, a[part]);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        // Anchors win over handles sitting on them.
        if (d <= reach && (!best || d < best.d - (part === "p" ? 0.01 : 0))) best = { index, part, d };
      }
    });
    const b = best as { index: number; part: "p" | "in" | "out"; d: number } | null;
    return b ? { index: b.index, part: b.part, path, toLocal } : null;
  }

  function pointTo(d: Extract<Drag, { kind: "point" }>, e: PointerInput): void {
    const base = core.history.baseDoc ?? core.doc;
    const next = moveAnchorPart(d.path, d.index, d.part, apply(d.toLocal, world(e)), d.mirror && !e.alt);
    const cmd = pointsCommand(base, d.id, next);
    if (!cmd || !core.preview(cmd)) return finish(false);
    core.setChrome({ penPath: anchorsInWorld(next, worldMatrix(base, d.id)) });
  }

  /** The photo frame under a point, for the photo eraser. */
  function photoAt(doc: Doc, p: Point): NodeId | null {
    const hit = hitTest(doc, p);
    const node = hit ? doc.nodes[hit] : undefined;
    return node?.type === "frame" && node.content ? node.id : null;
  }

  function showBrush(e: PointerInput | null): void {
    const brush = e && tool === "draw" && drawing.mode !== "brush" ? { at: world(e), radius: eraserRadius() } : null;
    const now = core.getState().brush;
    if (brush || now) core.setChrome({ brush });
  }

  function finish(commit: boolean): void {
    const d = drag;
    drag = null;
    if (d?.kind === "ink" && commit && drawing.snapToShape && (!drawing.mirror || drawing.mirror === "none")) {
      const snapped = recognizedShapeNode(d.points, drawing.brush, d.ids[0]!);
      if (snapped) core.preview({ type: "insert", nodes: [snapped], parent: null, index: d.index });
    }
    if (d && (d.kind === "move" || d.kind === "resize" || d.kind === "rotate" || d.kind === "photo" || d.kind === "ink" || d.kind === "erase" || d.kind === "photoErase" || d.kind === "photoRetouch" || d.kind === "point")) {
      if (commit) core.commitTransaction();
      else core.cancelTransaction();
    }
    if (d?.kind === "knife" && commit) {
      const plan = planSlicePath(core.doc, core.getState().selection, d.from, d.to, core.mode);
      if (plan.ok) {
        if (core.dispatch(plan.command)) {
          core.select(plan.select);
          if (plan.notice) core.setChrome({ notice: plan.notice });
        }
      } else {
        core.setChrome({ notice: plan.reason });
      }
    }
    core.setChrome({ dragging: false, guides: [], spacing: [], measureLines: [], measureHud: null, marquee: null, lassoPoints: null, knifeSegment: null });
  }

  return {
    pointerDown(e) {
      // The hand tool and Space both turn a primary drag into a pan, so nothing below sees the press.
      if (e.button === 1 || (e.button === 0 && (space || tool === "hand"))) {
        drag = { kind: "pan", last: { x: e.x, y: e.y } };
        return;
      }
      if (e.button !== 0) return;
      flushWheel();
      core.setChrome({ notice: null, measureLines: [] });
      const s = core.getState();
      if (tool === "eyedropper") {
        hooks?.onEyedrop?.({ x: e.x, y: e.y });
        return;
      }
      if (tool === "lasso") {
        const p = world(e);
        const base = e.shift ? [...s.selection] : [];
        if (!e.shift) core.select([]);
        drag = { kind: "lasso", points: [p], base };
        core.setChrome({ lassoPoints: [p] });
        return;
      }
      if (tool === "knife") {
        const p = world(e);
        drag = { kind: "knife", from: p, to: p };
        core.setChrome({ knifeSegment: [p, p] });
        return;
      }
      if (tool === "draw") {
        const p = world(e);
        if (drawing.mode === "eraser") {
          core.beginTransaction();
          const erasing: Drag = { kind: "erase", points: [p] };
          drag = erasing;
          showBrush(e);
          return eraseTo(erasing);
        }
        if (drawing.mode === "photo-erase" || drawing.mode === "photo-restore") {
          const id = photoAt(s.doc, p);
          if (!id) {
            core.setChrome({ notice: "Press on a photo to paint parts of it away or back." });
            return;
          }
          core.beginTransaction();
          const painting: Drag = { kind: "photoErase", id, points: [p], restore: drawing.mode === "photo-restore" };
          drag = painting;
          showBrush(e);
          return photoEraseTo(painting);
        }
        if (drawing.mode === "photo-blur" || drawing.mode === "photo-pixelate") {
          const id = photoAt(s.doc, p);
          if (!id) {
            core.setChrome({ notice: "Press on a photo to paint blur or pixelate over it." });
            return;
          }
          core.beginTransaction();
          const retouching: Drag = { kind: "photoRetouch", id, points: [p], mode: drawing.mode === "photo-blur" ? "blur" : "pixelate" };
          drag = retouching;
          showBrush(e);
          return photoRetouchTo(retouching);
        }
        const max = s.doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
        if (Object.keys(s.doc.nodes).length >= max) {
          core.setChrome({ notice: `A design can have up to ${max} layers.` });
          return;
        }
        if (s.selection.length) core.select([]);
        const count = drawing.mirror === "mandala" ? 8 : drawing.mirror === "quad" ? 4 : drawing.mirror === "horizontal" || drawing.mirror === "vertical" ? 2 : 1;
        const ids = Array.from({ length: count }, () => newNodeId());
        core.beginTransaction();
        const ink: Drag = { kind: "ink", ids, points: [p], index: s.doc.root.length };
        drag = ink;
        return inkTo(ink);
      }
      if (tool === "pen") return penDown(world(e));
      if (s.pointEditing) {
        const hit = s.selection.includes(s.pointEditing) ? anchorPartAt(s.pointEditing, e) : null;
        if (hit) {
          core.beginTransaction();
          const a = hit.path.anchors[hit.index]!;
          // A handle pulled from a smooth point keeps the curve smooth; Alt bends it into a corner.
          const mirror = hit.part !== "p" && Math.abs((a.in.x - a.p.x) * (a.out.y - a.p.y) - (a.in.y - a.p.y) * (a.out.x - a.p.x)) < 1e-6;
          drag = { kind: "point", id: s.pointEditing, ...hit, mirror };
          return;
        }
        core.setChrome({ pointEditing: null, penPath: null });
      }
      if (s.cropping) {
        const p = world(e);
        if (inFrame(s.doc, s.cropping, p)) return beginPhotoDrag(s.cropping, p);
        core.endCrop();
      }
      const handle = singleHandle(e);
      if (handle) {
        const id = s.selection[0]!;
        const start = startOf(id);
        core.beginTransaction();
        core.setChrome({ dragging: true, hover: null });
        if (handle === "rotate") {
          const centre = apply(start.world, { x: 0, y: 0 });
          const p = world(e);
          drag = { kind: "rotate", id, start, centre, fromAngle: (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI };
        } else {
          const axisAligned = Math.abs(start.world[1]) < 1e-9 && Math.abs(start.world[2]) < 1e-9;
          drag = { kind: "resize", handle, id, start, snapper: axisAligned ? createSnapper(s.doc, new Set([id]), core.snapOptions) : null };
        }
        return;
      }
      const p = world(e);
      const hit = hitTest(s.doc, p);
      if (!hit) {
        if (!e.shift) core.select([]);
        drag = { kind: "marquee", from: p, base: e.shift ? [...s.selection] : [] };
        return;
      }
      const target = topLevelOf(s.doc, hit);
      if (e.shift) {
        core.select(s.selection.includes(target) ? s.selection.filter((id) => id !== target) : [...s.selection, target]);
        return;
      }
      if (!s.selection.includes(target)) core.select([target]);
      drag = { kind: "press", at: p, ids: [...core.getState().selection] };
    },

    pointerMove(e) {
      lastPointer = e;
      const d = drag;
      if (!d) {
        const s = core.getState();
        if (tool === "draw") {
          if (s.hover || s.measureLines.length > 0) core.setChrome({ hover: null, measureLines: [] });
          showBrush(e);
          return;
        }
        if (tool === "hand") {
          // Nothing is hit or hovered with the hand, so the canvas shows no selection feedback.
          hoverHandle = null;
          hoverPhoto = false;
          if (s.hover || s.measureLines.length > 0) core.setChrome({ hover: null, measureLines: [] });
          return;
        }
        if (s.cropping) {
          hoverPhoto = inFrame(s.doc, s.cropping, world(e));
          hoverHandle = null;
          return;
        }
        hoverHandle = singleHandle(e);
        const hit = hoverHandle ? null : hitTest(s.doc, world(e));
        const hover = hit ? topLevelOf(s.doc, hit) : null;
        const measureLines = e.alt && tool === "select" && s.selection.length > 0 ? measureDistanceLines(s.doc, s.selection, hover) : [];
        const selBox = s.selection.length > 0 ? worldBounds(s.doc, s.selection[0]!) : null;
        const pt = world(e);
        const measureHud =
          e.alt && tool === "select" && selBox
            ? (() => {
                const cx = (selBox.minX + selBox.maxX) / 2;
                const cy = (selBox.minY + selBox.maxY) / 2;
                const dx = pt.x - cx;
                const dy = pt.y - cy;
                return { dx, dy, dist: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI, at: pt };
              })()
            : null;
        if (hover !== s.hover || measureLines.length > 0 || s.measureLines.length > 0 || measureHud !== null || s.measureHud !== null) {
          core.setChrome({ hover, measureLines, measureHud });
        }
        return;
      }
      switch (d.kind) {
        case "pan": {
          const v = view();
          core.setChrome({ viewport: { ...v, panX: v.panX + e.x - d.last.x, panY: v.panY + e.y - d.last.y } });
          d.last = { x: e.x, y: e.y };
          return;
        }
        case "press": {
          const p = world(e);
          if (Math.hypot(p.x - d.at.x, p.y - d.at.y) * view().zoom < (e.touch ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD)) return;
          const moving = beginMove(d);
          drag = moving;
          return moveTo(moving as Extract<Drag, { kind: "move" }>, e);
        }
        case "move":
          return moveTo(d, e);
        case "resize":
          return resizeTo(d, e);
        case "rotate":
          return rotateTo(d, e);
        case "photo":
          return photoTo(d, e);
        case "ink": {
          const p = world(e);
          const last = d.points[d.points.length - 1]!;
          if (Math.hypot(p.x - last.x, p.y - last.y) * view().zoom < 1) return;
          d.points.push(p);
          return inkTo(d);
        }
        case "erase":
          d.points.push(world(e));
          showBrush(e);
          return eraseTo(d);
        case "photoErase":
          d.points.push(world(e));
          showBrush(e);
          return photoEraseTo(d);
        case "photoRetouch":
          d.points.push(world(e));
          showBrush(e);
          return photoRetouchTo(d);
        case "penHandle": {
          if (!pen) return;
          const p = world(e);
          if (Math.hypot(p.x - d.at.x, p.y - d.at.y) * view().zoom < 2) return;
          const anchors = [...pen.path.anchors];
          anchors[anchors.length - 1] = smooth(d.at, p);
          pen.path = { ...pen.path, anchors };
          return previewPen();
        }
        case "point":
          return pointTo(d, e);
        case "marquee": {
          const p = world(e);
          const box = { minX: Math.min(d.from.x, p.x), minY: Math.min(d.from.y, p.y), maxX: Math.max(d.from.x, p.x), maxY: Math.max(d.from.y, p.y) };
          core.select([...d.base, ...nodesInBox(core.doc, box)]);
          core.setChrome({ marquee: box });
          return;
        }
        case "lasso": {
          const p = world(e);
          const last = d.points[d.points.length - 1]!;
          if (Math.hypot(p.x - last.x, p.y - last.y) * view().zoom < 3) return;
          d.points.push(p);
          core.select([...d.base, ...nodesInPolygon(core.doc, d.points)]);
          core.setChrome({ lassoPoints: [...d.points] });
          return;
        }
        case "knife": {
          const p = world(e);
          d.to = p;
          core.setChrome({ knifeSegment: [d.from, p] });
          return;
        }
      }
    },

    pointerUp(e) {
      const d = drag;
      if (d?.kind === "photo") {
        // Dropped on another frame: swap the two photos instead of moving this one.
        const over = frameAt(core.doc, world(e));
        if (over && over !== d.id) {
          drag = null;
          core.cancelTransaction();
          core.setChrome({ hover: null });
          const swap = swapPhotos(core.doc, d.id, over);
          if (swap && core.dispatch(swap)) core.select([over]);
          return;
        }
      }
      finish(true);
    },

    wheel(e) {
      const s = core.getState();
      const id = s.cropping;
      const node = id ? s.doc.nodes[id] : undefined;
      if (id && node?.type === "frame" && node.content && !drag && inFrame(s.doc, id, world(e))) {
        // Scrolling over the photo zooms it; one pause in scrolling = one undo step.
        if (!core.history.inTransaction) core.beginTransaction();
        const cmd = zoomPhoto(core.doc, id, { scale: node.content.scale * Math.exp(-e.deltaY * 0.01) });
        if (cmd) core.preview(cmd);
        if (wheelTimer) clearTimeout(wheelTimer);
        wheelTimer = setTimeout(flushWheel, WHEEL_COMMIT_MS);
        return;
      }
      const v = view();
      if (e.zoom) core.setChrome({ viewport: zoomAt(v, e, v.zoom * Math.exp(-e.deltaY * 0.01)) });
      else core.setChrome({ viewport: { ...v, panX: v.panX - e.deltaX, panY: v.panY - e.deltaY } });
    },

    setSpace(held) {
      space = held;
    },

    setAlt(held) {
      const s = core.getState();
      if (!held) {
        if (s.measureLines.length > 0 || s.measureHud) core.setChrome({ measureLines: [], measureHud: null });
        return;
      }
      if (!drag && tool === "select" && s.selection.length > 0 && lastPointer) {
        const hit = hitTest(s.doc, world(lastPointer));
        const hover = hit ? topLevelOf(s.doc, hit) : null;
        core.setChrome({ measureLines: measureDistanceLines(s.doc, s.selection, hover) });
      }
    },

    setTool(next) {
      if (next === tool) return;
      if (drag?.kind === "ink" || drag?.kind === "erase" || drag?.kind === "photoErase" || drag?.kind === "photoRetouch") finish(true);
      endPen(true);
      tool = next;
      hoverHandle = null;
      // Publishes the change, so the toolbar and the cursor update.
      core.setChrome({ hover: null, brush: null, measureLines: [] });
    },

    tool: () => tool,

    setDraw(next) {
      drawing = next;
      if (next.mode === "brush" && core.getState().brush) core.setChrome({ brush: null });
      core.setChrome({});
    },

    draw: () => drawing,

    cancel() {
      flushWheel();
      finish(false);
    },

    finishPen: () => endPen(true),

    cursor() {
      if (drag?.kind === "pan") return "grabbing";
      if (space || tool === "hand") return "grab";
      if (tool === "draw") return drawing.mode === "brush" ? "crosshair" : "none";
      if (tool === "pen" || tool === "eyedropper" || tool === "lasso" || tool === "knife") return "crosshair";
      if (drag?.kind === "point") return "grabbing";
      if (drag?.kind === "photo") return "grabbing";
      if (core.getState().cropping && hoverPhoto) return "grab";
      const h = drag?.kind === "resize" ? drag.handle : drag?.kind === "rotate" ? "rotate" : hoverHandle;
      if (h === "rotate") return "crosshair";
      if (h) return CURSORS[h];
      return drag?.kind === "move" ? "move" : "default";
    },
  };
}
