import type { Doc, NodeId } from "@vash/schema";
import { handlePositions, HANDLE_DIRECTIONS, selectionFrame, type ResizeHandle } from "./handles";
import type { GuideOverlayMode, MeasureHud } from "./editor-core";
import { boxCorners, type Box, type Point } from "./math";
import { photoExtent } from "./photos";
import { worldMatrix } from "./scene";
import type { AnchorPath } from "./pen";
import { layoutGridBands, type Guide, type MeasureLine } from "./snapping";
import { toScreen, type Viewport } from "./viewport";

export interface OverlayState {
  selection: readonly NodeId[];
  hover: NodeId | null;
  guides: readonly Guide[];
  /** Distance measurement lines shown while holding Alt. */
  measureLines?: readonly MeasureLine[];
  /** Marquee in artboard units. */
  marquee: Box | null;
  /** Content-only layers: dashed outline, no handles. */
  layoutLocked: boolean;
  /** Hide handles while a drag is in progress. */
  dragging: boolean;
  /** Crop mode: no handles; the whole photo is outlined, dashed. */
  cropping?: NodeId | null;
  /** Grid spacing in artboard units, or null for no grid. */
  grid?: number | null;
  /** A dashed guide 5% in from each artboard edge. */
  safeArea?: boolean;
  /** The eraser's outline at the pointer, in artboard units. */
  brush?: { at: Point; radius: number } | null;
  /** Pen and point editing: anchors (squares) and curve handles (dots on lines), in artboard units. */
  anchors?: AnchorPath | null;
  /** Freehand lasso polygon in artboard units. */
  lassoPoints?: readonly Point[] | null;
  /** Knife slice cut line in artboard units. */
  knifeSegment?: readonly [Point, Point] | null;
  /** Live Alt measurement distance and angle HUD badge. */
  measureHud?: MeasureHud | null;
  /** Draws 1px sub-pixel grid overlay when zoom >= 4. */
  pixelGrid?: boolean;
  /** Composition guide overlay (`thirds`, `golden`, `diagonal`, `crosshair`). */
  guideOverlay?: GuideOverlayMode;
}

export const GUIDE_COLOR = "#FF3EA5";
const INK = "#1D1D1F";
const HALO = "#FFFFFF";
const HANDLE_SIZE = 8;
const GRID_COLOR = "rgba(29,29,31,0.12)";
/** The safe-area guide sits this fraction in from each artboard edge. */
const SAFE_INSET = 0.05;

/** A line or closed outline drawn twice (halo, then ink) so it reads on any photo. */
function haloStroke(ctx: CanvasRenderingContext2D, points: Point[], closed: boolean, ink: string, dashed = false): void {
  const trace = () => {
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    if (closed) ctx.closePath();
  };
  ctx.setLineDash(dashed ? [5, 4] : []);
  ctx.lineWidth = 3;
  ctx.strokeStyle = HALO;
  trace();
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = ink;
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
}

function outline(doc: Doc, id: NodeId, v: Viewport): Point[] | null {
  const n = doc.nodes[id];
  return n ? boxCorners(n.width, n.height, worldMatrix(doc, id)).map((p) => toScreen(v, p)) : null;
}

/** Draws the selection chrome in screen space (CSS px × dpr) on the overlay canvas. */
export function renderOverlay(ctx: CanvasRenderingContext2D, doc: Doc, v: Viewport, dpr: number, s: OverlayState): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { width, height } = doc.artboard;
  const lg = doc.artboard.layoutGrid;
  if (lg && lg.visible) {
    const bands = layoutGridBands(width, height, lg);
    const tl = toScreen(v, { x: 0, y: 0 });
    const br = toScreen(v, { x: width, y: height });
    ctx.save();
    ctx.beginPath();
    ctx.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.clip();
    ctx.globalAlpha = lg.opacity ?? 0.12;
    ctx.fillStyle = lg.color ?? GUIDE_COLOR;
    for (const c of bands.columns) {
      const a = toScreen(v, { x: c.from, y: 0 });
      const b = toScreen(v, { x: c.from + c.size, y: height });
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    for (const r of bands.rows) {
      const a = toScreen(v, { x: 0, y: r.from });
      const b = toScreen(v, { x: width, y: r.from + r.size });
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    ctx.restore();
  }
  if (s.grid) {
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = GRID_COLOR;
    ctx.beginPath();
    for (let x = s.grid; x < width; x += s.grid) {
      const a = toScreen(v, { x, y: 0 });
      const b = toScreen(v, { x, y: height });
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    for (let y = s.grid; y < height; y += s.grid) {
      const a = toScreen(v, { x: 0, y });
      const b = toScreen(v, { x: width, y });
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }
  if (s.safeArea) {
    const [mx, my] = [width * SAFE_INSET, height * SAFE_INSET];
    const box = [
      { x: mx, y: my },
      { x: width - mx, y: my },
      { x: width - mx, y: height - my },
      { x: mx, y: height - my },
    ].map((p) => toScreen(v, p));
    haloStroke(ctx, box, true, INK, true);
  }
  if (s.pixelGrid && v.zoom >= 4) {
    ctx.strokeStyle = "rgba(29,29,31,0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < width; x++) {
      const a = toScreen(v, { x, y: 0 });
      const b = toScreen(v, { x, y: height });
      ctx.moveTo(Math.round(a.x) + 0.5, a.y);
      ctx.lineTo(Math.round(b.x) + 0.5, b.y);
    }
    for (let y = 1; y < height; y++) {
      const a = toScreen(v, { x: 0, y });
      const b = toScreen(v, { x: width, y });
      ctx.moveTo(a.x, Math.round(a.y) + 0.5);
      ctx.lineTo(b.x, Math.round(b.y) + 0.5);
    }
    ctx.stroke();
  }
  if (s.guideOverlay && s.guideOverlay !== "none") {
    const drawOverlayLine = (p0: Point, p1: Point) => haloStroke(ctx, [toScreen(v, p0), toScreen(v, p1)], false, "rgba(0,113,227,0.7)", true);
    if (s.guideOverlay === "thirds" || s.guideOverlay === "golden") {
      const ratios = s.guideOverlay === "thirds" ? [1 / 3, 2 / 3] : [0.381966, 0.618034];
      for (const r of ratios) {
        drawOverlayLine({ x: width * r, y: 0 }, { x: width * r, y: height });
        drawOverlayLine({ x: 0, y: height * r }, { x: width, y: height * r });
      }
    } else if (s.guideOverlay === "diagonal") {
      drawOverlayLine({ x: 0, y: 0 }, { x: width, y: height });
      drawOverlayLine({ x: width, y: 0 }, { x: 0, y: height });
    } else if (s.guideOverlay === "crosshair") {
      drawOverlayLine({ x: width / 2, y: 0 }, { x: width / 2, y: height });
      drawOverlayLine({ x: 0, y: height / 2 }, { x: width, y: height / 2 });
    } else if (s.guideOverlay === "polar") {
      const cx = width / 2;
      const cy = height / 2;
      const rMax = Math.hypot(cx, cy);
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI) / 6;
        drawOverlayLine({ x: cx, y: cy }, { x: cx + Math.cos(ang) * rMax, y: cy + Math.sin(ang) * rMax });
      }
      ctx.save();
      ctx.strokeStyle = "rgba(0,113,227,0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      const sc = toScreen(v, { x: cx, y: cy });
      for (const f of [0.25, 0.5, 0.75, 1]) {
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, Math.min(width, height) * 0.5 * f * v.zoom, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (s.guideOverlay === "spiral") {
      // Golden sections + recursive Fibonacci corner focal points
      const phi = 0.618034;
      let rx = 0, ry = 0, rw = width, rh = height;
      for (let step = 0; step < 5; step++) {
        const dir = step % 4;
        if (dir === 0) {
          const cut = rw * phi;
          drawOverlayLine({ x: rx + cut, y: ry }, { x: rx + cut, y: ry + rh });
          rx += cut;
          rw -= cut;
        } else if (dir === 1) {
          const cut = rh * phi;
          drawOverlayLine({ x: rx, y: ry + cut }, { x: rx + rw, y: ry + cut });
          ry += cut;
          rh -= cut;
        } else if (dir === 2) {
          const cut = rw * (1 - phi);
          drawOverlayLine({ x: rx + cut, y: ry }, { x: rx + cut, y: ry + rh });
          rw = cut;
        } else {
          const cut = rh * (1 - phi);
          drawOverlayLine({ x: rx, y: ry + cut }, { x: rx + rw, y: ry + cut });
          rh = cut;
        }
      }
    } else if (s.guideOverlay === "isometric") {
      const step = Math.max(40, Math.round(Math.min(width, height) / 10));
      const slope = Math.tan(Math.PI / 6);
      for (let x = -height; x <= width + height; x += step) {
        drawOverlayLine({ x, y: 0 }, { x: x + height / slope, y: height });
        drawOverlayLine({ x, y: 0 }, { x: x - height / slope, y: height });
      }
    } else if (s.guideOverlay === "print-trim") {
      const inset = Math.round(Math.min(width, height) * 0.03);
      const box = [
        { x: inset, y: inset },
        { x: width - inset, y: inset },
        { x: width - inset, y: height - inset },
        { x: inset, y: height - inset },
      ].map((p) => toScreen(v, p));
      haloStroke(ctx, box, true, "#DC2626", true);
    }
  }

  if (s.hover && !s.selection.includes(s.hover) && !s.dragging) {
    const pts = outline(doc, s.hover, v);
    if (pts) haloStroke(ctx, pts, true, INK);
  }

  const frame = selectionFrame(doc, s.selection);
  if (frame) {
    if (s.selection.length > 1) {
      for (const id of s.selection) {
        const pts = outline(doc, id, v);
        if (pts) haloStroke(ctx, pts, true, INK);
      }
    }
    const corners = boxCorners(frame.width, frame.height, frame.matrix).map((p) => toScreen(v, p));
    haloStroke(ctx, corners, true, INK, s.layoutLocked);

    if (!s.layoutLocked && !s.dragging && !s.cropping) {
      const h = handlePositions(frame, v);
      haloStroke(ctx, [h.n, h.rotate], false, INK);
      ctx.fillStyle = HALO;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(h.rotate.x, h.rotate.y, HANDLE_SIZE / 2 + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const key of Object.keys(HANDLE_DIRECTIONS) as ResizeHandle[]) {
        const p = h[key];
        ctx.fillRect(p.x - HANDLE_SIZE / 2, p.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
        ctx.strokeRect(p.x - HANDLE_SIZE / 2, p.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
      }
    }
  }

  const extent = s.cropping ? photoExtent(doc, s.cropping) : null;
  if (extent) haloStroke(ctx, extent.map((p) => toScreen(v, p)), true, INK, true);
  if (s.cropping && frame) {
    const fc = boxCorners(frame.width, frame.height, frame.matrix).map((p) => toScreen(v, p));
    const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    for (const t of [1 / 3, 2 / 3]) {
      haloStroke(ctx, [lerp(fc[0]!, fc[1]!, t), lerp(fc[3]!, fc[2]!, t)], false, INK, true);
      haloStroke(ctx, [lerp(fc[0]!, fc[3]!, t), lerp(fc[1]!, fc[2]!, t)], false, INK, true);
    }
  }

  for (const g of s.guides) {
    const [a, b] = g.axis === "x" ? [{ x: g.at, y: g.from }, { x: g.at, y: g.to }] : [{ x: g.from, y: g.at }, { x: g.to, y: g.at }];
    haloStroke(ctx, [toScreen(v, a), toScreen(v, b)], false, GUIDE_COLOR);
  }

  if (s.marquee) {
    const m = s.marquee;
    const p = [{ x: m.minX, y: m.minY }, { x: m.maxX, y: m.minY }, { x: m.maxX, y: m.maxY }, { x: m.minX, y: m.maxY }].map((q) => toScreen(v, q));
    ctx.fillStyle = "rgba(29,29,31,0.06)";
    ctx.beginPath();
    p.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.closePath();
    ctx.fill();
    haloStroke(ctx, p, true, INK, true);
  }

  if (s.anchors) {
    const size = HANDLE_SIZE - 1;
    for (const a of s.anchors.anchors) {
      const p = toScreen(v, a.p);
      for (const h of [a.in, a.out]) {
        if (Math.abs(h.x - a.p.x) < 1e-6 && Math.abs(h.y - a.p.y) < 1e-6) continue;
        const q = toScreen(v, h);
        haloStroke(ctx, [p, q], false, INK);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    s.anchors.anchors.forEach((a, i) => {
      const p = toScreen(v, a.p);
      ctx.fillStyle = i === 0 && !s.anchors!.closed ? INK : HALO;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(p.x - size / 2, p.y - size / 2, size, size);
      ctx.fill();
      ctx.stroke();
    });
  }

  if (s.measureLines && s.measureLines.length > 0) {
    ctx.save();
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const m of s.measureLines) {
      const a = toScreen(v, m.axis === "x" ? { x: m.from, y: m.at } : { x: m.at, y: m.from });
      const b = toScreen(v, m.axis === "x" ? { x: m.to, y: m.at } : { x: m.at, y: m.to });
      ctx.strokeStyle = GUIDE_COLOR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (m.axis === "x") {
        ctx.moveTo(a.x, a.y - 4);
        ctx.lineTo(a.x, a.y + 4);
        ctx.moveTo(b.x, b.y - 4);
        ctx.lineTo(b.x, b.y + 4);
      } else {
        ctx.moveTo(a.x - 4, a.y);
        ctx.lineTo(a.x + 4, a.y);
        ctx.moveTo(b.x - 4, b.y);
        ctx.lineTo(b.x + 4, b.y);
      }
      ctx.stroke();
      const label = `${Math.round(m.distance)}`;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = GUIDE_COLOR;
      ctx.beginPath();
      ctx.roundRect(mx - tw / 2, my - 8, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = HALO;
      ctx.fillText(label, mx, my);
    }
    ctx.restore();
  }

  if (s.brush) {
    const c = toScreen(v, s.brush.at);
    const r = Math.max(2, s.brush.radius * v.zoom);
    ctx.lineWidth = 3;
    ctx.strokeStyle = HALO;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  if (s.lassoPoints && s.lassoPoints.length > 1) {
    const pts = s.lassoPoints.map((p) => toScreen(v, p));
    ctx.fillStyle = "rgba(0,113,227,0.08)";
    ctx.beginPath();
    pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.closePath();
    ctx.fill();
    haloStroke(ctx, pts, true, "#0071E3", true);
  }

  if (s.knifeSegment) {
    const [a, b] = s.knifeSegment;
    const sa = toScreen(v, a);
    const sb = toScreen(v, b);
    haloStroke(ctx, [sa, sb], false, "#E5484D", true);
    for (const p of [sa, sb]) {
      ctx.fillStyle = "#E5484D";
      ctx.strokeStyle = HALO;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (s.measureHud) {
    const p = toScreen(v, s.measureHud.at);
    const text = `dX ${Math.round(s.measureHud.dx)}  dY ${Math.round(s.measureHud.dy)}  |  ${Math.round(s.measureHud.dist)} px  ${Math.round(s.measureHud.angle)} deg`;
    ctx.save();
    ctx.font = "600 11px system-ui, sans-serif";
    const padX = 8;
    const w = ctx.measureText(text).width + padX * 2;
    const x = Math.round(p.x + 12);
    const y = Math.round(p.y + 12);
    ctx.fillStyle = "rgba(29,29,31,0.9)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, 22, 6);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + padX, y + 11);
    ctx.restore();
  }
}
