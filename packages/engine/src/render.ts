import type { Doc, Fill, FrameNode, LayerFx, Node, ShapeNode, StickerNode, TextNode } from "@vash/schema";
import { isNeutral, type FilterFn } from "./filters";
import { applyCanvasFx, fxShakeOffset } from "./fx";
import { multiply, type Mat } from "./math";
import { drawOrder, parentOf, worldMatrix } from "./scene";
import { graphemeCount, graphemes, layoutText, type Measure } from "./text";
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
}

const PLACEHOLDER_FILL = "#ECECEE";
const PLACEHOLDER_INK = "#8E8E93";

export const fontString = (n: TextNode, size: number) => `${n.font.style} ${n.font.weight} ${size}px "${n.font.family}", system-ui, sans-serif`;

function paint(ctx: Ctx, fill: Fill, w: number, h: number): string | CanvasGradient {
  if (fill.type === "solid") return fill.color;
  // CSS convention: 0° points up, 90° right, across the node's box.
  const a = ((fill.angle - 90) * Math.PI) / 180;
  const dx = (Math.cos(a) * w) / 2;
  const dy = (Math.sin(a) * h) / 2;
  const g = ctx.createLinearGradient(-dx, -dy, dx, dy);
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

type Outline = { kind: "rect"; cornerRadius: number } | { kind: "ellipse" } | { kind: "polygon"; sides: number } | { kind: "path"; d: string };

/** Traces the outline on the current path; returns a Path2D instead for SVG paths. */
function trace(ctx: Ctx, shape: Outline, w: number, h: number): Path2D | null {
  ctx.beginPath();
  switch (shape.kind) {
    case "rect": {
      const r = Math.min(shape.cornerRadius, w / 2, h / 2);
      if (r > 0) ctx.roundRect(-w / 2, -h / 2, w, h, r);
      else ctx.rect(-w / 2, -h / 2, w, h);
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

function drawShape(ctx: Ctx, n: ShapeNode): void {
  const path = trace(ctx, n.geometry, n.width, n.height);
  if (n.geometry.kind === "path" && !path) return;
  if (n.fill) {
    ctx.fillStyle = paint(ctx, n.fill, n.width, n.height);
    if (path) ctx.fill(path);
    else ctx.fill();
  }
  if (n.stroke && n.stroke.width > 0) {
    ctx.strokeStyle = n.stroke.color;
    ctx.lineWidth = n.stroke.width;
    if (path) ctx.stroke(path);
    else ctx.stroke();
  }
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
    ctx.drawImage(frameSource(ctx, n, state, drawn, o), drawn.x, drawn.y, dw, dh);
  } else if (state === "missing") {
    drawPlaceholder(ctx, w, h, assets?.[n.content!.assetId]?.kind === "video" ? "Clip unavailable" : "Photo unavailable");
  } else if (state === "loading") {
    ctx.fillStyle = PLACEHOLDER_FILL;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  } else {
    drawPlaceholder(ctx, w, h, "Drop a photo");
  }
  ctx.restore();
}

function drawText(ctx: Ctx, n: TextNode, o: RenderOptions): void {
  const layout = layoutText(n, o.measure);
  ctx.fillStyle = n.color;
  ctx.font = fontString(n, layout.size);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${n.letterSpacing}px`;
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
  for (const line of layout.lines) {
    if (budget <= 0) break;
    const y = top + line.y + layout.lineHeight / 2;
    if (line.wordSpacing === 0) {
      ctx.fillText(take(line.text), left + line.x, y);
      continue;
    }
    let x = left + line.x;
    for (const word of line.text.split(" ")) {
      if (budget <= 0) break;
      ctx.fillText(take(word), x, y);
      if (budget !== Infinity) budget = Math.max(0, budget - 1); // the space after the word
      x += o.measure(`${word} `, n.font, layout.size) + n.letterSpacing * (graphemeCount(word) + 1) + line.wordSpacing;
    }
  }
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
    case "group":
      return;
  }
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
    ctx.fillStyle = paint(ctx, background, width, height);
    // Gradients are built around the origin; draw the background centred, then move back.
    ctx.translate(width / 2, height / 2);
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  for (const id of drawOrder(doc)) {
    const node = doc.nodes[id];
    if (!node || id === o.hidden) continue;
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
    ctx.setTransform(...full);
    ctx.globalAlpha = effectiveOpacity(doc, id) * alpha;
    const look = o.looks?.[id];
    if (look) {
      ctx.save();
      if (look.wipe < 1 && "width" in node) {
        ctx.beginPath();
        ctx.rect(-node.width / 2, -node.height / 2, node.width * Math.max(0, look.wipe), node.height);
        ctx.clip();
      }
      // Canvas blur is in device pixels, so it's scaled by how big an artboard pixel is drawn.
      if (look.blur > 0 && "filter" in ctx) ctx.filter = `blur(${(look.blur * (o.blurMax ?? 36) * Math.hypot(full[0], full[1])).toFixed(1)}px)`;
      drawNodeWithFx(ctx, node, o, fx, doc.assets);
      ctx.restore();
    } else {
      drawNodeWithFx(ctx, node, o, fx, doc.assets);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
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
