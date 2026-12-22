import {
  LIMITS,
  defaultLayerFx,
  emptyScene,
  type ClipSettings,
  type Doc,
  type FrameNode,
  type AssetRef,
  type ImageAssetRef,
  type LayerFx,
  type LayerSettings,
  type Node,
  type NodeId,
  type Scene,
  type SfxCue,
  type StickerNode,
  type TimelineMarker,
  type Transition,
  type VideoTimeline,
  type VisualAssetRef,
} from "@vash/schema";
import { drawCaptions } from "./captions";
import { animateView, BLUR_MAX, CAMERA_PRESETS, isEmpty, layerLooks, setCamera, textReveal } from "./animation";
import { cloneSubtree } from "./clipboard";
import type { EditorCore } from "./editor-core";
import { applyCanvasFx, fxShakeOffset } from "./fx";
import { createNode, newNodeId } from "./insert";
import { subtreeOf } from "./selection-utils";
import type { Command } from "./commands";
import { applyCommand } from "./commands";
import { multiply, type Mat } from "./math";
import { renderDoc, type Ctx, type RenderOptions } from "./render";
import { fontAssetIds } from "./font-assets";
import { drawOrder } from "./scene";

/**
 * Video designs: a list of scenes played one after another. The scene being edited keeps its layers
 * in `doc.root` (see `Scene` in the schema), so every editing tool works on it unchanged; the helpers
 * here read the other scenes and build the commands that add, remove, reorder and switch scenes.
 * Times are in milliseconds.
 */

export const timelineDuration = (video: VideoTimeline): number => video.scenes.reduce((sum, s) => sum + s.durationMs, 0);

/** Start time of each scene. */
export function sceneStarts(video: VideoTimeline): number[] {
  let at = 0;
  return video.scenes.map((s) => {
    const start = at;
    at += s.durationMs;
    return start;
  });
}

/** The scene playing at time `t` and how far into it. Times past the end land on the last moment. */
export function locate(video: VideoTimeline, t: number): { index: number; local: number } {
  const starts = sceneStarts(video);
  const clamped = Math.max(0, Math.min(t, timelineDuration(video)));
  for (let i = video.scenes.length - 1; i >= 0; i--) {
    if (clamped >= starts[i]!) return { index: i, local: Math.min(clamped - starts[i]!, video.scenes[i]!.durationMs) };
  }
  return { index: 0, local: 0 };
}

/** How a scene is drawn at a moment: its opacity, offset as a fraction of the artboard, and optional scale/flip/blur/wipe/iris. */
export interface TransitionState {
  alpha: number;
  dx: number;
  dy: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  blur?: number;
  wipe?: { direction: "left" | "right" | "up" | "down"; progress: number };
  iris?: number;
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const SLIDE: Record<"left" | "right" | "up" | "down", { x: number; y: number }> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};

/**
 * `progress` runs 0 → 1 over the transition. An enter slide "left" comes in moving left (from the
 * right edge); an exit slide "left" leaves towards the left edge.
 */
function apply(t: Transition, progress: number, entering: boolean): TransitionState {
  const p = Math.max(0, Math.min(1, progress));
  if (t.kind === "fade") return { alpha: entering ? p : 1 - p, dx: 0, dy: 0 };
  if (t.kind === "dissolve") {
    const e = ease(p);
    return { alpha: entering ? e : 1 - e, dx: 0, dy: 0 };
  }
  if (t.kind === "blur") {
    const e = ease(p);
    const alpha = entering ? e : 1 - e;
    const blur = entering ? 1 - e : e;
    return blur > 0 ? { alpha, dx: 0, dy: 0, blur } : { alpha, dx: 0, dy: 0 };
  }
  if (t.kind === "zoom") {
    const e = ease(p);
    const alpha = entering ? e : 1 - e;
    const from = t.direction === "in" ? 0.78 : 1.24;
    const scale = entering ? from + (1 - from) * e : 1 + (from - 1) * e;
    return { alpha, dx: 0, dy: 0, scale };
  }
  if (t.kind === "wipe") {
    const e = ease(p);
    const vis = entering ? e : 1 - e;
    return { alpha: 1, dx: 0, dy: 0, wipe: { direction: t.direction, progress: vis } };
  }
  if (t.kind === "slide") {
    const d = SLIDE[t.direction];
    const away = entering ? 1 - ease(p) : ease(p);
    const sign = entering ? -1 : 1;
    // `|| 0` keeps -0 out of the result.
    return { alpha: 1, dx: sign * d.x * away || 0, dy: sign * d.y * away || 0 };
  }
  const vis = entering ? ease(p) : 1 - ease(p);
  if (t.kind === "iris") return { alpha: 1, dx: 0, dy: 0, iris: vis };
  if (t.kind === "flip") {
    const s = Math.max(0.02, vis);
    return {
      alpha: Math.min(1, vis * 3),
      dx: 0,
      dy: 0,
      scaleX: t.direction === "horizontal" ? s : 1,
      scaleY: t.direction === "vertical" ? s : 1,
    };
  }
  return { alpha: 1, dx: 0, dy: 0 };
}

const transitionMs = (t: Transition) => (t.kind === "none" ? 0 : t.durationMs);

export function transitionAt(scene: Scene, local: number): TransitionState {
  const enter = transitionMs(scene.enter);
  const exit = transitionMs(scene.exit);
  if (enter > 0 && local < enter) return apply(scene.enter, local / enter, true);
  if (exit > 0 && local > scene.durationMs - exit) return apply(scene.exit, (local - (scene.durationMs - exit)) / exit, false);
  return { alpha: 1, dx: 0, dy: 0 };
}

const views = new WeakMap<Doc, Map<number, Doc>>();

/** Scene `index` as a still document (the document itself for the scene being edited). Cached. */
/** The scene a dissolve at `local` ms into scene `index` blends with, and the moment of it that shows. */
function dissolveNeighbour(video: VideoTimeline, index: number, local: number): { index: number; local: number } | null {
  const scene = video.scenes[index]!;
  if (scene.enter.kind === "dissolve" && local < scene.enter.durationMs && index > 0) {
    return { index: index - 1, local: video.scenes[index - 1]!.durationMs };
  }
  if (scene.exit.kind === "dissolve" && local > scene.durationMs - scene.exit.durationMs && index < video.scenes.length - 1) {
    return { index: index + 1, local: 0 };
  }
  return null;
}

export function sceneView(doc: Doc, index: number): Doc {
  const video = doc.video;
  if (!video || index === video.current) return doc;
  const scene = video.scenes[index];
  if (!scene) return doc;
  let byIndex = views.get(doc);
  if (!byIndex) views.set(doc, (byIndex = new Map()));
  let view = byIndex.get(index);
  if (!view) {
    view = { ...doc, root: scene.root, artboard: { ...doc.artboard, background: scene.background ?? doc.artboard.background } };
    byIndex.set(index, view);
  }
  return view;
}

/** The frames of scene `index` that hold a video clip, in drawing order. */
export function sceneClipFrames(doc: Doc, index: number): { frameId: NodeId; assetId: string }[] {
  const view = sceneView(doc, index);
  const found: { frameId: NodeId; assetId: string }[] = [];
  for (const id of drawOrder(view)) {
    const n = view.nodes[id];
    if (n?.type === "frame" && n.content && view.assets[n.content.assetId]?.kind === "video") found.push({ frameId: n.id, assetId: n.content.assetId });
  }
  return found;
}

/** The clips drawn in scene `index` (frames holding a video asset), each once. */
export function sceneClips(doc: Doc, index: number): string[] {
  return [...new Set(sceneClipFrames(doc, index).map((f) => f.assetId))];
}

/* ----- Clip settings: trim, speed and loop of a video clip in a frame. ----- */

/** What a clip does when nothing is set: the whole clip at normal speed, looping. */
export const DEFAULT_CLIP: ClipSettings = { trimStartMs: 0, trimEndMs: null, speed: 1, loop: true };

/** The shortest trimmed window a clip can have. */
const MIN_CLIP_WINDOW_MS = 100;

/** The settings of a frame's clip, or the defaults when it has none. */
export function clipSettings(doc: Doc, frameId: NodeId): ClipSettings {
  const clip = doc.video?.layers[frameId]?.clip;
  return clip ? { ...clip } : { ...DEFAULT_CLIP };
}

/** The playable part of a clip of `clipMs` length, in media milliseconds. */
function clipWindow(s: ClipSettings, clipMs: number): { start: number; end: number; length: number } {
  const start = Math.min(Math.max(0, s.trimStartMs), Math.max(0, clipMs));
  const end = Math.min(s.trimEndMs ?? clipMs, Math.max(0, clipMs));
  return { start, end, length: Math.max(0, end - start) };
}

/**
 * Where a clip should be, in seconds into the media, `local` ms into its scene. Playback starts at
 * the trim start and runs at `speed`. When the window runs out it loops back to the trim start, or,
 * without loop, holds the last frame.
 */
export function clipTimeFor(settings: ClipSettings, local: number, clipMs: number): number {
  const { start, end, length } = clipWindow(settings, clipMs);
  if (settings.freezeAtMs !== undefined && settings.freezeAtMs !== null) {
    return Math.max(start, Math.min(end, settings.freezeAtMs)) / 1000;
  }
  if (length <= 0) return start / 1000;
  const played = Math.max(0, local) * settings.speed;
  if (settings.reversed) {
    if (played < length) return (end - played) / 1000;
    return (settings.loop ? end - (played % length) : start) / 1000;
  }
  if (played < length) return (start + played) / 1000;
  return (settings.loop ? start + (played % length) : end) / 1000;
}

/** True once a clip without loop has run out (or is frozen), so it holds its frame and stops. */
export function clipHeld(settings: ClipSettings, local: number, clipMs: number): boolean {
  if (settings.freezeAtMs !== undefined && settings.freezeAtMs !== null) return true;
  return !settings.loop && Math.max(0, local) * settings.speed >= clipWindow(settings, clipMs).length;
}

/** Where a clip should be with the default settings: from its start, looping when shorter than the scene. */
export const clipTime = (local: number, clipMs: number): number => clipTimeFor(DEFAULT_CLIP, local, clipMs);

/** Every photo, sticker and clip any scene draws, for loading before playback or export. */
export function timelineMedia(doc: Doc): string[] {
  const ids = new Set<string>();
  const count = doc.video?.scenes.length ?? 1;
  for (let i = 0; i < count; i++) {
    const view = sceneView(doc, i);
    for (const id of drawOrder(view)) {
      const n = view.nodes[id];
      if (n?.type === "frame" && n.content) ids.add(n.content.assetId);
      if (n?.type === "sticker") ids.add(n.assetId);
    }
  }
  for (const id of fontAssetIds(doc)) ids.add(id);
  return [...ids];
}

function makeTimelineScratch(width: number, height: number): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Ctx } | null {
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

/**
 * Paints the video at time `t`: black, then the scene playing, faded or slid by its transition and
 * clipped to the artboard. `base` maps artboard units to device pixels, as in `renderDoc`.
 */
export function renderFrame(ctx: Ctx, doc: Doc, t: number, base: Mat, o: RenderOptions): void {
  const { width, height } = doc.artboard;
  ctx.save();
  ctx.setTransform(...base);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  if (doc.video) {
    const { index, local } = locate(doc.video, t);
    const scene = doc.video.scenes[index]!;
    const state = transitionAt(scene, local);
    // A dissolve blends with the neighbouring scene instead of black: the scene before it as it ends,
    // or the scene after it as it starts, is drawn underneath while this one fades.
    const neighbour = dissolveNeighbour(doc.video, index, local);
    if (neighbour && state.alpha < 1) {
      const still = sceneView(doc, neighbour.index);
      const ms = doc.video.scenes[neighbour.index]!.durationMs;
      const fxMap = doc.video.fx;
      renderDoc(ctx, animateView(still, doc.video.layers, neighbour.local, ms), base, {
        ...o,
        reveal: textReveal(still, doc.video.layers, neighbour.local, ms),
        looks: layerLooks(still, doc.video.layers, neighbour.local, ms),
        blurMax: BLUR_MAX,
        layerFx: fxMap && Object.keys(fxMap).length > 0 ? (nodeId: string) => fxMap[nodeId] ?? null : undefined,
        fxTimeMs: neighbour.local,
      });
    }
    if (state.alpha > 0) {
      const fxMap = doc.video.fx;
      const sceneFx = fxMap?.[scene.id];
      const shake = sceneFx ? fxShakeOffset(sceneFx, local, width) : null;
      const shakeMat: Mat =
        shake && (shake.dx !== 0 || shake.dy !== 0 || shake.scale !== 1 || shake.rotationDeg !== 0)
          ? (() => {
              const r = (shake.rotationDeg * Math.PI) / 180;
              const cos = Math.cos(r) * shake.scale;
              const sin = Math.sin(r) * shake.scale;
              return multiply(multiply([1, 0, 0, 1, width / 2 + shake.dx, height / 2 + shake.dy], [cos, sin, -sin, cos, 0, 0]), [
                1,
                0,
                0,
                1,
                -width / 2,
                -height / 2,
              ]);
            })()
          : [1, 0, 0, 1, 0, 0];
      const zoom = state.scale ?? 1;
      const sceneX = zoom * (state.scaleX ?? 1);
      const sceneY = zoom * (state.scaleY ?? 1);
      const scaleMat: Mat =
        sceneX !== 1 || sceneY !== 1
          ? multiply(multiply([1, 0, 0, 1, width / 2, height / 2], [sceneX, 0, 0, sceneY, 0, 0]), [1, 0, 0, 1, -width / 2, -height / 2])
          : [1, 0, 0, 1, 0, 0];
      const shifted = multiply(multiply(multiply(base, [1, 0, 0, 1, state.dx * width, state.dy * height]), scaleMat), shakeMat);
      // The wipe's clip and the blur filter apply to this scene only: restored before the captions.
      ctx.save();
      if (state.wipe) {
        const p = Math.max(0, Math.min(1, state.wipe.progress));
        ctx.beginPath();
        switch (state.wipe.direction) {
          case "left":
            ctx.rect(0, 0, width * p, height);
            break;
          case "right":
            ctx.rect(width * (1 - p), 0, width * p, height);
            break;
          case "up":
            ctx.rect(0, 0, width, height * p);
            break;
          case "down":
            ctx.rect(0, height * (1 - p), width, height * p);
            break;
        }
        ctx.clip();
      }
      if (state.iris !== undefined) {
        const r = Math.hypot(width / 2, height / 2) * Math.max(0, Math.min(1, state.iris));
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, r, 0, Math.PI * 2);
        ctx.clip();
      }
      // Browsers without canvas filters (Safari) get the softer scaled-down blur below instead.
      const softBlur = (state.blur ?? 0) > 0 && !("filter" in ctx);
      const transBlur = state.blur && state.blur > 0 ? Math.round(state.blur * 24 * o.dpr) : 0;
      if (transBlur > 0 && "filter" in ctx) (ctx as CanvasRenderingContext2D).filter = `blur(${transBlur}px)`;
      const sceneMs = scene.durationMs;
      const still = sceneView(doc, index);
      const view = animateView(still, doc.video.layers, local, sceneMs);
      const reveal = textReveal(still, doc.video.layers, local, sceneMs);
      const looks = layerLooks(still, doc.video.layers, local, sceneMs);
      const layerFx = fxMap && Object.keys(fxMap).length > 0 ? (nodeId: string) => fxMap[nodeId] ?? null : undefined;
      const renderOpts: RenderOptions = { ...o, alpha: state.alpha, reveal, looks, blurMax: BLUR_MAX, layerFx, fxTimeMs: local };

      if ((sceneFx && sceneFx.kind !== "none" && sceneFx.kind !== "shake" && sceneFx.intensity > 0) || softBlur) {
        const sx = Math.max(0.1, Math.hypot(base[0], base[1]));
        const sy = Math.max(0.1, Math.hypot(base[2], base[3]));
        const pw = Math.max(1, Math.round(width * sx));
        const ph = Math.max(1, Math.round(height * sy));
        const scratch = makeTimelineScratch(pw, ph);
        if (scratch) {
          const localBase = multiply(multiply([sx, 0, 0, sy, 0, 0], scaleMat), shakeMat);
          renderDoc(scratch.ctx, view, localBase, { ...renderOpts, alpha: 1 });
          if (softBlur) {
            const down = Math.max(2, Math.round(1 + state.blur! * 18));
            const tiny = makeTimelineScratch(Math.max(2, pw / down), Math.max(2, ph / down));
            if (tiny) {
              tiny.ctx.imageSmoothingEnabled = true;
              tiny.ctx.drawImage(scratch.canvas, 0, 0, tiny.canvas.width, tiny.canvas.height);
              scratch.ctx.clearRect(0, 0, pw, ph);
              scratch.ctx.imageSmoothingEnabled = true;
              scratch.ctx.drawImage(tiny.canvas, 0, 0, pw, ph);
            }
          }
          ctx.save();
          ctx.setTransform(base[0] / sx, base[1] / sx, base[2] / sy, base[3] / sy, base[4] + state.dx * width * base[0], base[5] + state.dy * height * base[3]);
          ctx.globalAlpha = state.alpha;
          if (sceneFx && sceneFx.kind !== "none" && sceneFx.kind !== "shake" && sceneFx.intensity > 0) {
            applyCanvasFx(ctx, scratch.canvas, pw, ph, sceneFx, local);
          } else {
            ctx.drawImage(scratch.canvas, 0, 0);
          }
          ctx.restore();
        } else {
          renderDoc(ctx, view, shifted, renderOpts);
        }
      } else {
        renderDoc(ctx, view, shifted, renderOpts);
      }
      ctx.restore();
    }
    // Captions sit above every scene and its transition, so they read the same all the way through.
    if (doc.video.captions) {
      ctx.save();
      ctx.setTransform(...base);
      ctx.globalAlpha = 1;
      drawCaptions(ctx, doc.video.captions, t, width, height);
      ctx.restore();
    }
  } else {
    renderDoc(ctx, doc, base, o);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/* ----- Editing the timeline. Each helper returns one command (one undo step), or null if there's nothing to do. ----- */

const timeline = (video: VideoTimeline, root: NodeId[], background: Doc["artboard"]["background"]): Command => ({ type: "timeline", video, root, background });

/** Makes scene `index` the one being edited: its layers move into `root`, the current scene's move out. */
export function goToScene(doc: Doc, index: number): Command | null {
  const video = doc.video;
  if (!video || index === video.current || !video.scenes[index]) return null;
  const target = video.scenes[index]!;
  const scenes = video.scenes.map((s, i) => {
    if (i === video.current) return { ...s, root: doc.root, background: doc.artboard.background };
    if (i === index) return { ...s, root: [], background: null };
    return s;
  });
  return timeline({ ...video, scenes, current: index }, target.root, target.background ?? doc.artboard.background);
}

/** Runs commands in order, each built against the document the previous ones left. */
function chain(doc: Doc, steps: ((d: Doc) => Command | null)[]): Command | null {
  const commands: Command[] = [];
  let current = doc;
  for (const step of steps) {
    const cmd = step(current);
    if (!cmd) continue;
    commands.push(cmd);
    current = applyCommand(current, cmd).doc;
  }
  return commands.length > 0 ? { type: "batch", commands } : null;
}

const sceneName = (video: VideoTimeline) => `Scene ${video.scenes.length + 1}`;

/** Adds an empty scene after the current one and switches to it. */
export function addScene(doc: Doc, id: string): Command | null {
  const video = doc.video;
  if (!video || video.scenes.length >= LIMITS.scenes) return null;
  const at = video.current + 1;
  const fresh: Scene = { ...emptyScene(id, sceneName(video)), background: doc.artboard.background };
  return chain(doc, [() => timeline({ ...video, scenes: [...video.scenes.slice(0, at), fresh, ...video.scenes.slice(at)] }, doc.root, doc.artboard.background), (d) => goToScene(d, at)]);
}

/**
 * Copies the current scene's layers under new ids, with each copied layer's video settings (nested
 * layers included). `idMap` maps each original id to its copy's. Null when the copies wouldn't fit.
 */
function copySceneLayers(doc: Doc): { copies: Node[][]; layers: VideoTimeline["layers"]; fx: VideoTimeline["fx"]; idMap: Map<NodeId, NodeId> } | null {
  const video = doc.video!;
  const get = (n: NodeId) => doc.nodes[n];
  const copies: Node[][] = doc.root.map((root) => cloneSubtree(get, root, { dx: 0, dy: 0, freeLocks: false }));
  const max = doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
  if (Object.keys(doc.nodes).length + copies.reduce((sum, c) => sum + c.length, 0) > max) return null;
  // cloneSubtree keeps subtreeOf's order, so the nth copy is the copy of the nth original.
  const idMap = new Map<NodeId, NodeId>();
  doc.root.forEach((root, i) => subtreeOf(get, root).forEach((n, j) => idMap.set(n.id, copies[i]![j]!.id)));
  const layers = { ...video.layers };
  const fx = video.fx ? { ...video.fx } : undefined;
  for (const [from, to] of idMap) {
    if (video.layers[from]) layers[to] = video.layers[from]!;
    if (fx && video.fx?.[from]) fx[to] = video.fx[from]!;
  }
  return { copies, layers, fx, idMap };
}

/** Copies the current scene (layers under new ids) after itself and switches to the copy. */
export function duplicateScene(doc: Doc, id: string): Command | null {
  return duplicateWithMap(doc, id)?.command ?? null;
}

function duplicateWithMap(doc: Doc, id: string): { command: Command; idMap: Map<NodeId, NodeId> } | null {
  const video = doc.video;
  if (!video || video.scenes.length >= LIMITS.scenes) return null;
  const copied = copySceneLayers(doc);
  if (!copied) return null;
  const source = video.scenes[video.current]!;
  const at = video.current + 1;
  const nextFx = copied.fx && video.fx?.[source.id] ? { ...copied.fx, [id]: video.fx[source.id]! } : copied.fx;
  const copy: Scene = { ...source, id, name: `${source.name || "Scene"} copy`.slice(0, LIMITS.nameChars), root: [], background: doc.artboard.background };
  const command = chain(doc, [
    () =>
      timeline(
        { ...video, layers: copied.layers, ...(nextFx ? { fx: nextFx } : {}), scenes: [...video.scenes.slice(0, at), copy, ...video.scenes.slice(at)] },
        doc.root,
        doc.artboard.background,
      ),
    (d) => goToScene(d, at),
    ...copied.copies.map((nodes, i): ((d: Doc) => Command) => () => ({ type: "insert", nodes, parent: null, index: i })),
  ]);
  return command ? { command, idMap: copied.idMap } : null;
}

/**
 * Cuts the scene playing at `t` (timeline ms) in two, like a razor: the first part ends at `t` and
 * the second, a copy, starts there. Clips in the second part carry on from where they were cut;
 * layers keep their in motion in the first part and their out motion in the second. The edited
 * scene becomes the second part. Null when either part would be shorter than a scene can be.
 */
export function splitScene(doc: Doc, t: number, id: string): Command | null {
  const video = doc.video;
  if (!video || video.scenes.length >= LIMITS.scenes) return null;
  const { index, local } = locate(video, t);
  const scene = video.scenes[index]!;
  const cut = Math.round(local);
  if (cut < LIMITS.sceneMsMin || scene.durationMs - cut < LIMITS.sceneMsMin) return null;
  let idMap: Map<NodeId, NodeId> | null = null;
  const none = { kind: "none", durationMs: 0, delayMs: 0 } as const;
  return chain(doc, [
    (d) => goToScene(d, index),
    (d) => {
      const dup = duplicateWithMap(d, id);
      idMap = dup?.idMap ?? null;
      return dup?.command ?? null;
    },
    (d) => updateScene(d, index, { durationMs: cut, exit: { kind: "none" } }),
    (d) => updateScene(d, index + 1, { name: scene.name, durationMs: scene.durationMs - cut, enter: { kind: "none" }, exit: scene.exit }),
    (d) => {
      if (!idMap) return null;
      const v = d.video!;
      const layers = { ...v.layers };
      for (const [from, to] of idMap) {
        const settings = v.layers[from];
        if (!settings) continue;
        // The first part keeps the in motion, the second the out motion.
        if (settings.animation) {
          layers[from] = { ...settings, animation: { ...settings.animation, out: none } };
          layers[to] = { ...layers[to]!, animation: { ...settings.animation, in: none } };
        }
        const node = d.nodes[to];
        const asset = node?.type === "frame" && node.content ? d.assets[node.content.assetId] : undefined;
        if (asset?.kind === "video") {
          const clip = clipSettings(d, from);
          const at = Math.round(clipTimeFor(clip, cut, asset.durationMs) * 1000);
          layers[to] = { ...layers[to]!, clip: normalizeClip({ ...clip, trimStartMs: at }, asset.durationMs) };
        }
      }
      for (const [key, value] of Object.entries(layers)) if (isEmpty(value)) delete layers[key];
      return timeline({ ...v, layers }, d.root, d.artboard.background);
    },
  ]);
}

/**
 * Cuts the scene under time `t` (ms into the video) at that moment, dropping the part before it
 * ("start") or after it ("end"). Trimming the start moves each clip on, so the scene still begins on
 * the frame shown at `t`. Null when either part would be shorter than a scene can be.
 */
export function trimSceneAt(doc: Doc, t: number, side: "start" | "end"): Command | null {
  const video = doc.video;
  if (!video) return null;
  const { index, local } = locate(video, t);
  const scene = video.scenes[index]!;
  const cut = Math.round(local);
  const kept = side === "end" ? cut : scene.durationMs - cut;
  if (cut < LIMITS.sceneMsMin || scene.durationMs - cut < LIMITS.sceneMsMin || kept < LIMITS.sceneMsMin) return null;
  if (side === "end") return updateScene(doc, index, { durationMs: cut });
  return chain(doc, [
    (d) => updateScene(d, index, { durationMs: kept }),
    (d) => {
      const v = d.video!;
      const layers = { ...v.layers };
      let changed = false;
      for (const { frameId, assetId } of sceneClipFrames(d, index)) {
        const asset = d.assets[assetId];
        if (asset?.kind !== "video") continue;
        const clip = clipSettings(d, frameId);
        const at = Math.round(clipTimeFor(clip, cut, asset.durationMs) * 1000);
        layers[frameId] = { animation: null, ...layers[frameId], clip: normalizeClip({ ...clip, trimStartMs: at }, asset.durationMs) };
        changed = true;
      }
      return changed ? timeline({ ...v, layers }, d.root, d.artboard.background) : null;
    },
  ]);
}

/** How a photos-to-video scene plays: its length, and the fade in and out. */
export interface SlideshowOptions {
  sceneMs: number;
  fadeMs: number;
}

/**
 * One scene per photo, in order, after the current scene: each photo fills the artboard, moves
 * slowly (zooms and pans in turn) and fades in and out. An empty current scene takes the first
 * photo. Stops at the scene, length and layer limits. `count` is how many photos made it in.
 */
export function photosToScenes(doc: Doc, photos: readonly VisualAssetRef[], o: SlideshowOptions = { sceneMs: 3000, fadeMs: 400 }): { command: Command | null; count: number } {
  const video = doc.video;
  if (!video || photos.length === 0) return { command: null, count: 0 };
  const sceneMs = clampMs(o.sceneMs, LIMITS.sceneMsMin, LIMITS.sceneMsMax);
  const reuse = doc.root.length === 0;
  const current = video.scenes[video.current]!;
  const time = LIMITS.videoMsMax - (timelineDuration(video) - (reuse ? current.durationMs : 0));
  const slots = LIMITS.scenes - video.scenes.length + (reuse ? 1 : 0);
  const max = doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
  const count = Math.max(0, Math.min(photos.length, slots, Math.floor(time / sceneMs), max - Object.keys(doc.nodes).length));
  if (count === 0) return { command: null, count: 0 };
  const fade = clampMs(o.fadeMs, LIMITS.transitionMsMin, Math.min(LIMITS.transitionMsMax, Math.floor(sceneMs / 2)));
  const steps: ((d: Doc) => Command | null)[] = [];
  photos.slice(0, count).forEach((photo, i) => {
    if (i > 0 || !reuse) steps.push((d) => addScene(d, newNodeId()));
    steps.push((d) => updateScene(d, d.video!.current, { durationMs: sceneMs, enter: { kind: "fade", durationMs: fade }, exit: { kind: "fade", durationMs: fade } }));
    const frameId = newNodeId();
    steps.push((d) => {
      const base = createNode("frame", d, frameId) as FrameNode;
      const { width, height } = d.artboard;
      const frame: FrameNode = {
        ...base,
        name: "Photo",
        transform: { ...base.transform, x: width / 2, y: height / 2, rotation: 0, scaleX: 1, scaleY: 1 },
        width,
        height,
        placeholder: false,
        content: { assetId: photo.id, offsetX: 0, offsetY: 0, scale: 1 },
      };
      return { type: "batch", commands: [{ type: "asset", id: photo.id, ref: photo }, { type: "insert", nodes: [frame], parent: null, index: d.root.length }] };
    });
    steps.push((d) => setCamera(d, frameId, CAMERA_PRESETS[i % CAMERA_PRESETS.length]!.camera));
  });
  return { command: chain(doc, steps), count };
}

/** Removes scene `index` and its layers. A video keeps at least one scene. */
export function removeScene(doc: Doc, index: number): Command | null {
  const video = doc.video;
  if (!video || video.scenes.length <= 1 || !video.scenes[index]) return null;
  return chain(doc, [
    (d) => goToScene(d, index),
    // Delete the scene's layers while they're the edited ones, so undo puts them back exactly.
    (d) => (d.root.length > 0 ? { type: "batch", commands: [...d.root].reverse().map((id): Command => ({ type: "delete", id })) } : null),
    (d) => {
      const v = d.video!;
      const removedSceneId = v.scenes[index]!.id;
      const neighbour = index > 0 ? index - 1 : 1;
      const target = v.scenes[neighbour]!;
      const scenes = v.scenes.map((s, i) => (i === neighbour ? { ...s, root: [], background: null } : s)).filter((_, i) => i !== index);
      let nextVideo: VideoTimeline = { ...v, scenes, current: neighbour > index ? neighbour - 1 : neighbour };
      if (v.fx && Object.hasOwn(v.fx, removedSceneId)) {
        const fx = { ...v.fx };
        delete fx[removedSceneId];
        nextVideo = { ...nextVideo, fx };
      }
      return timeline(nextVideo, target.root, target.background ?? d.artboard.background);
    },
  ]);
}

/** Moves scene `from` to position `to`; the edited scene stays the edited one. */
export function moveScene(doc: Doc, from: number, to: number): Command | null {
  const video = doc.video;
  if (!video || from === to || !video.scenes[from] || to < 0 || to >= video.scenes.length) return null;
  const scenes = [...video.scenes];
  const [moved] = scenes.splice(from, 1);
  scenes.splice(to, 0, moved!);
  const currentId = video.scenes[video.current]!.id;
  return timeline({ ...video, scenes, current: scenes.findIndex((s) => s.id === currentId) }, doc.root, doc.artboard.background);
}

export type ScenePatch = Partial<Pick<Scene, "name" | "durationMs" | "enter" | "exit" | "notes">>;

const clampMs = (v: number, min: number, max: number) => Math.round(Math.max(min, Math.min(max, v)));

/**
 * Fits the scene being edited to the longest of these clips, so a clip isn't cut off by a default-length scene.
 * Normally it only lengthens; with `exact` (the clip went into an empty scene) it also shortens to the clip, so
 * the scene doesn't hold the clip's last frame. Null when nothing changes. The scene and video limits apply.
 */
export function fitSceneToClips(doc: Doc, clips: readonly AssetRef[], o: { exact?: boolean } = {}): Command | null {
  const video = doc.video;
  if (!video) return null;
  const longest = Math.max(0, ...clips.map((c) => (c.kind === "video" ? c.durationMs : 0)));
  const scene = video.scenes[video.current]!;
  if (longest === 0 || longest === scene.durationMs || (longest < scene.durationMs && !o.exact)) return null;
  return updateScene(doc, video.current, { durationMs: Math.round(longest) });
}

/**
 * Changes a scene's name, length or transitions. Values are clamped to the limits, and transitions
 * are shortened when they'd no longer fit in the scene.
 */
export function updateScene(doc: Doc, index: number, patch: ScenePatch): Command | null {
  const video = doc.video;
  const scene = video?.scenes[index];
  if (!video || !scene) return null;
  const next: Scene = { ...scene, ...patch };
  next.name = next.name.slice(0, LIMITS.nameChars);
  next.durationMs = clampMs(next.durationMs, LIMITS.sceneMsMin, LIMITS.sceneMsMax);
  const others = timelineDuration(video) - scene.durationMs;
  next.durationMs = Math.min(next.durationMs, LIMITS.videoMsMax - others);
  if (next.durationMs < LIMITS.sceneMsMin) return null;
  const fit = (t: Transition, room: number): Transition => {
    if (t.kind === "none") return t;
    const ms = clampMs(t.durationMs, LIMITS.transitionMsMin, LIMITS.transitionMsMax);
    return room < LIMITS.transitionMsMin ? { kind: "none" } : { ...t, durationMs: Math.min(ms, room) };
  };
  // The transition being changed keeps its length; the other one gives way.
  if ("exit" in patch && !("enter" in patch)) {
    next.exit = fit(next.exit, next.durationMs);
    next.enter = fit(next.enter, next.durationMs - transitionMs(next.exit));
  } else {
    next.enter = fit(next.enter, next.durationMs);
    next.exit = fit(next.exit, next.durationMs - transitionMs(next.enter));
  }
  const scenes = video.scenes.map((s, i) => (i === index ? next : s));
  return timeline({ ...video, scenes }, doc.root, doc.artboard.background);
}

export type ClipPatch = Partial<ClipSettings>;

/**
 * Keeps a clip's settings within limits: speed clamped, trims within the clip, and a trimmed end at
 * least 100 ms after the start (the start moves back if needed). An end at the clip's end is stored as null.
 */
function normalizeClip(s: ClipSettings, clipMs: number): ClipSettings {
  const max = Math.max(0, Math.round(clipMs));
  const speed = Math.min(LIMITS.clipSpeedMax, Math.max(LIMITS.clipSpeedMin, s.speed));
  let start = clampMs(s.trimStartMs, 0, max);
  let end = s.trimEndMs === null ? null : clampMs(s.trimEndMs, 0, max);
  if (end !== null) {
    if (end - start <= MIN_CLIP_WINDOW_MS) end = Math.min(max, start + MIN_CLIP_WINDOW_MS + 1);
    if (end - start <= MIN_CLIP_WINDOW_MS) start = Math.max(0, end - MIN_CLIP_WINDOW_MS - 1);
    // A clip shorter than the minimum window can't be trimmed: play it whole.
    if (end - start <= MIN_CLIP_WINDOW_MS) {
      start = 0;
      end = null;
    }
  }
  if (end !== null && end >= max) end = null;
  const volume = Math.round(Math.min(1, Math.max(0, clipVolume(s))) * 100) / 100;
  const out: ClipSettings = { trimStartMs: start, trimEndMs: end, speed, loop: s.loop };
  if (volume !== 1) out.volume = volume;
  if (s.reversed) out.reversed = true;
  if (s.freezeAtMs !== undefined && s.freezeAtMs !== null) {
    out.freezeAtMs = clampMs(s.freezeAtMs, 0, max);
  }
  return out;
}

/** How loud a clip plays, 0 to 1. */
export const clipVolume = (s: ClipSettings): number => s.volume ?? 1;

const sameClip = (a: ClipSettings, b: ClipSettings) =>
  a.trimStartMs === b.trimStartMs &&
  a.trimEndMs === b.trimEndMs &&
  a.speed === b.speed &&
  a.loop === b.loop &&
  clipVolume(a) === clipVolume(b) &&
  Boolean(a.reversed) === Boolean(b.reversed) &&
  (a.freezeAtMs ?? null) === (b.freezeAtMs ?? null);

/**
 * Changes the clip settings of a clip frame. Unset fields keep their value; the animation of the
 * frame is kept. Null when the frame isn't a clip, or nothing would change.
 */
export function setClipSettings(doc: Doc, frameId: NodeId, patch: ClipPatch): Command | null {
  const video = doc.video;
  const node = doc.nodes[frameId];
  if (!video || node?.type !== "frame" || !node.content) return null;
  const asset = doc.assets[node.content.assetId];
  if (asset?.kind !== "video") return null;
  const current = clipSettings(doc, frameId);
  const next = normalizeClip({ ...current, ...patch }, asset.durationMs);
  if (sameClip(next, current)) return null;
  const layers = { ...video.layers, [frameId]: { animation: null, ...video.layers[frameId], clip: next } satisfies LayerSettings };
  return timeline({ ...video, layers }, doc.root, doc.artboard.background);
}

/** Inserts a bundled or custom sticker at the centre of the canvas as one undo step. */
export function insertStickerLayer(core: EditorCore, asset: ImageAssetRef, name: string, opts: { cover?: boolean } = {}): boolean {
  const doc = core.doc;
  const id = newNodeId();
  const side = Math.round(Math.min(doc.artboard.width, doc.artboard.height) * 0.22);
  const k = side / Math.max(asset.width, asset.height);
  const node: StickerNode = {
    id,
    type: "sticker",
    name,
    transform: { x: doc.artboard.width / 2, y: doc.artboard.height / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    // An overlay covers the whole page.
    width: opts.cover ? doc.artboard.width : Math.max(16, Math.round(asset.width * k)),
    height: opts.cover ? doc.artboard.height : Math.max(16, Math.round(asset.height * k)),
    opacity: 1,
    visible: true,
    lock: "free",
    assetId: asset.id,
  };
  const ok = core.dispatch({
    type: "batch",
    commands: [
      { type: "asset", id: asset.id, ref: asset },
      { type: "insert", nodes: [node], parent: null, index: doc.root.length },
    ],
  });
  if (ok) core.select([id]);
  return ok;
}

/** Sets or updates optical/stylize FX on a node ID or active scene ID in one undo step. */
export function updateFx(doc: Doc, targetId: string, patch: Partial<LayerFx>): Command | null {
  const video = doc.video;
  if (!video) return null;
  const isValidTarget = Boolean(doc.nodes[targetId] || video.scenes.some((s) => s.id === targetId));
  if (!isValidTarget) return null;
  const prev = video.fx?.[targetId] ?? defaultLayerFx();
  const clamp01 = (v: number) => Math.max(0, Math.min(1, Math.round(v * 100) / 100));
  const next: LayerFx = {
    kind: patch.kind ?? prev.kind,
    intensity: clamp01(patch.intensity ?? prev.intensity),
    secondary: clamp01(patch.secondary ?? prev.secondary),
    color: patch.color !== undefined ? patch.color : prev.color,
  };
  const fx = { ...(video.fx ?? {}) };
  if (next.kind === "none") delete fx[targetId];
  else fx[targetId] = next;
  return timeline({ ...video, fx }, doc.root, doc.artboard.background);
}

/** Adds an SFX cue to the video timeline (up to `LIMITS.sfxCuesMax`), kept sorted by `timeMs`. */
export function addSfxCue(doc: Doc, cue: SfxCue): Command | null {
  const video = doc.video;
  const existing = video?.sfx ?? [];
  if (!video || existing.length >= LIMITS.sfxCuesMax) return null;
  const clean: SfxCue = {
    ...cue,
    name: cue.name.slice(0, LIMITS.nameChars),
    timeMs: clampMs(cue.timeMs, 0, Math.max(0, timelineDuration(video) - 50)),
    volume: Math.max(0, Math.min(1, cue.volume)),
  };
  const sfx = [...existing.filter((c) => c.id !== clean.id), clean].sort((a, b) => a.timeMs - b.timeMs);
  return timeline({ ...video, sfx }, doc.root, doc.artboard.background);
}

/** Removes an SFX cue from the video timeline by ID. */
export function removeSfxCue(doc: Doc, cueId: string): Command | null {
  const video = doc.video;
  const existing = video?.sfx ?? [];
  if (!video) return null;
  const sfx = existing.filter((c) => c.id !== cueId);
  if (sfx.length === existing.length) return null;
  return timeline({ ...video, sfx }, doc.root, doc.artboard.background);
}

/** Updates an existing SFX cue (timeMs or volume) on the timeline. */
export function updateSfxCue(doc: Doc, cueId: string, patch: Partial<Pick<SfxCue, "timeMs" | "volume">>): Command | null {
  const video = doc.video;
  const existing = video?.sfx ?? [];
  if (!video) return null;
  const idx = existing.findIndex((c) => c.id === cueId);
  if (idx < 0) return null;
  const cur = existing[idx]!;
  const maxTime = Math.max(0, timelineDuration(video) - 50);
  const next: SfxCue = {
    ...cur,
    timeMs: patch.timeMs !== undefined ? clampMs(patch.timeMs, 0, maxTime) : cur.timeMs,
    volume: patch.volume !== undefined ? Math.max(0, Math.min(1, patch.volume)) : cur.volume,
  };
  const sfx = existing.map((c, i) => (i === idx ? next : c)).sort((a, b) => a.timeMs - b.timeMs);
  return timeline({ ...video, sfx }, doc.root, doc.artboard.background);
}

/** Splits a top-level layer in the edited scene at `localMs`, duplicating it into two consecutive timed segments. */
export function splitLayerAt(doc: Doc, id: NodeId, localMs: number): Command | null {
  const video = doc.video;
  const node = doc.nodes[id];
  if (!video || !node || !doc.root.includes(id)) return null;
  const sceneMs = video.scenes[video.current]?.durationMs ?? 0;
  const prevTiming = video.layers[id]?.timing;
  const start = prevTiming?.startMs ?? 0;
  const end = prevTiming?.endMs ?? sceneMs;
  const cut = Math.round(localMs);
  if (cut - start < 100 || end - cut < 100) return null;

  const copies = cloneSubtree((n) => doc.nodes[n], id, { dx: 0, dy: 0, freeLocks: false });
  const max = doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;
  if (Object.keys(doc.nodes).length + copies.length > max) return null;
  const copyRootId = copies[0]!.id;
  const index = doc.root.indexOf(id) + 1;

  const layers = { ...video.layers };
  const prevSettings = layers[id] ?? { animation: null, clip: null };
  const anim = prevSettings.animation;
  const none = { kind: "none" as const, durationMs: 0, delayMs: 0 };
  // The first half keeps the way in and the second half the way out, so the cut plays straight through.
  layers[id] = { ...prevSettings, animation: anim && { ...anim, out: none }, timing: { startMs: start, endMs: cut } };
  layers[copyRootId] = { ...prevSettings, animation: anim && { ...anim, in: none }, timing: { startMs: cut, endMs: end === sceneMs ? null : end } };
  const effect = video.fx?.[id];
  const fx = effect ? { ...video.fx, [copyRootId]: effect } : video.fx;

  return chain(doc, [
    () => ({ type: "insert", nodes: copies, parent: null, index }),
    (d) => timeline({ ...d.video!, layers, ...(fx ? { fx } : {}) }, d.root, d.artboard.background),
  ]);
}

/** Trims a top-level layer's timing start or end inside the current scene to `localMs`. */
export function trimLayerAt(doc: Doc, id: NodeId, localMs: number, side: "start" | "end"): Command | null {
  const video = doc.video;
  if (!video || !doc.nodes[id] || !doc.root.includes(id)) return null;
  const sceneMs = video.scenes[video.current]?.durationMs ?? 0;
  const prev = video.layers[id]?.timing;
  const start = prev?.startMs ?? 0;
  const end = prev?.endMs ?? sceneMs;
  const cut = Math.round(localMs);
  if (side === "start") {
    if (cut <= 0 || end - cut < 100) return null;
    const layers = { ...video.layers, [id]: { animation: null, clip: null, ...video.layers[id], timing: { startMs: cut, endMs: prev?.endMs ?? null } } };
    return timeline({ ...video, layers }, doc.root, doc.artboard.background);
  }
  if (cut >= sceneMs || cut - start < 100) return null;
  const layers = { ...video.layers, [id]: { animation: null, clip: null, ...video.layers[id], timing: { startMs: start, endMs: cut } } };
  return timeline({ ...video, layers }, doc.root, doc.artboard.background);
}

/** Freezes a video clip frame at its current playback position (or clears freeze when `freeze` is false). */
export function freezeFrameAt(doc: Doc, frameId: NodeId, localMs: number, freeze = true): Command | null {
  const video = doc.video;
  const node = doc.nodes[frameId];
  if (!video || node?.type !== "frame" || !node.content) return null;
  const asset = doc.assets[node.content.assetId];
  if (asset?.kind !== "video") return null;
  if (!freeze) return setClipSettings(doc, frameId, { freezeAtMs: null });
  const current = clipSettings(doc, frameId);
  const atMs = Math.round(clipTimeFor({ ...current, freezeAtMs: null }, localMs, asset.durationMs) * 1000);
  return setClipSettings(doc, frameId, { freezeAtMs: atMs });
}

/** Adds a named timeline marker / chapter flag at `timeMs`. */
export function addMarker(doc: Doc, timeMs: number, label: string, color?: string): Command | null {
  const video = doc.video;
  const existing = video?.markers ?? [];
  if (!video || existing.length >= LIMITS.markersMax) return null;
  const cleanLabel = label.trim().slice(0, LIMITS.nameChars) || `Marker ${existing.length + 1}`;
  const marker: TimelineMarker = {
    id: newNodeId(),
    timeMs: clampMs(timeMs, 0, Math.max(0, timelineDuration(video))),
    label: cleanLabel,
    ...(color ? { color } : {}),
  };
  const markers = [...existing, marker].sort((a, b) => a.timeMs - b.timeMs);
  return timeline({ ...video, markers }, doc.root, doc.artboard.background);
}

/** Removes a timeline marker by ID. */
export function removeMarker(doc: Doc, markerId: string): Command | null {
  const video = doc.video;
  const existing = video?.markers ?? [];
  if (!video) return null;
  const markers = existing.filter((m) => m.id !== markerId);
  if (markers.length === existing.length) return null;
  return timeline({ ...video, markers }, doc.root, doc.artboard.background);
}
