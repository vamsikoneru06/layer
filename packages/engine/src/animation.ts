import {
  LIMITS,
  type CameraKind,
  type CameraMove,
  type Doc,
  type FrameContent,
  type Keyframe,
  type KeyframeEase,
  type LayerAnimation,
  type LayerMotion,
  type LayerSettings,
  type LoopKind,
  type MotionKind,
  type MotionPath,
  type NodeId,
  type VideoTimeline,
} from "@vash/schema";
import type { Command } from "./commands";

/**
 * Layer animations for video scenes. Each top-level layer can have an "in" motion (starts `delayMs`
 * into the scene) and an "out" motion (ends `delayMs` before the scene ends). Times are milliseconds
 * into the scene.
 *
 * `motionAt` gives one layer's state at a moment. `dx` and `dy` are fractions of the artboard (0.1 is
 * a tenth of its width or height), like `TransitionState` in timeline.ts, so the caller decides the
 * pixels. `animateView` applies the state to a scene's top-level layers, and each frame's camera
 * move (a slow zoom or pan across its photo or clip over the whole scene). `textReveal` gives how much
 * of each typewriter text shows.
 */

export interface MotionState {
  /** Opacity multiplier, 0 to 1. */
  alpha: number;
  /** Horizontal offset as a fraction of the artboard width. */
  dx: number;
  /** Vertical offset as a fraction of the artboard height. */
  dy: number;
  /** Scale about the layer centre. 1 leaves the layer as it is. */
  scale: number;
  /** Extra rotation in degrees. */
  rotation: number;
  /** Vertical squash for a flip, 0 (edge-on) to 1. */
  flip: number;
  /** Blur, 0 (sharp) to 1 (`BLUR_MAX` artboard pixels). */
  blur: number;
  /** How much of the layer shows from its left edge, 0 to 1 (a wipe). */
  wipe: number;
}

const REST: MotionState = { alpha: 1, dx: 0, dy: 0, scale: 1, rotation: 0, flip: 1, blur: 0, wipe: 1 };

/** The strongest blur of a blur motion, in artboard pixels. */
export const BLUR_MAX = 36;

/** How far a slide starts from its resting place, as a fraction of the artboard. */
const SLIDE_OFFSET = 0.1;

const finite = (v: number, fallback = 0): number => (Number.isFinite(v) ? v : fallback);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** Turns -0 into 0. */
const clean = (v: number): number => (v === 0 ? 0 : v);
const easeOut = (p: number): number => 1 - (1 - p) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function easeCurve(kind: KeyframeEase, p: number): number {
  const t = clamp01(p);
  switch (kind) {
    case "linear":
      return t;
    case "ease-in":
      return t * t * t;
    case "ease-out":
      return 1 - (1 - t) ** 3;
    case "ease-in-out":
      return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  }
}

export interface KeyframeSample {
  dx: number;
  dy: number;
  scale: number;
  rotation: number;
  opacity: number;
}

const KF_REST: KeyframeSample = { dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1 };

/** Interpolates a layer's keyframes at `local` ms into the scene. */
export function keyframesAt(keyframes: readonly Keyframe[], local: number): KeyframeSample {
  if (keyframes.length === 0) return KF_REST;
  const sorted = [...keyframes].sort((a, b) => a.timeMs - b.timeMs);
  const val = (k: Keyframe): KeyframeSample => ({
    dx: k.dx ?? 0,
    dy: k.dy ?? 0,
    scale: k.scale ?? 1,
    rotation: k.rotation ?? 0,
    opacity: k.opacity ?? 1,
  });
  const first = sorted[0]!;
  if (local <= first.timeMs) return val(first);
  const last = sorted[sorted.length - 1]!;
  if (local >= last.timeMs) return val(last);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (local >= a.timeMs && local <= b.timeMs) {
      const span = b.timeMs - a.timeMs;
      const t = span > 0 ? easeCurve(b.ease ?? "ease-in-out", (local - a.timeMs) / span) : 1;
      const va = val(a);
      const vb = val(b);
      return {
        dx: clean(lerp(va.dx, vb.dx, t)),
        dy: clean(lerp(va.dy, vb.dy, t)),
        scale: clean(Math.max(0.01, lerp(va.scale, vb.scale, t))),
        rotation: clean(lerp(va.rotation, vb.rotation, t)),
        opacity: clean(clamp01(lerp(va.opacity, vb.opacity, t))),
      };
    }
  }
  return KF_REST;
}

/** Evaluates a smooth Catmull-Rom motion path at `local` ms into the scene. */
export function motionPathAt(mp: MotionPath, local: number): { dx: number; dy: number; rotation: number } {
  const pts = mp.points;
  if (pts.length < 2) return { dx: pts[0]?.x ?? 0, dy: pts[0]?.y ?? 0, rotation: 0 };
  const raw = mp.durationMs > 0 ? clamp01((finite(local) - finite(mp.delayMs)) / mp.durationMs) : local >= mp.delayMs ? 1 : 0;
  const u = easeCurve(mp.ease, raw) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(u));
  const t = u - i;
  const p0 = pts[Math.max(0, i - 1)]!;
  const p1 = pts[i]!;
  const p2 = pts[i + 1]!;
  const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
  const t2 = t * t;
  const t3 = t2 * t;
  const evalAxis = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  const derivAxis = (a: number, b: number, c: number, d: number) =>
    0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t2);
  const dx = clean(evalAxis(p0.x, p1.x, p2.x, p3.x));
  const dy = clean(evalAxis(p0.y, p1.y, p2.y, p3.y));
  let rotation = 0;
  if (mp.orient) {
    const vx = derivAxis(p0.x, p1.x, p2.x, p3.x);
    const vy = derivAxis(p0.y, p1.y, p2.y, p3.y);
    if (Math.hypot(vx, vy) > 1e-4) rotation = clean((Math.atan2(vy, vx) * 180) / Math.PI);
  }
  return { dx, dy, rotation };
}
/** Lands and bounces twice, like a dropped ball. */
function bounceOut(p: number): number {
  if (p < 0.55) return (p / 0.55) ** 2;
  if (p < 0.82) return 1 - 0.12 * Math.sin(((p - 0.55) / 0.27) * Math.PI);
  return 1 - 0.04 * Math.sin(((p - 0.82) / 0.18) * Math.PI);
}

/**
 * The state of one motion at linear progress `p` (0 to 1). 0 is the hidden, offset or shrunk start
 * and 1 is the resting state. "in" runs p from 0 to 1; "out" runs it from 1 to 0, so the out motion is
 * the in motion played backwards.
 */
function stateAt(kind: MotionKind, p: number, ease?: KeyframeEase): MotionState {
  if (p >= 1) return REST;
  const e = ease ? easeCurve(ease, p) : easeOut(p);
  const away = 1 - e;
  switch (kind) {
    case "fade":
      return { ...REST, alpha: e };
    // A slide-up comes in from below and moves up into place; the others follow the same rule.
    case "slide-up":
      return { ...REST, dy: away * SLIDE_OFFSET };
    case "slide-down":
      return { ...REST, dy: -away * SLIDE_OFFSET };
    case "slide-left":
      return { ...REST, dx: away * SLIDE_OFFSET };
    case "slide-right":
      return { ...REST, dx: -away * SLIDE_OFFSET };
    case "zoom-in":
      return { ...REST, scale: lerp(0.6, 1, e) };
    case "zoom-out":
      return { ...REST, scale: lerp(1.3, 1, e) };
    case "pop":
      // Grows to 1.1 (the overshoot) and settles back to 1 while fading in.
      return { ...REST, alpha: easeOut(clamp01(p / 0.5)), scale: p < 0.7 ? 1.1 * easeOut(p / 0.7) : lerp(1.1, 1, easeOut((p - 0.7) / 0.3)) };
    case "blur":
      // Comes into focus while fading in, settling from slightly larger.
      return { ...REST, alpha: e, blur: away, scale: lerp(1.06, 1, e) };
    case "flip":
      // Turns over a horizontal axis: starts edge-on and opens to full height.
      return { ...REST, alpha: clamp01(p * 4), flip: e };
    case "bounce":
      // Drops in from above and bounces to rest.
      return { ...REST, alpha: clamp01(p * 5), dy: -(1 - bounceOut(p)) * SLIDE_OFFSET * 1.5 };
    case "wipe":
      return { ...REST, wipe: e };
    default:
      return REST;
  }
}

/**
 * Linear progress through a motion's window. "in" starts `delayMs` into the scene; "out" ends
 * `delayMs` before the end. A zero-length window switches at its start.
 */
function progressAt(m: LayerMotion, local: number, sceneMs: number, out: boolean): number {
  const dur = Math.max(0, finite(m.durationMs));
  const delay = Math.max(0, finite(m.delayMs));
  const start = out ? sceneMs - delay - dur : delay;
  const t = dur > 0 ? clamp01((local - start) / dur) : local >= start ? 1 : 0;
  return out ? 1 - t : t;
}

/**
 * A loop's state `ms` after it starts. Loops are small and repeat for the rest of the scene; `dy` is a
 * fraction of the artboard height like the other motions.
 */
export function loopAt(kind: LoopKind, ms: number): Pick<MotionState, "dy" | "scale" | "rotation"> {
  const s = Math.max(0, finite(ms)) / 1000;
  const wave = (perSecond: number) => Math.sin(s * perSecond * 2 * Math.PI);
  switch (kind) {
    case "pulse":
      return { dy: 0, scale: 1 + 0.05 * wave(1), rotation: 0 };
    case "float":
      return { dy: -0.008 * wave(0.4), scale: 1, rotation: 0 };
    case "spin":
      return { dy: 0, scale: 1, rotation: (s * 90) % 360 };
    case "wiggle":
      return { dy: 0, scale: 1, rotation: 4 * wave(2.5) };
    case "swing":
      return { dy: 0, scale: 1, rotation: 8 * wave(0.8) };
    case "heartbeat": {
      // Two quick beats, then a rest, every 1.2 s.
      const t = (s % 1.2) / 1.2;
      const beat = (at: number) => Math.max(0, 1 - Math.abs(t - at) / 0.08);
      return { dy: 0, scale: 1 + 0.08 * beat(0.1) + 0.06 * beat(0.3), rotation: 0 };
    }
    default:
      return { dy: 0, scale: 1, rotation: 0 };
  }
}

/** The state of a layer `local` ms into a scene of `sceneMs` ms, with its "in", "out" and loop motions combined. */
export function motionAt(anim: LayerAnimation, local: number, sceneMs: number): MotionState {
  const t = finite(local);
  const end = finite(sceneMs);
  const a = stateAt(anim.in.kind, progressAt(anim.in, t, end, false), anim.ease);
  const b = stateAt(anim.out.kind, progressAt(anim.out, t, end, true), anim.ease);
  // A loop starts with the in motion.
  const delay = Math.max(0, finite(anim.in.delayMs));
  const l = anim.loop && t >= delay ? loopAt(anim.loop, t - delay) : { dy: 0, scale: 1, rotation: 0 };
  return {
    alpha: clean(clamp01(a.alpha * b.alpha)),
    dx: clean(a.dx + b.dx),
    dy: clean(a.dy + b.dy + l.dy),
    scale: clean(Math.max(0, a.scale * b.scale * l.scale)),
    rotation: clean(a.rotation + b.rotation + l.rotation),
    flip: clean(clamp01(a.flip * b.flip)),
    blur: clean(clamp01(Math.max(a.blur, b.blur))),
    wipe: clean(clamp01(Math.min(a.wipe, b.wipe))),
  };
}

/** True when a state moves, scales, turns or fades the layer. */
const moves = (m: MotionState): boolean => m.alpha !== 1 || m.dx !== 0 || m.dy !== 0 || m.scale !== 1 || m.rotation !== 0 || m.flip !== 1;

/**
 * Scene `view` with its animated top-level layers moved, scaled and faded to their state at `local`.
 * Returns a new document and leaves `view` alone. When nothing is animated at that moment, returns
 * `view` itself. Layers are scaled about their centres, which is where `transform.x/y` sits.
 */
export function animateView(view: Doc, layers: VideoTimeline["layers"], local: number, sceneMs: number): Doc {
  let nodes: Doc["nodes"] | null = null;
  for (const id of view.root) {
    const settings = layers[id];
    const node = view.nodes[id];
    if (!settings || !node) continue;
    const inWindow = (settings.startMs === undefined || local >= settings.startMs) && (settings.endMs == null || local <= settings.endMs);
    if (!inWindow) {
      nodes ??= { ...view.nodes };
      nodes[id] = { ...node, opacity: 0 };
      continue;
    }
    const m = settings.animation ? motionAt(settings.animation, local, sceneMs) : REST;
    const kf = settings.keyframes?.length ? keyframesAt(settings.keyframes, local) : KF_REST;
    const mp = settings.motionPath && settings.motionPath.points.length >= 2 ? motionPathAt(settings.motionPath, local) : { dx: 0, dy: 0, rotation: 0 };
    const changed =
      moves(m) ||
      kf.dx !== 0 ||
      kf.dy !== 0 ||
      kf.scale !== 1 ||
      kf.rotation !== 0 ||
      kf.opacity !== 1 ||
      mp.dx !== 0 ||
      mp.dy !== 0 ||
      mp.rotation !== 0;
    if (!changed) continue;
    nodes ??= { ...view.nodes };
    nodes[id] = {
      ...node,
      opacity: clean(clamp01(node.opacity * m.alpha * kf.opacity)),
      transform: {
        ...node.transform,
        x: node.transform.x + m.dx * view.artboard.width + kf.dx + mp.dx,
        y: node.transform.y + m.dy * view.artboard.height + kf.dy + mp.dy,
        rotation: node.transform.rotation + m.rotation + kf.rotation + mp.rotation,
        scaleX: node.transform.scaleX * m.scale * kf.scale,
        scaleY: node.transform.scaleY * m.scale * m.flip * kf.scale,
      },
    };
  }
  const p = sceneMs > 0 ? clamp01(finite(local) / sceneMs) : 1;
  for (const [id, settings] of Object.entries(layers)) {
    const camera = settings.camera;
    const node = (nodes ?? view.nodes)[id];
    if (!camera || node?.type !== "frame" || !node.content) continue;
    const asset = view.assets[node.content.assetId];
    if (!asset || (asset.kind === "audio" || asset.kind === "font")) continue;
    nodes ??= { ...view.nodes };
    nodes[id] = { ...node, content: cameraContent(camera, p, node, asset, node.content) };
  }
  return nodes ? { ...view, nodes } : view;
}

/* ----- Camera moves. ----- */

/** Slow at both ends, like a camera operator easing in and out. */
const smooth = (p: number): number => p * p * (3 - 2 * p);

/**
 * Where a frame's photo or clip sits at progress `p` (0 to 1) through its scene. Zooms grow or shrink
 * it by `amount`; pans zoom in by `amount` to get room, then move across that room, centred on where the
 * user placed the picture. The picture always covers the frame.
 */
export function cameraContent(
  camera: CameraMove,
  p: number,
  frame: { width: number; height: number },
  photo: { width: number; height: number },
  content: FrameContent,
): FrameContent {
  const e = smooth(clamp01(p));
  const amount = Math.max(0, finite(camera.amount));
  if (camera.kind === "zoom-in") return { ...content, scale: content.scale * lerp(1, 1 + amount, e) };
  if (camera.kind === "zoom-out") return { ...content, scale: content.scale * lerp(1 + amount, 1, e) };
  const scale = content.scale * (1 + amount);
  const fit = Math.max(frame.width / photo.width, frame.height / photo.height) * scale;
  // Room to move each way without an edge showing, less what the user's own placement already uses.
  const roomX = Math.max(0, (photo.width * fit - frame.width) / 2 - Math.abs(content.offsetX));
  const roomY = Math.max(0, (photo.height * fit - frame.height) / 2 - Math.abs(content.offsetY));
  const sweep: Record<Exclude<CameraKind, "zoom-in" | "zoom-out">, [number, number]> = {
    // The picture moves the named way: "pan-left" starts right of centre and ends left of it.
    "pan-left": [roomX, -roomX],
    "pan-right": [-roomX, roomX],
    "pan-up": [roomY, -roomY],
    "pan-down": [-roomY, roomY],
  };
  const [from, to] = sweep[camera.kind];
  const shift = lerp(from, to, e);
  const horizontal = camera.kind === "pan-left" || camera.kind === "pan-right";
  return {
    ...content,
    scale,
    offsetX: content.offsetX + (horizontal ? shift : 0),
    offsetY: content.offsetY + (horizontal ? 0 : shift),
  };
}

/* ----- Blur and wipe, which the renderer draws. ----- */

export interface LayerLook {
  /** 0 to 1 of `BLUR_MAX`. */
  blur: number;
  /** How much shows from the left edge, 0 to 1. */
  wipe: number;
}

/**
 * The blur and wipe of each top-level layer `local` ms into the scene. Only layers that are blurred or
 * part-wiped at that moment are listed; null when there are none.
 */
export function layerLooks(view: Doc, layers: VideoTimeline["layers"], local: number, sceneMs: number): Record<NodeId, LayerLook> | null {
  let out: Record<NodeId, LayerLook> | null = null;
  for (const id of view.root) {
    const animation = layers[id]?.animation;
    if (!animation) continue;
    const m = motionAt(animation, local, sceneMs);
    if (m.blur > 0 || m.wipe < 1) (out ??= {})[id] = { blur: m.blur, wipe: m.wipe };
  }
  return out;
}

/* ----- Typewriter text. ----- */

/**
 * How much of each typewriter text layer shows `local` ms into the scene, as a fraction of its
 * letters (1 is all of it). Only text layers whose in or out motion is "typewriter" are listed; null
 * when there are none, so plain scenes cost nothing.
 */
export function textReveal(view: Doc, layers: VideoTimeline["layers"], local: number, sceneMs: number): Record<NodeId, number> | null {
  let out: Record<NodeId, number> | null = null;
  for (const id of view.root) {
    const animation = layers[id]?.animation;
    if (!animation || view.nodes[id]?.type !== "text") continue;
    const typesIn = animation.in.kind === "typewriter";
    const typesOut = animation.out.kind === "typewriter";
    if (!typesIn && !typesOut) continue;
    const shown = Math.min(typesIn ? progressAt(animation.in, local, sceneMs, false) : 1, typesOut ? progressAt(animation.out, local, sceneMs, true) : 1);
    (out ??= {})[id] = shown;
  }
  return out;
}

/* ----- Editing. ----- */

/** Keeps a motion's values inside the limits the schema accepts, as whole milliseconds. */
const bounded = (v: number, max: number): number => Math.round(Math.max(0, Math.min(max, finite(v))));

const LOOP_KINDS: readonly LoopKind[] = ["pulse", "float", "spin", "wiggle", "swing", "heartbeat"];

function clampMotion(m: LayerMotion): LayerMotion {
  return { kind: m.kind, durationMs: bounded(m.durationMs, LIMITS.motionMsMax), delayMs: bounded(m.delayMs, LIMITS.sceneMsMax) };
}

/**
 * Sets (or with null, removes) the animation of top-level layer `id`. Keeps the layer's clip settings.
 * Returns one "timeline" command, or null when the document is not a video or nothing would change.
 */
export function setAnimation(doc: Doc, id: NodeId, animation: LayerAnimation | null): Command | null {
  const video = doc.video;
  if (!video) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const next: LayerSettings = {
    ...video.layers[id],
    animation: animation
      ? {
          in: clampMotion(animation.in),
          out: clampMotion(animation.out),
          ...(animation.loop && LOOP_KINDS.includes(animation.loop) ? { loop: animation.loop } : {}),
          ...(animation.ease ? { ease: animation.ease } : {}),
        }
      : null,
    clip: video.layers[id]?.clip ?? null,
  };
  if (isEmpty(next)) delete layers[id];
  else layers[id] = next;
  if (JSON.stringify(layers) === JSON.stringify(video.layers)) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** True when a layer has no video settings left, so its entry can go. */
export const isEmpty = (s: LayerSettings): boolean =>
  s.animation === null && s.clip === null && !s.camera && !(s.keyframes && s.keyframes.length > 0) && !s.motionPath && s.startMs === undefined && s.endMs === undefined;

/** Sets or clears a layer's visibility window (`startMs` / `endMs`) inside its scene. */
export function setLayerTiming(doc: Doc, id: NodeId, startMs?: number, endMs?: number | null): Command | null {
  const video = doc.video;
  if (!video || !doc.nodes[id]) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const prev: LayerSettings = { animation: null, clip: null, ...video.layers[id] };
  const next: LayerSettings = { ...prev };
  if (startMs !== undefined && startMs > 0) next.startMs = bounded(startMs, LIMITS.sceneMsMax);
  else delete next.startMs;
  if (endMs !== undefined && endMs !== null) next.endMs = bounded(endMs, LIMITS.sceneMsMax);
  else delete next.endMs;
  if (isEmpty(next)) delete layers[id];
  else layers[id] = next;
  if (JSON.stringify(layers) === JSON.stringify(video.layers)) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** Staggers entrance delays across `ids` by `stepMs` per layer (gives sequential cascades). */
export function planStaggerAnimation(doc: Doc, ids: readonly NodeId[], stepMs = 150, fallbackIn: MotionKind = "fade"): Command | null {
  const video = doc.video;
  const ordered = doc.root.filter((id) => ids.includes(id));
  if (!video || ordered.length < 2) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const step = Math.max(0, Math.round(stepMs));
  ordered.forEach((id, idx) => {
    const prev = layers[id] ?? { animation: null, clip: null };
    const anim = prev.animation ?? { in: { kind: fallbackIn, durationMs: 500, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } };
    layers[id] = {
      ...prev,
      animation: {
        ...anim,
        in: { ...anim.in, kind: anim.in.kind === "none" ? fallbackIn : anim.in.kind, durationMs: anim.in.durationMs || 500, delayMs: bounded(idx * step, LIMITS.sceneMsMax) },
      },
    };
  });
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** Sets or clears timed property keyframes for top-level layer `id`. */
export function setKeyframes(doc: Doc, id: NodeId, keyframes: Keyframe[] | null): Command | null {
  const video = doc.video;
  if (!video) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const cleaned = (keyframes ?? [])
    .slice(0, LIMITS.keyframesMax)
    .map((k) => ({ ...k, timeMs: bounded(k.timeMs, LIMITS.sceneMsMax) }))
    .sort((a, b) => a.timeMs - b.timeMs);
  const prev = video.layers[id] ?? { animation: null, clip: null };
  const next: LayerSettings = { ...prev };
  if (cleaned.length > 0) next.keyframes = cleaned;
  else delete next.keyframes;
  if (isEmpty(next)) delete layers[id];
  else layers[id] = next;
  if (JSON.stringify(layers) === JSON.stringify(video.layers)) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** Sets or clears a smooth motion path for top-level layer `id`. */
export function setMotionPath(doc: Doc, id: NodeId, motionPath: MotionPath | null): Command | null {
  const video = doc.video;
  if (!video) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const prev = video.layers[id] ?? { animation: null, clip: null };
  const next: LayerSettings = { ...prev };
  if (motionPath && motionPath.points.length >= 2) {
    next.motionPath = {
      ...motionPath,
      points: motionPath.points.slice(0, LIMITS.motionPathPointsMax),
      durationMs: Math.max(LIMITS.transitionMsMin, bounded(motionPath.durationMs, LIMITS.sceneMsMax)),
      delayMs: bounded(motionPath.delayMs, LIMITS.sceneMsMax),
    };
  } else {
    delete next.motionPath;
  }
  if (isEmpty(next)) delete layers[id];
  else layers[id] = next;
  if (JSON.stringify(layers) === JSON.stringify(video.layers)) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

export const MOTION_PATH_PRESETS: Array<{ name: string; points: Array<{ x: number; y: number }> }> = [
  { name: "Arc up", points: [{ x: 0, y: 0 }, { x: 140, y: -120 }, { x: 280, y: 0 }] },
  { name: "Arc down", points: [{ x: 0, y: 0 }, { x: 140, y: 120 }, { x: 280, y: 0 }] },
  { name: "Wave", points: [{ x: 0, y: 0 }, { x: 100, y: -70 }, { x: 200, y: 70 }, { x: 300, y: 0 }] },
  { name: "Loop", points: [{ x: 0, y: 0 }, { x: 90, y: -90 }, { x: 0, y: -180 }, { x: -90, y: -90 }, { x: 0, y: 0 }] },
];

/**
 * Sets (or with null, removes) the camera move of frame `id`, which must hold a photo or clip.
 * Keeps the frame's animation and clip settings. Null when there's nothing to do.
 */
export function setCamera(doc: Doc, id: NodeId, camera: CameraMove | null): Command | null {
  const video = doc.video;
  const node = doc.nodes[id];
  if (!video || node?.type !== "frame" || !node.content) return null;
  const layers: Record<NodeId, LayerSettings> = { ...video.layers };
  const amount = camera ? Math.round(Math.max(LIMITS.cameraAmountMin, Math.min(LIMITS.cameraAmountMax, finite(camera.amount, 0.15))) * 100) / 100 : 0;
  const next: LayerSettings = { animation: null, clip: null, ...video.layers[id], camera: camera ? { kind: camera.kind, amount } : null };
  if (!next.camera) delete next.camera;
  if (isEmpty(next)) delete layers[id];
  else layers[id] = next;
  if (JSON.stringify(layers) === JSON.stringify(video.layers)) return null;
  return { type: "timeline", video: { ...video, layers }, root: doc.root, background: doc.artboard.background };
}

/** Ready-made camera moves for the Camera section, and the order photos-to-video cycles through them. */
export const CAMERA_PRESETS: { name: string; camera: CameraMove }[] = [
  { name: "Zoom in", camera: { kind: "zoom-in", amount: 0.15 } },
  { name: "Pan left", camera: { kind: "pan-left", amount: 0.15 } },
  { name: "Zoom out", camera: { kind: "zoom-out", amount: 0.15 } },
  { name: "Pan right", camera: { kind: "pan-right", amount: 0.15 } },
  { name: "Pan up", camera: { kind: "pan-up", amount: 0.15 } },
  { name: "Pan down", camera: { kind: "pan-down", amount: 0.15 } },
];

/** Ready-made animations for the Animation section. */
export const ANIMATION_PRESETS: { name: string; animation: LayerAnimation }[] = [
  { name: "Fade", animation: { in: { kind: "fade", durationMs: 500, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Rise", animation: { in: { kind: "slide-up", durationMs: 600, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Pop", animation: { in: { kind: "pop", durationMs: 500, delayMs: 0 }, out: { kind: "pop", durationMs: 400, delayMs: 0 } } },
  { name: "Zoom", animation: { in: { kind: "zoom-out", durationMs: 700, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Type", animation: { in: { kind: "typewriter", durationMs: 1500, delayMs: 200 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Focus", animation: { in: { kind: "blur", durationMs: 700, delayMs: 0 }, out: { kind: "blur", durationMs: 500, delayMs: 0 } } },
  { name: "Bounce", animation: { in: { kind: "bounce", durationMs: 900, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Flip", animation: { in: { kind: "flip", durationMs: 600, delayMs: 0 }, out: { kind: "flip", durationMs: 500, delayMs: 0 } } },
  { name: "Wipe", animation: { in: { kind: "wipe", durationMs: 700, delayMs: 0 }, out: { kind: "fade", durationMs: 400, delayMs: 0 } } },
  { name: "Punch", animation: { in: { kind: "pop", durationMs: 420, delayMs: 0 }, out: { kind: "zoom-out", durationMs: 320, delayMs: 0 }, ease: "ease-out" } },
  { name: "Drift", animation: { in: { kind: "slide-left", durationMs: 850, delayMs: 0 }, out: { kind: "fade", durationMs: 500, delayMs: 0 }, loop: "float", ease: "ease-in-out" } },
  { name: "Snap", animation: { in: { kind: "slide-up", durationMs: 360, delayMs: 0 }, out: { kind: "slide-down", durationMs: 300, delayMs: 0 }, ease: "ease-out" } },
];
