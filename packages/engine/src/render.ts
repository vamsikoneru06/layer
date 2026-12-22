import type { BlendMode, DieCut, Doc, EraseStroke, Fill, FrameNode, LayerFx, Node, PatternKind, RetouchStroke, Shadow, ShapeNode, StickerNode, TextNode } from "@vash/schema";
import { drawChart } from "./chart";
import { isNeutral, type FilterFn } from "./filters";
import { customFontFamily } from "./font-assets";
import { applyCanvasFx, fxShakeOffset } from "./fx";
import { multiply, type Mat } from "./math";
import { drawArrowCanvas, pathEndpoints, strokeDashArray } from "./path-endpoints";
import { drawOrder, parentOf, worldMatrix } from "./scene";
import { drawTable } from "./table";
import { texturePattern } from "./texture";
import { graphemeCount, graphemes, LIST_INDENT, layoutText, type Measure, type TextLayout } from "./text";
import type { Viewport } from "./viewport";

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** An animated sticker: `frames` pictures side by side in `source`, played at `fps` and looped. */
  frames?: number;
  fps?: number;
}

/** The size `drawImage` measures a source rectangle in. */
function sourceSize(src: CanvasImageSource, fallbackW: number, fallbackH: number): [number, number] {
  if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) return [src.naturalWidth || fallbackW, src.naturalHeight || fallbackH];
  const sized = src as { width?: unknown; height?: unknown };
  return typeof sized.width === "number" && typeof sized.height === "number" ? [sized.width, sized.height] : [fallbackW, fallbackH];
}

/** Which picture of an animated sticker shows at `timeMs`. */
export function spriteFrame(frames: number, fps: number, timeMs: number): number {
  if (frames <= 1) return 0;
  const i = Math.floor((Math.max(0, timeMs) / 1000) * Math.max(1, fps));
  return i % frames;
}

/** What the renderer knows about an asset: decoded, still loading, or unavailable. */
export type ImageState = LoadedImage | "loading" | "missing";

export interface RenderOptions {
  measure: Measure;
  image: (assetId: string) => ImageState;
  /** Device pixels per CSS pixel. */
  dpr: number;
  /** A layer not to paint (the text being typed into, which the editor draws itself). */
  hidden?: string | null;
  /** Applies photo filters (WebGL2). Without it, photos are drawn unfiltered. */
  filter?: FilterFn;
  /** Opacity for the whole artboard, background included (a video scene fading in or out). */
  alpha?: number;
  /**
   * Typewriter text: for each listed text layer, the fraction of its letters drawn (from the start).
   * The text is laid out in full, so lines don't move while it types.
   */
  reveal?: Readonly<Record<string, number>> | null;
  /** Blur and wipe of animated layers (see `layerLooks`). Blur is a fraction of `blurMax` artboard pixels. */
  looks?: Readonly<Record<string, { blur: number; wipe: number }>> | null;
  blurMax?: number;
  /** Optional per-layer optical/stylize FX at `fxTimeMs`. */
  layerFx?: (nodeId: string) => LayerFx | null;
  fxTimeMs?: number;
  /** Wireframe / outline mode: draws every layer as a 1px hairline outline. */
  wireframe?: boolean;
  /** Draws a subtle transparency checkerboard underneath the artboard. */
  transparencyGrid?: boolean;
  /** Solo isolation mode: keeps only `soloLayerId` (and its descendants) full-opacity, dimming siblings. */
  soloLayerId?: string | null;
}

const PLACEHOLDER_FILL = "#ECECEE";
const PLACEHOLDER_INK = "#8E8E93";

export const fontString = (n: TextNode, size: number) => {
  const family = n.font.assetId ? customFontFamily(n.font.assetId) : n.font.family;
  const variant = n.smallCaps ? "small-caps " : "";
  return `${n.font.style} ${variant}${n.font.weight} ${size}px "${family}", system-ui, sans-serif`;
};

/** Size of one pattern repeat at scale 1, in document pixels. */
export const PATTERN_TILE = 24;

const tileCache = new Map<string, CanvasImageSource>();

/** One repeat of a pattern, `px` device pixels square, drawn in vectors. */
function patternTile(kind: PatternKind, color: string, background: string, px: number): CanvasImageSource | null {
  const key = `${kind}|${color}|${background}|${px}`;
  const cached = tileCache.get(key);
  if (cached) return cached;
  const scratch = makeScratch(px, px);
  if (!scratch) return null;
  const t = scratch.ctx;
  const s = px;
  t.fillStyle = background;
  t.fillRect(0, 0, s, s);
  t.fillStyle = color;
  t.strokeStyle = color;
  switch (kind) {
    case "stripes":
      t.fillRect(0, 0, s / 2, s);
      break;
    case "dots":
      t.beginPath();
      t.arc(s / 2, s / 2, s * 0.22, 0, Math.PI * 2);
      t.fill();
      break;
    case "checks":
      t.fillRect(0, 0, s / 2, s / 2);
      t.fillRect(s / 2, s / 2, s / 2, s / 2);
      break;
    case "grid":
      t.fillRect(0, 0, s, s * 0.08);
      t.fillRect(0, 0, s * 0.08, s);
      break;
    case "waves":
      t.lineWidth = s * 0.12;
      t.beginPath();
      for (let i = 0; i <= 32; i++) {
        const x = (i / 32) * s;
        const y = s / 2 + Math.sin((i / 32) * Math.PI * 2) * s * 0.2;
        if (i === 0) t.moveTo(x, y);
        else t.lineTo(x, y);
      }
      t.stroke();
      break;
    case "chevron":
      t.lineWidth = s * 0.12;
      t.beginPath();
      t.moveTo(0, s * 0.72);
      t.lineTo(s / 2, s * 0.28);
      t.lineTo(s, s * 0.72);
      t.stroke();
      break;
    case "crosshatch":
      t.lineWidth = Math.max(1, s * 0.08);
      t.beginPath();
      t.moveTo(0, 0);
      t.lineTo(s, s);
      t.moveTo(s, 0);
      t.lineTo(0, s);
      t.stroke();
      break;
    case "polka":
      t.beginPath();
      t.arc(s * 0.25, s * 0.25, s * 0.14, 0, Math.PI * 2);
      t.arc(s * 0.75, s * 0.75, s * 0.14, 0, Math.PI * 2);
      t.fill();
      break;
    case "bricks":
      t.lineWidth = Math.max(1, s * 0.08);
      t.beginPath();
      t.moveTo(0, s / 2);
      t.lineTo(s, s / 2);
      t.moveTo(0, s);
      t.lineTo(s, s);
      t.moveTo(s / 2, 0);
      t.lineTo(s / 2, s / 2);
      t.moveTo(s, s / 2);
      t.lineTo(s, s);
      t.stroke();
      break;
    case "diagonal":
      t.lineWidth = Math.max(1, s * 0.18);
      t.beginPath();
      t.moveTo(-s * 0.2, s * 1.2);
      t.lineTo(s * 1.2, -s * 0.2);
      t.stroke();
      break;
  }
  if (tileCache.size > 64) tileCache.clear();
  tileCache.set(key, scratch.canvas);
  return scratch.canvas;
}

/** Where a glyph of curved text sits in its layer's box: a fill painted there stays lined up with the whole layer. */
export interface PaintFrame {
  x: number;
  y: number;
  /** Radians. */
  rotation: number;
}

/**
 * The fill style for a fill across a w×h box centred on the origin. `at` is the frame being drawn in when it isn't
 * the box itself (a turned glyph of curved text): the gradient or pattern is mapped into it, so it lines up across
 * the whole layer instead of restarting in every glyph.
 */
export function paint(ctx: Ctx, fill: Fill, w: number, h: number, at?: PaintFrame): string | CanvasGradient | CanvasPattern {
  if (fill.type === "solid") return fill.color;
  // An image fill is drawn over this white base (see drawBackgroundImage). Only the artboard background holds one.
  if (fill.type === "image") return "#FFFFFF";
  const cos = Math.cos(-(at?.rotation ?? 0));
  const sin = Math.sin(-(at?.rotation ?? 0));
  const local = (x: number, y: number): [number, number] => {
    if (!at) return [x, y];
    const dx = x - at.x;
    const dy = y - at.y;
    return [dx * cos - dy * sin, dx * sin + dy * cos];
  };
  if (fill.type === "pattern") {
    const m = "getTransform" in ctx ? ctx.getTransform() : null;
    // The tile is drawn at the device resolution it will show at (at most 4x), so it stays sharp when zoomed in.
    const res = Math.max(1, Math.min(4, m ? Math.hypot(m.a, m.b) : 1));
    const px = Math.max(2, Math.min(512, Math.round(PATTERN_TILE * fill.scale * res)));
    const tile = patternTile(fill.pattern, fill.color, fill.background, px);
    const pattern = tile && "createPattern" in ctx ? ctx.createPattern(tile, "repeat") : null;
    if (!pattern) return fill.background;
    if (typeof DOMMatrix !== "undefined" && "setTransform" in pattern) {
      let matrix = new DOMMatrix();
      if (at) matrix = matrix.rotate((-at.rotation * 180) / Math.PI).translate(-at.x, -at.y);
      pattern.setTransform(matrix.rotate(fill.angle).scale((PATTERN_TILE * fill.scale) / px));
    }
    return pattern;
  }
  if (fill.type === "radial") {
    const [cx, cy] = local(0, 0);
    if (!("createRadialGradient" in ctx)) return fill.stops[0]!.color;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) / 2);
    for (const stop of fill.stops) g.addColorStop(stop.offset, stop.color);
    return g;
  }
  if (fill.type === "conic") {
    const [cx, cy] = local(0, 0);
    if (!("createConicGradient" in ctx)) return fill.stops[0]!.color;
    // Ours start at 12 o'clock like CSS; canvas starts at 3 o'clock.
    const g = ctx.createConicGradient(((fill.angle - 90) * Math.PI) / 180 - (at?.rotation ?? 0), cx, cy);
    for (const stop of fill.stops) g.addColorStop(stop.offset, stop.color);
    return g;
  }
  // CSS convention: 0° points up, 90° right, across the node's box.
  const a = ((fill.angle - 90) * Math.PI) / 180;
  const dx = (Math.cos(a) * w) / 2;
  const dy = (Math.sin(a) * h) / 2;
  const g = ctx.createLinearGradient(...local(-dx, -dy), ...local(dx, dy));
  for (const stop of fill.stops) g.addColorStop(stop.offset, stop.color);
  return g;
}

const pathCache = new Map<string, Path2D>();

/** A unit-box SVG path scaled to w×h and centred. Cached; absent where Path2D isn't available (tests). */
function unitPath(d: string, w: number, h: number): Path2D | null {
  if (typeof Path2D === "undefined") return null;
  const key = `${w}x${h}:${d}`;
  let p = pathCache.get(key);
  if (!p) {
    p = new Path2D();
    p.addPath(new Path2D(d), { a: w, b: 0, c: 0, d: h, e: -w / 2, f: -h / 2 });
    if (pathCache.size > 500) pathCache.clear();
    pathCache.set(key, p);
  }
  return p;
}

type Outline =
  | { kind: "rect"; cornerRadius: number; corners?: readonly [number, number, number, number] }
  | { kind: "ellipse" }
  | { kind: "polygon"; sides: number }
  | { kind: "path"; d: string };

/** Traces the outline on the current path; returns a Path2D instead for SVG paths. */
function trace(ctx: Ctx, shape: Outline, w: number, h: number): Path2D | null {
  ctx.beginPath();
  switch (shape.kind) {
    case "rect": {
      if (shape.corners) {
        const radii = shape.corners.map((v) => Math.min(v, w / 2, h / 2)) as [number, number, number, number];
        ctx.roundRect(-w / 2, -h / 2, w, h, radii);
      } else {
        const r = Math.min(shape.cornerRadius, w / 2, h / 2);
        if (r > 0) ctx.roundRect(-w / 2, -h / 2, w, h, r);
        else ctx.rect(-w / 2, -h / 2, w, h);
      }
      return null;
    }
    case "ellipse":
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      return null;
    case "polygon":
      for (let i = 0; i < shape.sides; i++) {
        const t = -Math.PI / 2 + (i * 2 * Math.PI) / shape.sides;
        const x = (w / 2) * Math.cos(t);
        const y = (h / 2) * Math.sin(t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      return null;
    case "path":
      return unitPath(shape.d, w, h);
  }
}

function extrudeSteps(extrude: { depth: number; angle: number; color: string }): Array<{ dx: number; dy: number }> {
  const depth = Math.max(0, extrude.depth);
  if (depth <= 0) return [];
  const count = Math.min(48, Math.max(2, Math.ceil(depth)));
  const rad = (extrude.angle * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const out: Array<{ dx: number; dy: number }> = [];
  for (let i = count; i >= 1; i--) {
    const d = (i / count) * depth;
    out.push({ dx: ux * d, dy: uy * d });
  }
  return out;
}

function drawShape(ctx: Ctx, n: ShapeNode): void {
  const path = trace(ctx, n.geometry, n.width, n.height);
  if (n.geometry.kind === "path" && !path) return;
  if (n.extrude && n.extrude.depth > 0) {
    const steps = extrudeSteps(n.extrude);
    ctx.save();
    ctx.fillStyle = n.extrude.color;
    ctx.strokeStyle = n.extrude.color;
    if (n.stroke && n.stroke.width > 0) ctx.lineWidth = n.stroke.width;
    if (n.stroke?.cap === "round") {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
    for (const s of steps) {
      ctx.save();
      ctx.translate(s.dx, s.dy);
      if (n.fill) {
        if (path) ctx.fill(path);
        else {
          trace(ctx, n.geometry, n.width, n.height);
          ctx.fill();
        }
      }
      if (n.stroke && n.stroke.width > 0) {
        if (path) ctx.stroke(path);
        else {
          trace(ctx, n.geometry, n.width, n.height);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
    trace(ctx, n.geometry, n.width, n.height);
  }
  if (n.fill) {
    ctx.fillStyle = paint(ctx, n.fill, n.width, n.height);
    if (path) ctx.fill(path);
    else ctx.fill();
  }
  // The texture sits over the fill and under the stroke, inside the outline.
  const pattern = n.texture ? texturePattern(ctx, n.texture) : null;
  if (pattern) {
    ctx.fillStyle = pattern;
    if (path) ctx.fill(path);
    else ctx.fill();
  }
  if (n.stroke && n.stroke.width > 0) {
    const { color, width, dash = "solid", cap = "butt", join, dashOffset, startArrow = "none", endArrow = "none" } = n.stroke;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (cap === "round") {
      ctx.lineCap = "round";
      ctx.lineJoin = join ?? "round";
    } else if (join && join !== "miter") {
      ctx.lineJoin = join;
    }
    const dashArr = strokeDashArray(dash, width);
    // Dash lengths are in node units, like the stroke width, so they scale with the node.
    if (dashArr.length > 0) {
      ctx.setLineDash(dashArr);
      if (dashOffset) ctx.lineDashOffset = dashOffset;
      if (dash === "dotted") ctx.lineCap = "round";
    }
    if (path) ctx.stroke(path);
    else ctx.stroke();
    if (dashArr.length > 0) {
      ctx.setLineDash([]);
      if (dashOffset) ctx.lineDashOffset = 0;
    }
    if (dash === "dotted" || cap === "round") ctx.lineCap = "butt";
    if (cap === "round" || (join && join !== "miter")) ctx.lineJoin = "miter";
    if (n.geometry.kind === "path" && (startArrow !== "none" || endArrow !== "none")) {
      const eps = pathEndpoints(n.geometry.d, n.width, n.height);
      if (eps) {
        if (startArrow !== "none") drawArrowCanvas(ctx, startArrow, eps.start, width, color);
        if (endArrow !== "none") drawArrowCanvas(ctx, endArrow, eps.end, width, color);
      }
    }
  }
}

/**
 * Canvas shadows are in device pixels and ignore the transform, so the document-pixel values are scaled by
 * the node's device scale (`scale`), which keeps a shadow the same at every zoom and in exports.
 */
function setShadow(ctx: Ctx, sh: Shadow, scale: number): void {
  ctx.shadowColor = sh.color;
  ctx.shadowBlur = sh.blur * scale;
  ctx.shadowOffsetX = sh.offsetX * scale;
  ctx.shadowOffsetY = sh.offsetY * scale;
}

/**
 * Paints only the shadow of a frame's outline: the outline itself is drawn far outside the canvas and the shadow
 * offset points back at where the frame really is, so a transparent photo never shows a filled shape behind it.
 * `m` is the frame's device matrix; the far shift is in the frame's own units, so it is mapped through `m`.
 */
function castShadow(ctx: Ctx, n: FrameNode, sh: Shadow, m: Mat): void {
  const scale = Math.hypot(m[0], m[1]) || 1;
  const far = 100_000 / scale;
  ctx.save();
  ctx.shadowColor = sh.color;
  ctx.shadowBlur = sh.blur * scale;
  ctx.shadowOffsetX = sh.offsetX * scale - m[0] * far;
  ctx.shadowOffsetY = sh.offsetY * scale - m[1] * far;
  ctx.translate(far, 0);
  ctx.fillStyle = "#000";
  const path = trace(ctx, n.shape, n.width, n.height);
  if (path) ctx.fill(path);
  else ctx.fill();
  ctx.restore();
}

function clearShadow(ctx: Ctx): void {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawPlaceholder(ctx: Ctx, w: number, h: number, label: string): void {
  ctx.fillStyle = PLACEHOLDER_FILL;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Diagonal hatch, in artboard units so it reads as part of the layout.
  const step = Math.max(12, Math.min(w, h) / 12);
  ctx.strokeStyle = "rgba(0,0,0,0.06)";
  ctx.lineWidth = step / 6;
  ctx.beginPath();
  for (let x = -w / 2 - h; x < w / 2; x += step) {
    ctx.moveTo(x, h / 2);
    ctx.lineTo(x + h, -h / 2);
  }
  ctx.stroke();
  const size = Math.max(12, Math.min(64, Math.min(w, h) * 0.08));
  ctx.fillStyle = PLACEHOLDER_INK;
  ctx.font = `500 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 0);
}

/** Filter step, in px: resizing within a step reuses the cached result instead of filtering again. */
const FILTER_STEP = 128;

/**
 * The photo to draw for a frame: filtered at the size it covers on this canvas (so on-screen previews
 * stay cheap and exports get full resolution), never above the photo's own resolution.
 */
function frameSource(ctx: Ctx, n: FrameNode, img: LoadedImage, drawn: { x: number; y: number; w: number; h: number }, o: RenderOptions): CanvasImageSource {
  if (!o.filter || isNeutral(n.filters)) return img.source;
  const m = "getTransform" in ctx ? ctx.getTransform() : null;
  const device = m ? Math.hypot(m.a, m.b) : 1;
  const width = Math.max(1, Math.min(img.width, Math.ceil((drawn.w * device) / FILTER_STEP) * FILTER_STEP));
  const height = Math.max(1, Math.round((width * img.height) / img.width));
  // The frame's box, as fractions of the drawn photo (for the vignette).
  const visible = [(-n.width / 2 - drawn.x) / drawn.w, (-n.height / 2 - drawn.y) / drawn.h, (n.width / 2 - drawn.x) / drawn.w, (n.height / 2 - drawn.y) / drawn.h] as const;
  return o.filter(img.source, width, height, n.filters, visible) ?? img.source;
}

const erasedCache = new WeakMap<object, WeakMap<readonly EraseStroke[], { width: number; canvas: CanvasImageSource }>>();
const retouchCache = new WeakMap<object, WeakMap<readonly RetouchStroke[], { width: number; canvas: CanvasImageSource }>>();

/** Traces one normalised brush stroke onto `mc` using the active composite mode. */
function paintStrokeMask(mc: Ctx, width: number, height: number, sizeFrac: number, pts: readonly number[]): void {
  const size = sizeFrac * width;
  if (pts.length === 2) {
    mc.beginPath();
    mc.arc(pts[0]! * width, pts[1]! * height, size / 2, 0, Math.PI * 2);
    mc.fill();
    return;
  }
  mc.lineWidth = size;
  mc.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i === 0) mc.moveTo(pts[i]! * width, pts[i + 1]! * height);
    else mc.lineTo(pts[i]! * width, pts[i + 1]! * height);
  }
  mc.stroke();
}

/**
 * The photo with the eraser strokes applied, at the size it covers on this canvas (never above its own resolution).
 * Erase strokes cut through and restore strokes paint the photo back, in order. Cached per photo and stroke list,
 * which only change when the photo or the strokes do.
 */
function erased(ctx: Ctx, source: CanvasImageSource, img: LoadedImage, drawnW: number, strokes: readonly EraseStroke[]): CanvasImageSource {
  const m = "getTransform" in ctx ? ctx.getTransform() : null;
  const device = m ? Math.hypot(m.a, m.b) : 1;
  const width = Math.max(1, Math.min(img.width, Math.ceil((drawnW * device) / FILTER_STEP) * FILTER_STEP));
  const height = Math.max(1, Math.round((width * img.height) / img.width));
  const bySource = erasedCache.get(source as object);
  const hit = bySource?.get(strokes);
  if (hit && hit.width === width) return hit.canvas;
  const mask = makeScratch(width, height);
  const out = makeScratch(width, height);
  if (!mask || !out) return source;
  const mc = mask.ctx;
  mc.fillStyle = "#FFFFFF";
  mc.fillRect(0, 0, width, height);
  mc.lineCap = "round";
  mc.lineJoin = "round";
  for (const stroke of strokes) {
    mc.globalCompositeOperation = stroke.restore ? "source-over" : "destination-out";
    mc.strokeStyle = mc.fillStyle = "#FFFFFF";
    paintStrokeMask(mc, width, height, stroke.size, stroke.points);
  }
  out.ctx.drawImage(source, 0, 0, width, height);
  out.ctx.globalCompositeOperation = "destination-in";
  out.ctx.drawImage(mask.canvas, 0, 0);
  const map = bySource ?? new WeakMap();
  map.set(strokes, { width, canvas: out.canvas });
  if (!bySource) erasedCache.set(source as object, map);
  return out.canvas;
}

/** Applies blur and pixelate brush strokes over `source` using fast downsampled offscreen buffers. */
function retouched(ctx: Ctx, source: CanvasImageSource, img: LoadedImage, drawnW: number, strokes: readonly RetouchStroke[]): CanvasImageSource {
  const m = "getTransform" in ctx ? ctx.getTransform() : null;
  const device = m ? Math.hypot(m.a, m.b) : 1;
  const width = Math.max(1, Math.min(img.width, Math.ceil((drawnW * device) / FILTER_STEP) * FILTER_STEP));
  const height = Math.max(1, Math.round((width * img.height) / img.width));
  const bySource = retouchCache.get(source as object);
  const hit = bySource?.get(strokes);
  if (hit && hit.width === width) return hit.canvas;

  const out = makeScratch(width, height);
  const blurMask = makeScratch(width, height);
  const pixMask = makeScratch(width, height);
  if (!out || !blurMask || !pixMask) return source;

  for (const mc of [blurMask.ctx, pixMask.ctx]) {
    mc.lineCap = "round";
    mc.lineJoin = "round";
    mc.strokeStyle = mc.fillStyle = "#FFFFFF";
  }
  let hasBlur = false;
  let hasPix = false;
  for (const stroke of strokes) {
    if (stroke.kind === "blur") {
      hasBlur = true;
      blurMask.ctx.globalCompositeOperation = "source-over";
      paintStrokeMask(blurMask.ctx, width, height, stroke.size, stroke.points);
      pixMask.ctx.globalCompositeOperation = "destination-out";
      paintStrokeMask(pixMask.ctx, width, height, stroke.size, stroke.points);
    } else if (stroke.kind === "pixelate") {
      hasPix = true;
      pixMask.ctx.globalCompositeOperation = "source-over";
      paintStrokeMask(pixMask.ctx, width, height, stroke.size, stroke.points);
      blurMask.ctx.globalCompositeOperation = "destination-out";
      paintStrokeMask(blurMask.ctx, width, height, stroke.size, stroke.points);
    } else {
      for (const mc of [blurMask.ctx, pixMask.ctx]) {
        mc.globalCompositeOperation = "destination-out";
        paintStrokeMask(mc, width, height, stroke.size, stroke.points);
      }
    }
  }

  out.ctx.drawImage(source, 0, 0, width, height);
  if (hasBlur) {
    const bw = Math.max(4, Math.round(width / 14));
    const bh = Math.max(4, Math.round(height / 14));
    const tiny = makeScratch(bw, bh);
    const layer = makeScratch(width, height);
    if (tiny && layer) {
      tiny.ctx.imageSmoothingEnabled = true;
      tiny.ctx.drawImage(source, 0, 0, bw, bh);
      layer.ctx.imageSmoothingEnabled = true;
      layer.ctx.drawImage(tiny.canvas, 0, 0, width, height);
      layer.ctx.globalCompositeOperation = "destination-in";
      layer.ctx.drawImage(blurMask.canvas, 0, 0);
      out.ctx.drawImage(layer.canvas, 0, 0);
    }
  }
  if (hasPix) {
    const pw = Math.max(4, Math.round(width / 22));
    const ph = Math.max(4, Math.round(height / 22));
    const tiny = makeScratch(pw, ph);
    const layer = makeScratch(width, height);
    if (tiny && layer) {
      tiny.ctx.drawImage(source, 0, 0, pw, ph);
      layer.ctx.imageSmoothingEnabled = false;
      layer.ctx.drawImage(tiny.canvas, 0, 0, width, height);
      layer.ctx.globalCompositeOperation = "destination-in";
      layer.ctx.drawImage(pixMask.canvas, 0, 0);
      out.ctx.drawImage(layer.canvas, 0, 0);
    }
  }

  const map = bySource ?? new WeakMap();
  map.set(strokes, { width, canvas: out.canvas });
  if (!bySource) retouchCache.set(source as object, map);
  return out.canvas;
}

function drawFrame(ctx: Ctx, n: FrameNode, o: RenderOptions, assets?: Doc["assets"]): void {
  const w = n.width;
  const h = n.height;
  ctx.save();
  const path = trace(ctx, n.shape, w, h);
  if (path) ctx.clip(path);
  else ctx.clip();
  const state = n.content ? o.image(n.content.assetId) : null;
  if (n.content && state && typeof state === "object") {
    // "Cover" fit, then the user's zoom and pan inside the frame.
    const scale = Math.max(w / state.width, h / state.height) * n.content.scale;
    const dw = state.width * scale;
    const dh = state.height * scale;
    const drawn = { x: n.content.offsetX - dw / 2, y: n.content.offsetY - dh / 2, w: dw, h: dh };
    let source = frameSource(ctx, n, state, drawn, o);
    if (n.retouch?.length) source = retouched(ctx, source, state, drawn.w, n.retouch);
    if (n.erase?.length) source = erased(ctx, source, state, drawn.w, n.erase);
    ctx.drawImage(source, drawn.x, drawn.y, dw, dh);
  } else if (state === "missing") {
    drawPlaceholder(ctx, w, h, assets?.[n.content!.assetId]?.kind === "video" ? "Clip unavailable" : "Photo unavailable");
  } else if (state === "loading") {
    ctx.fillStyle = PLACEHOLDER_FILL;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  } else {
    drawPlaceholder(ctx, w, h, "Drop a photo");
  }
  ctx.restore();
  if (n.border && n.border.width > 0) {
    ctx.save();
    ctx.strokeStyle = n.border.color;
    ctx.lineWidth = n.border.width;
    ctx.lineJoin = "round";
    const borderPath = trace(ctx, n.shape, w, h);
    if (borderPath) ctx.stroke(borderPath);
    else ctx.stroke();
    ctx.restore();
  }
}

/** Highlight padding and corner radius, as fractions of the font size. */
const HIGHLIGHT_PAD = 0.15;
const HIGHLIGHT_RADIUS = 0.2;

/**
 * Radius of the arc that a line `width` px wide bends around for `curve` (non-zero, -100 to 100). At ±100 the width
 * spans a half circle (radius width / π); smaller curves have a larger radius, so the text bends less.
 */
export function arcRadius(width: number, curve: number): number {
  return width / ((Math.abs(curve) / 100) * Math.PI);
}

/**
 * Where a glyph sits on a curved line, in box units from the box centre. The arc's centre is below the text for an
 * arch (positive curve) and above it for a smile. `radius` is the arc's centre line, `offset` how far the line sits
 * above that centre line (lines stack outward for an arch and inward for a smile), and `angle` the glyph's angle
 * from the arc's top (or bottom) point, positive to the right. `rotation` turns the glyph onto the arc's tangent.
 */
export function arcPoint(radius: number, curve: number, offset: number, angle: number): { x: number; y: number; rotation: number } {
  const sign = Math.sign(curve);
  const r = radius + sign * offset;
  return { x: r * Math.sin(angle), y: sign * (radius - r * Math.cos(angle)), rotation: sign * angle };
}

/**
 * The angle from the arc's top (or bottom) point to the centre of each glyph, so the whole line is centred on that
 * point. `inks` are the glyph widths; `advances` are the room each takes on the line (its width plus any letter and
 * word spacing). Lengths along the centre line are divided by `radius`.
 */
export function arcAngles(inks: readonly number[], advances: readonly number[], radius: number): number[] {
  const total = advances.reduce((sum, a) => sum + a, 0);
  let at = 0;
  return inks.map((ink, i) => {
    const centre = at + ink / 2 - total / 2;
    at += advances[i] ?? 0;
    return centre / radius;
  });
}

/**
 * Draws a curved text layer. Each grapheme is placed on the arc and turned to its tangent, every line on its own
 * ring around the same centre. Outline strokes go under all the fills, as in straight text. The highlight band is
 * not drawn, since it would not follow the curve.
 */
function drawCurvedText(ctx: Ctx, n: TextNode, layout: TextLayout, o: RenderOptions): void {
  const curve = n.curve ?? 0;
  const size = layout.size;
  const radius = arcRadius(n.width, curve);
  const glyphs: Array<{ text: string; ink: number; x: number; y: number; rotation: number }> = [];
  layout.lines.forEach((line, i) => {
    // Line i's centre sits (layout.lines.length - 1) / 2 - i line heights above the block's middle, as in straight text.
    const offset = ((layout.lines.length - 1) / 2 - i) * layout.lineHeight;
    const items: Array<{ text: string; ink: number; advance: number }> = [];
    if (line.marker) items.push({ text: line.marker, ink: o.measure(line.marker, n.font, size), advance: LIST_INDENT * size });
    for (const g of graphemes(line.text)) {
      const ink = o.measure(g, n.font, size);
      items.push({ text: g, ink, advance: ink + n.letterSpacing + (g === " " ? line.wordSpacing : 0) });
    }
    const angles = arcAngles(
      items.map((item) => item.ink),
      items.map((item) => item.advance),
      radius,
    );
    items.forEach((item, k) => glyphs.push({ text: item.text, ink: item.ink, ...arcPoint(radius, curve, offset, angles[k] ?? 0) }));
  });

  ctx.save();
  ctx.font = fontString(n, size);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const paintGlyphs = (method: "strokeText" | "fillText") => {
    for (const g of glyphs) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rotation);
      ctx[method](g.text, -g.ink / 2, 0);
      ctx.restore();
    }
  };
  if (n.extrude && n.extrude.depth > 0) {
    ctx.fillStyle = n.extrude.color;
    for (const s of extrudeSteps(n.extrude)) {
      ctx.save();
      ctx.translate(s.dx, s.dy);
      paintGlyphs("fillText");
      ctx.restore();
    }
  }
  if (n.outline && n.outline.width > 0) {
    ctx.lineWidth = n.outline.width * 2;
    ctx.lineJoin = "round";
    ctx.strokeStyle = n.outline.color;
    paintGlyphs("strokeText");
  }
  if (n.fill) {
    for (const g of glyphs) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rotation);
      ctx.fillStyle = paint(ctx, n.fill, n.width, n.height, g);
      ctx.fillText(g.text, -g.ink / 2, 0);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = n.color;
    paintGlyphs("fillText");
  }
  ctx.restore();
}

/**
 * Draws a text layer: highlight bands behind each line, then the outline strokes, then the fills, so the outline
 * sits behind the letters and never covers a neighbouring word. List markers are drawn with the text, in the indent.
 * Wrapped in save/restore so the outline's line settings never reach the next node. A curved layer is drawn on an arc.
 */
function drawText(ctx: Ctx, n: TextNode, o: RenderOptions): void {
  // Asking for an uploaded font starts loading it; the canvas redraws once it is registered.
  if (n.font.assetId) o.image(n.font.assetId);
  const layout = layoutText(n, o.measure);
  if (n.curve) return drawCurvedText(ctx, n, layout, o);
  const size = layout.size;
  const left = -n.width / 2;
  const top = -n.height / 2;
  // Letters still to draw: all of them unless the layer is typing.
  const shown = o.reveal?.[n.id];
  let budget = shown === undefined ? Infinity : Math.round(Math.max(0, Math.min(1, shown)) * layout.lines.reduce((sum, l) => sum + graphemeCount(l.text), 0));
  const take = (s: string): string => {
    if (budget === Infinity) return s;
    const g = graphemes(s);
    const part = g.length <= budget ? s : g.slice(0, budget).join("");
    budget = Math.max(0, budget - g.length);
    return part;
  };
  // Every piece of text to paint, as its own run (a whole line, or one word of a justified line).
  const runs: Array<{ text: string; x: number; y: number }> = [];
  for (const line of layout.lines) {
    if (budget <= 0) break;
    const y = top + line.y + layout.lineHeight / 2;
    if (line.marker) runs.push({ text: line.marker, x: left, y });
    if (line.wordSpacing === 0) {
      runs.push({ text: take(line.text), x: left + line.x, y });
      continue;
    }
    let x = left + line.x;
    for (const word of line.text.split(" ")) {
      if (budget <= 0) break;
      runs.push({ text: take(word), x, y });
      if (budget !== Infinity) budget = Math.max(0, budget - 1); // the space after the word
      x += o.measure(`${word} `, n.font, size) + n.letterSpacing * (graphemeCount(word) + 1) + line.wordSpacing;
    }
  }

  ctx.save();
  ctx.font = fontString(n, size);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${n.letterSpacing}px`;

  if (n.highlight) {
    const pad = n.highlight.padding ?? HIGHLIGHT_PAD * size;
    const radius = n.highlight.radius ?? HIGHLIGHT_RADIUS * size;
    const h = size + 2 * pad;
    ctx.fillStyle = n.highlight.color;
    for (const line of layout.lines) {
      if (line.text === "") continue;
      // A justified line is drawn to the column's edge (its word spacing adds up to that), so its band reaches there too.
      const w = line.width + line.wordSpacing * (line.text.split(" ").length - 1);
      const y = top + line.y + layout.lineHeight / 2;
      ctx.beginPath();
      ctx.roundRect(left + line.x - pad, y - h / 2, w + 2 * pad, h, radius);
      ctx.fill();
    }
  }

  if (n.extrude && n.extrude.depth > 0) {
    ctx.fillStyle = n.extrude.color;
    for (const s of extrudeSteps(n.extrude)) {
      for (const r of runs) ctx.fillText(r.text, r.x + s.dx, r.y + s.dy);
    }
  }

  if (n.outline && n.outline.width > 0) {
    // The stroke is centred on the glyph edge, so half of it is hidden under the fill; double the width to show the full outline.
    ctx.lineWidth = n.outline.width * 2;
    ctx.lineJoin = "round";
    ctx.strokeStyle = n.outline.color;
    for (const r of runs) ctx.strokeText(r.text, r.x, r.y);
  }

  const textPaint = n.fill ? paint(ctx, n.fill, n.width, n.height) : n.color;
  ctx.fillStyle = textPaint;
  for (const r of runs) ctx.fillText(r.text, r.x, r.y);

  if (n.decoration && n.decoration !== "none") {
    ctx.strokeStyle = textPaint;
    ctx.lineWidth = Math.max(1, size * 0.075);
    const dy = n.decoration === "underline" ? size * 0.44 : 0;
    for (const line of layout.lines) {
      if (line.text.trim() === "") continue;
      const lw = line.width + line.wordSpacing * (line.text.split(" ").length - 1);
      const y = top + line.y + layout.lineHeight / 2 + dy;
      ctx.beginPath();
      ctx.moveTo(left + line.x, y);
      ctx.lineTo(left + line.x + lw, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSticker(ctx: Ctx, n: StickerNode, o: RenderOptions): void {
  const state = o.image(n.assetId);
  if (typeof state === "object" && (state.frames ?? 1) > 1) {
    const frames = state.frames!;
    const [sheetW, sheetH] = sourceSize(state.source, state.width * frames, state.height);
    const fw = sheetW / frames;
    const i = spriteFrame(frames, state.fps ?? 12, o.fxTimeMs ?? 0);
    ctx.drawImage(state.source, i * fw, 0, fw, sheetH, -n.width / 2, -n.height / 2, n.width, n.height);
  } else if (typeof state === "object") ctx.drawImage(state.source, -n.width / 2, -n.height / 2, n.width, n.height);
  else {
    ctx.fillStyle = PLACEHOLDER_FILL;
    ctx.fillRect(-n.width / 2, -n.height / 2, n.width, n.height);
  }
}

/** Draws one layer. `assets` (the document's) lets a missing clip be labelled as a clip, not a photo. */
export function drawNode(ctx: Ctx, n: Node, o: RenderOptions, assets?: Doc["assets"]): void {
  switch (n.type) {
    case "shape":
      return drawShape(ctx, n);
    case "frame":
      return drawFrame(ctx, n, o, assets);
    case "text":
      return drawText(ctx, n, o);
    case "sticker":
      return drawSticker(ctx, n, o);
    case "chart":
      return drawChart(ctx, n);
    case "table":
      return drawTable(ctx, n, o);
    case "group":
      return;
  }
}

/** Points around a circle that die-cut copies are stamped at: enough that thick outlines show no gaps. */
const DIE_CUT_STEPS = 24;

/**
 * A die-cut outline: the layer's silhouette in the outline colour, stamped in a ring around it, then the layer is
 * drawn on top. The silhouette follows see-through edges (a cut-out photo, a sticker, erased parts).
 */
function drawDieCut(ctx: Ctx, node: FrameNode | StickerNode, cut: DieCut, o: RenderOptions, assets?: Doc["assets"]): void {
  const m = "getTransform" in ctx ? ctx.getTransform() : null;
  const s = Math.max(1, Math.min(4, m ? Math.hypot(m.a, m.b) : 1));
  const lw = node.width + cut.width * 2;
  const lh = node.height + cut.width * 2;
  const scratch = makeScratch(lw * s, lh * s);
  if (!scratch) return;
  const sc = scratch.ctx;
  sc.scale(s, s);
  sc.translate(lw / 2, lh / 2);
  drawNode(sc, node, o, assets);
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalCompositeOperation = "source-in";
  sc.fillStyle = cut.color;
  sc.fillRect(0, 0, scratch.canvas.width, scratch.canvas.height);
  for (const ring of cut.width > 6 ? [1, 0.5] : [1]) {
    for (let k = 0; k < DIE_CUT_STEPS; k++) {
      const a = (k / DIE_CUT_STEPS) * Math.PI * 2;
      ctx.drawImage(scratch.canvas, -lw / 2 + Math.cos(a) * cut.width * ring, -lh / 2 + Math.sin(a) * cut.width * ring, lw, lh);
    }
  }
}

/**
 * A shadow cast inside the outline of a shape or photo frame: the outline is the clip, and a band around it (a big
 * rectangle with the outline as its hole) casts its shadow inwards. The band itself lies outside the clip.
 */
function drawInnerShadow(ctx: Ctx, node: ShapeNode | FrameNode, sh: Shadow, scale: number): void {
  const outline = node.type === "shape" ? node.geometry : node.shape;
  const w = node.width;
  const h = node.height;
  const big = Math.max(w, h) * 4 + sh.blur * 4 + Math.abs(sh.offsetX) + Math.abs(sh.offsetY);
  ctx.save();
  const path = trace(ctx, outline, w, h);
  if (outline.kind === "path" && !path) {
    ctx.restore();
    return;
  }
  if (path) ctx.clip(path);
  else ctx.clip();
  ctx.shadowColor = sh.color;
  ctx.shadowBlur = sh.blur * scale;
  ctx.shadowOffsetX = sh.offsetX * scale;
  ctx.shadowOffsetY = sh.offsetY * scale;
  ctx.fillStyle = "#000000";
  if (path) {
    const band = new Path2D();
    band.rect(-big, -big, big * 2, big * 2);
    band.addPath(path);
    ctx.fill(band, "evenodd");
  } else {
    trace(ctx, outline, w, h);
    ctx.rect(-big, -big, big * 2, big * 2);
    ctx.fill("evenodd");
  }
  ctx.restore();
}

/**
 * A glow: the layer is drawn far outside the canvas with a zero-offset shadow pointed back at where it really is,
 * so only the soft light shows and a see-through layer isn't drawn twice. `m` is the layer's device matrix.
 */
function castGlow(ctx: Ctx, node: Node, glow: { color: string; blur: number }, m: Mat, o: RenderOptions, assets?: Doc["assets"]): void {
  const scale = Math.hypot(m[0], m[1]) || 1;
  const far = 100_000 / scale;
  ctx.save();
  ctx.shadowColor = glow.color;
  ctx.shadowBlur = glow.blur * scale;
  ctx.shadowOffsetX = -m[0] * far;
  ctx.shadowOffsetY = -m[1] * far;
  ctx.translate(far, 0);
  // Twice for a stronger light: one canvas shadow is faint at large blurs.
  drawNode(ctx, node, o, assets);
  drawNode(ctx, node, o, assets);
  ctx.restore();
}

/** Opacity of a node times every enclosing group's. */
function effectiveOpacity(doc: Doc, id: string): number {
  let alpha = 1;
  for (let at: string | null = id; at; at = parentOf(doc, at)) alpha *= doc.nodes[at]?.opacity ?? 1;
  return alpha;
}

function makeScratch(width: number, height: number): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx } | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  return null;
}

function drawNodeWithFx(ctx: Ctx, node: Node, o: RenderOptions, fx: LayerFx | null, assets?: Doc["assets"]): void {
  const needsFx = fx !== null && fx.kind !== "none" && fx.kind !== "shake" && fx.intensity > 0 && "width" in node;
  if (!needsFx) {
    drawNode(ctx, node, o, assets);
    return;
  }
  const pad = fx.kind === "glow" || fx.kind === "halation" || fx.kind === "streak" || fx.kind === "rays" || fx.kind === "neon" || fx.kind === "zoomblur" ? 28 : 4;
  const scaleFactor = Math.min(2, Math.max(1, o.dpr));
  const lw = node.width + pad * 2;
  const lh = node.height + pad * 2;
  const scratch = makeScratch(lw * scaleFactor, lh * scaleFactor);
  if (!scratch) {
    drawNode(ctx, node, o, assets);
    return;
  }
  scratch.ctx.save();
  scratch.ctx.scale(scaleFactor, scaleFactor);
  scratch.ctx.translate(lw / 2, lh / 2);
  drawNode(scratch.ctx, node, o, assets);
  scratch.ctx.restore();
  ctx.save();
  ctx.translate(-lw / 2, -lh / 2);
  ctx.scale(1 / scaleFactor, 1 / scaleFactor);
  applyCanvasFx(ctx, scratch.canvas, scratch.canvas.width, scratch.canvas.height, fx, o.fxTimeMs ?? 0);
  ctx.restore();
}

/** The node's blend mode, or the nearest enclosing group's (a group paints nothing, so its mode reaches its children). */
export function effectiveBlend(doc: Doc, id: string): BlendMode {
  for (let at: string | null = id; at; at = parentOf(doc, at)) {
    const blend = doc.nodes[at]?.blend;
    if (blend && blend !== "normal") return blend;
  }
  return "normal";
}

/**
 * The node's shadow, or the nearest enclosing group's. A group paints nothing itself, so its shadow is
 * applied to each child that has none of its own (not to the group's drawing as a whole).
 */
function effectiveShadow(doc: Doc, id: string): Shadow | null {
  for (let at: string | null = id; at; at = parentOf(doc, at)) {
    const shadow = doc.nodes[at]?.shadow;
    if (shadow) return shadow;
  }
  return null;
}

/**
 * Covers the artboard with a background photo, centred, with the same cover fit as a frame. Drawn from the centre of
 * the artboard (the caller has translated there). The photo can overhang the artboard on one side, so it is clipped.
 * While it loads, or if it is missing, the white base painted by `paint` stays.
 */
function drawBackgroundImage(ctx: Ctx, assetId: string, w: number, h: number, o: RenderOptions): void {
  const state = o.image(assetId);
  if (typeof state !== "object") return;
  const scale = Math.max(w / state.width, h / state.height);
  const dw = state.width * scale;
  const dh = state.height * scale;
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.drawImage(state.source, -dw / 2, -dh / 2, dw, dh);
}

/**
 * Paints the artboard and its layers. `base` maps artboard units to device pixels
 * (viewport × dpr on screen; a plain scale for export).
 */
export function renderDoc(ctx: Ctx, doc: Doc, base: Mat, o: RenderOptions, opts: { shadow?: boolean; background?: boolean } = {}): void {
  const { width, height, background } = doc.artboard;
  const alpha = o.alpha ?? 1;
  ctx.setTransform(...base);
  if (opts.background !== false) {
    ctx.save();
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (opts.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.14)";
      ctx.shadowBlur = 24 * o.dpr;
      ctx.shadowOffsetY = 6 * o.dpr;
    }
    if (o.transparencyGrid) {
      const cell = Math.max(12, Math.min(32, Math.round(Math.min(width, height) / 40)));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#E5E5EA";
      for (let y = 0; y < height; y += cell) {
        for (let x = ((Math.floor(y / cell) % 2) * cell); x < width; x += cell * 2) {
          ctx.fillRect(x, y, Math.min(cell, width - x), Math.min(cell, height - y));
        }
      }
      clearShadow(ctx);
    }
    ctx.fillStyle = paint(ctx, background, width, height);
    // Gradients are built around the origin; draw the background centred, then move back.
    ctx.translate(width / 2, height / 2);
    ctx.fillRect(-width / 2, -height / 2, width, height);
    if (background.type === "image") {
      // The white base above already casts the artboard's shadow; the photo must not cast a second one.
      clearShadow(ctx);
      drawBackgroundImage(ctx, background.assetId, width, height, o);
    }
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  paintLayers(ctx, doc, base, o, drawOrder(doc), null);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** The glow of the node, or of the nearest enclosing group (which paints nothing itself), like `effectiveShadow`. */
function effectiveGlow(doc: Doc, id: string): { color: string; blur: number } | null {
  for (let at: string | null = id; at; at = parentOf(doc, at)) {
    const glow = doc.nodes[at]?.glow;
    if (glow) return glow;
  }
  return null;
}

/** The outermost mask group that holds `id`, below `within` (the mask group being painted, or null for the artboard). */
function maskGroupOf(doc: Doc, id: string, within: string | null): string | null {
  let found: string | null = null;
  for (let at = parentOf(doc, id); at && at !== within; at = parentOf(doc, at)) {
    const node = doc.nodes[at];
    if (node?.type === "group" && node.mask && node.children.length > 1) found = at;
  }
  return found;
}

const isUnder = (doc: Doc, id: string, ancestor: string): boolean => {
  for (let at: string | null = id; at; at = parentOf(doc, at)) if (at === ancestor) return true;
  return false;
};

/** Paints `leaves` (visible leaf layers, bottom to top). The layers of a mask group are painted together, through their mask. */
function paintLayers(ctx: Ctx, doc: Doc, base: Mat, o: RenderOptions, leaves: readonly string[], within: string | null): void {
  const done = new Set<string>();
  for (const id of leaves) {
    if (done.has(id)) continue;
    const mask = maskGroupOf(doc, id, within);
    if (!mask) {
      paintLayer(ctx, doc, base, o, id);
      continue;
    }
    const inside = leaves.filter((leaf) => isUnder(doc, leaf, mask));
    for (const leaf of inside) done.add(leaf);
    paintMasked(ctx, doc, base, o, mask, inside);
  }
}

/**
 * A mask group: its other layers are painted on a canvas of their own, then cut to the mask layer (the group's first,
 * bottom child) by keeping only what lies under the mask's paint, and the result is drawn in one go. Where no extra
 * canvas can be made (tests), the layers are painted unmasked.
 */
function paintMasked(ctx: Ctx, doc: Doc, base: Mat, o: RenderOptions, maskId: string, leaves: readonly string[]): void {
  const group = doc.nodes[maskId];
  if (group?.type !== "group") return;
  const maskRoot = group.children[0]!;
  const maskLeaves = leaves.filter((id) => isUnder(doc, id, maskRoot));
  const contentLeaves = leaves.filter((id) => !isUnder(doc, id, maskRoot));
  const canvas = (ctx as { canvas?: { width: number; height: number } }).canvas;
  const content = canvas ? makeScratch(canvas.width, canvas.height) : null;
  const shape = canvas ? makeScratch(canvas.width, canvas.height) : null;
  if (!content || !shape) {
    paintLayers(ctx, doc, base, o, contentLeaves, maskId);
    return;
  }
  paintLayers(content.ctx, doc, base, o, contentLeaves, maskId);
  paintLayers(shape.ctx, doc, base, o, maskLeaves, maskId);
  content.ctx.setTransform(1, 0, 0, 1, 0, 0);
  content.ctx.globalAlpha = 1;
  content.ctx.globalCompositeOperation = "destination-in";
  content.ctx.drawImage(shape.canvas, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(content.canvas, 0, 0);
  ctx.restore();
}

/**
 * Draws one layer at the current transform, centred on the origin: its die-cut outline, the layer and its inner
 * shadow, without opacity, blend, shadow or glow. For exporting a layer as a picture on its own (SVG export).
 */
export function drawLayerAlone(ctx: Ctx, doc: Doc, id: string, o: RenderOptions): void {
  const node = doc.nodes[id];
  if (!node) return;
  const cut = (node.type === "frame" || node.type === "sticker") && node.dieCut && node.dieCut.width > 0 ? node.dieCut : null;
  if (cut) drawDieCut(ctx, node as FrameNode | StickerNode, cut, o, doc.assets);
  drawNode(ctx, node, o, doc.assets);
  const m = "getTransform" in ctx ? ctx.getTransform() : null;
  if (node.innerShadow && (node.type === "shape" || node.type === "frame")) drawInnerShadow(ctx, node, node.innerShadow, m ? Math.hypot(m.a, m.b) : 1);
}

/** Paints one leaf layer at its place: opacity, blend, shadow, glow, die-cut, effects and inner shadow. */
function paintLayer(ctx: Ctx, doc: Doc, base: Mat, o: RenderOptions, id: string): void {
  const { width } = doc.artboard;
  const alpha = o.alpha ?? 1;
  const node = doc.nodes[id];
  if (!node || id === o.hidden) return;
  const fx = o.layerFx?.(id) ?? null;
  const shake = fx ? fxShakeOffset(fx, o.fxTimeMs ?? 0, "width" in node ? node.width : width) : null;
  let mat = worldMatrix(doc, id);
  if (shake && (shake.dx !== 0 || shake.dy !== 0 || shake.scale !== 1 || shake.rotationDeg !== 0)) {
    const shifted = shake.dx !== 0 || shake.dy !== 0 ? multiply([1, 0, 0, 1, shake.dx, shake.dy], mat) : mat;
    if (shake.scale !== 1 || shake.rotationDeg !== 0) {
      const r = (shake.rotationDeg * Math.PI) / 180;
      const c = Math.cos(r) * shake.scale;
      const s = Math.sin(r) * shake.scale;
      mat = multiply(shifted, [c, s, -s, c, 0, 0]);
    } else {
      mat = shifted;
    }
  }
  const full = multiply(base, mat);
  const scale = Math.hypot(full[0], full[1]);
  ctx.setTransform(...full);
  if (o.wireframe) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#1D1D1F";
    ctx.lineWidth = 1 / Math.max(0.01, scale);
    if (node.type === "shape" || node.type === "frame") {
      const outline = node.type === "shape" ? node.geometry : node.shape;
      const path = trace(ctx, outline, node.width, node.height);
      if (path) ctx.stroke(path);
      else ctx.stroke();
    } else if ("width" in node) {
      ctx.strokeRect(-node.width / 2, -node.height / 2, node.width, node.height);
    }
    return;
  }
  const soloFade = o.soloLayerId && !isUnder(doc, id, o.soloLayerId) ? 0.12 : 1;
  ctx.globalAlpha = effectiveOpacity(doc, id) * alpha * soloFade;
  const blend = effectiveBlend(doc, id);
  if (blend !== "normal") ctx.globalCompositeOperation = blend;
  // A group paints nothing, so its shadow and glow reach its children. A frame clips its photo, which would hide its
  // own shadow, so the frame's outline casts the shadow first (castShadow) and the photo is drawn without one.
  const shadow = node.type === "group" ? null : effectiveShadow(doc, id);
  const glow = node.type === "group" ? null : effectiveGlow(doc, id);
  const cut = (node.type === "frame" || node.type === "sticker") && node.dieCut && node.dieCut.width > 0 ? node.dieCut : null;
  const draw = () => {
    if (glow && glow.blur > 0) castGlow(ctx, node, glow, full, o, doc.assets);
    if (shadow && node.type === "frame" && !cut) castShadow(ctx, node, shadow, full);
    else if (shadow) setShadow(ctx, shadow, scale);
    // The die-cut outline carries the shadow, so the sticker inside it doesn't cast a second one.
    if (cut) {
      drawDieCut(ctx, node as FrameNode | StickerNode, cut, o, doc.assets);
      if (shadow) clearShadow(ctx);
    }
    drawNodeWithFx(ctx, node, o, fx, doc.assets);
    if (shadow && node.type !== "frame" && !cut) clearShadow(ctx);
    if (node.innerShadow && (node.type === "shape" || node.type === "frame")) drawInnerShadow(ctx, node, node.innerShadow, scale);
  };
  const look = o.looks?.[id];
  if (look) {
    ctx.save();
    if (look.wipe < 1 && "width" in node) {
      ctx.beginPath();
      ctx.rect(-node.width / 2, -node.height / 2, node.width * Math.max(0, look.wipe), node.height);
      ctx.clip();
    }
    // Canvas blur is in device pixels, so it's scaled by how big an artboard pixel is drawn.
    if (look.blur > 0 && "filter" in ctx) ctx.filter = `blur(${(look.blur * (o.blurMax ?? 36) * scale).toFixed(1)}px)`;
    draw();
    ctx.restore();
  } else {
    draw();
  }
  if (blend !== "normal") ctx.globalCompositeOperation = "source-over";
}

/** Clears the canvas and paints the document through the viewport. */
export function renderScene(ctx: CanvasRenderingContext2D, doc: Doc, v: Viewport, o: RenderOptions): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const s = o.dpr * v.zoom;
  const activeScene = doc.video?.scenes[doc.video.current];
  const sceneFx = activeScene && doc.video?.fx ? doc.video.fx[activeScene.id] : undefined;
  if (sceneFx && sceneFx.kind !== "none" && sceneFx.kind !== "shake" && sceneFx.intensity > 0) {
    const pw = Math.max(1, Math.round(doc.artboard.width * s));
    const ph = Math.max(1, Math.round(doc.artboard.height * s));
    const scratch = makeScratch(pw, ph);
    if (scratch) {
      renderDoc(scratch.ctx, doc, [s, 0, 0, s, 0, 0], o);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, o.dpr * v.panX, o.dpr * v.panY);
      ctx.shadowColor = "rgba(0,0,0,0.14)";
      ctx.shadowBlur = 24 * o.dpr;
      ctx.shadowOffsetY = 6 * o.dpr;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, pw, ph);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      applyCanvasFx(ctx, scratch.canvas, pw, ph, sceneFx, o.fxTimeMs ?? 600);
      ctx.restore();
      return;
    }
  }
  renderDoc(ctx, doc, [s, 0, 0, s, o.dpr * v.panX, o.dpr * v.panY], o, { shadow: true });
}
