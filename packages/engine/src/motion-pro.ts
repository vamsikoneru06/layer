import { LIMITS, type Doc, type Keyframe, type LayerSettings, type LoopKind, type NodeId, type Scene, type TextNode, type Transition, type VideoTimeline } from "@vash/schema";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const round2 = (n: number) => Math.round(n * 100) / 100;

const timelineCmd = (doc: Doc, patch: Partial<VideoTimeline>): Command => ({
  type: "timeline",
  video: { ...doc.video!, ...patch },
  root: [...doc.root],
  background: doc.artboard.background,
});

export const LOOP_MOTION_PRESETS: ReadonlyArray<{ id: string; label: string; keyframes: Keyframe[]; loop?: LoopKind }> = [
  {
    id: "breathe",
    label: "Breathe",
    keyframes: [
      { timeMs: 0, scale: 1, opacity: 1, ease: "ease-in-out" },
      { timeMs: 1200, scale: 1.06, opacity: 0.92, ease: "ease-in-out" },
      { timeMs: 2400, scale: 1, opacity: 1, ease: "ease-in-out" },
    ],
  },
  {
    id: "orbit-float",
    label: "Orbit drift",
    keyframes: [
      { timeMs: 0, dx: 0, dy: 0, ease: "ease-in-out" },
      { timeMs: 800, dx: 10, dy: -10, ease: "ease-in-out" },
      { timeMs: 1600, dx: 0, dy: -16, ease: "ease-in-out" },
      { timeMs: 2400, dx: -10, dy: -10, ease: "ease-in-out" },
      { timeMs: 3200, dx: 0, dy: 0, ease: "ease-in-out" },
    ],
  },
  {
    id: "pendulum",
    label: "Pendulum",
    keyframes: [
      { timeMs: 0, rotation: -6, ease: "ease-in-out" },
      { timeMs: 1000, rotation: 6, ease: "ease-in-out" },
      { timeMs: 2000, rotation: -6, ease: "ease-in-out" },
    ],
  },
  {
    id: "shimmer",
    label: "Shimmer",
    keyframes: [
      { timeMs: 0, opacity: 1, ease: "ease-in-out" },
      { timeMs: 600, opacity: 0.6, ease: "ease-in-out" },
      { timeMs: 1200, opacity: 1, ease: "ease-in-out" },
    ],
  },
];

export const PAIRED_MOTION_PRESETS: ReadonlyArray<{ id: string; label: string; inKind: "fade" | "slide-up" | "pop" | "wipe"; outKind: "fade" | "slide-down" | "zoom-out" | "wipe" }> = [
  { id: "fade-pair", label: "Fade in & out", inKind: "fade", outKind: "fade" },
  { id: "rise-drop", label: "Slide up & drop", inKind: "slide-up", outKind: "slide-down" },
  { id: "pop-shrink", label: "Pop in & shrink", inKind: "pop", outKind: "zoom-out" },
  { id: "wipe-pair", label: "Wipe across", inKind: "wipe", outKind: "wipe" },
];

/** Staggers layer entrance delays along selection or stacking order (`forward`, `reverse`, `center-out`). */
export function planDirectionalStagger(doc: Doc, selection: readonly NodeId[], direction: "forward" | "reverse" | "center-out", stepMs = 120): Command | null {
  if (!doc.video || selection.length < 2) return null;
  const order = [...selection];
  if (direction === "reverse") order.reverse();
  const layers = { ...doc.video.layers };
  const mid = (order.length - 1) / 2;
  order.forEach((id, i) => {
    const rank = direction === "center-out" ? Math.abs(i - mid) : i;
    const prev: LayerSettings = layers[id] ?? {
      animation: { in: { kind: "fade", durationMs: 450, delayMs: 0 }, out: { kind: "fade", durationMs: 350, delayMs: 0 } },
      clip: null,
    };
    const baseAnim = prev.animation ?? { in: { kind: "fade", durationMs: 450, delayMs: 0 }, out: { kind: "fade", durationMs: 350, delayMs: 0 } };
    layers[id] = {
      ...prev,
      animation: { ...baseAnim, in: { ...baseAnim.in, delayMs: Math.min(LIMITS.motionMsMax, Math.round(rank * stepMs)) } },
    };
  });
  return timelineCmd(doc, { layers });
}

/** Reverses the order of keyframes in time (`timeMs = total - timeMs`) for instant outro reversal. */
export function planReverseKeyframes(doc: Doc, id: NodeId): Command | null {
  const layer = doc.video?.layers[id];
  const kfs = layer?.keyframes;
  if (!doc.video || !kfs || kfs.length < 2) return null;
  const maxT = Math.max(...kfs.map((k) => k.timeMs));
  const reversed = [...kfs].map((k) => ({ ...k, timeMs: Math.max(0, maxT - k.timeMs) })).sort((a, b) => a.timeMs - b.timeMs);
  return timelineCmd(doc, { layers: { ...doc.video.layers, [id]: { ...layer, keyframes: reversed } } });
}

/** Stretches all keyframe timestamps on a layer by `factor` (e.g. `0.5` faster, `1.5` slower). */
export function scaleLayerKeyframes(doc: Doc, id: NodeId, factor: number): Command | null {
  const layer = doc.video?.layers[id];
  const kfs = layer?.keyframes;
  if (!doc.video || !kfs || kfs.length === 0) return null;
  const scaled = kfs.map((k) => ({ ...k, timeMs: Math.max(0, Math.min(LIMITS.sceneMsMax, Math.round(k.timeMs * factor))) }));
  return timelineCmd(doc, { layers: { ...doc.video.layers, [id]: { ...layer, keyframes: scaled } } });
}

/** Snaps all keyframe timestamps on a layer cleanly onto a rhythmic grid interval (e.g. `250ms` or `500ms`). */
export function quantizeKeyframesToMs(doc: Doc, id: NodeId, gridMs = 250): Command | null {
  const layer = doc.video?.layers[id];
  const kfs = layer?.keyframes;
  if (!doc.video || !kfs || kfs.length === 0 || gridMs < 20) return null;
  const snapped = kfs.map((k) => ({ ...k, timeMs: Math.max(0, Math.round(k.timeMs / gridMs) * gridMs) }));
  return timelineCmd(doc, { layers: { ...doc.video.layers, [id]: { ...layer, keyframes: snapped } } });
}

/** Applies a uniform Transition across every scene in the video timeline. */
export function applyTransitionAllScenes(doc: Doc, enter: Transition, exit: Transition): Command | null {
  if (!doc.video || doc.video.scenes.length === 0) return null;
  const scenes = doc.video.scenes.map((s) => ({ ...s, enter: { ...enter }, exit: { ...exit } }));
  return timelineCmd(doc, { scenes });
}

/** Inserts an animated Ghost Trail (3 fading stepped offset copies) for a moving layer. */
export function planMotionGhostTrail(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  if (selection.length !== 1) return refuse("Select a single layer.");
  const src = doc.nodes[selection[0]!];
  if (!src) return refuse("Layer not found.");
  const cmds: Command[] = [];
  const baseIdx = Math.max(0, doc.root.indexOf(src.id));
  for (let i = 3; i >= 1; i--) {
    const ghost = {
      ...structuredClone(src),
      id: newNodeId(),
      name: `${src.name} trail ${i}`,
      transform: { ...src.transform, x: round2(src.transform.x - i * 18), y: round2(src.transform.y - i * 8) },
      opacity: round2(src.opacity * (0.45 - i * 0.1)),
    };
    cmds.push({ type: "insert", nodes: [ghost], parent: null, index: baseIdx });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [src.id], "Inserted motion ghost trail.");
}

/** Inserts a clean chapter title card scene directly onto a video timeline. */
export function insertChapterTitleScene(core: EditorCore, title = "Chapter 01", subtitle = "Key Insight"): boolean {
  const v = core.doc.video;
  if (!v || v.scenes.length >= LIMITS.scenes) return false;
  const { width, height } = core.doc.artboard;
  const headId = newNodeId();
  const subId = newNodeId();
  const head: TextNode = {
    id: headId, type: "text", name: "Chapter title", transform: { x: Math.round(width / 2), y: Math.round(height * 0.44), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.round(width * 0.8), height: Math.round(height * 0.2), opacity: 1, visible: true, lock: "free", content: title,
    font: { family: "Space Grotesk", weight: 700, style: "normal" }, size: Math.round(Math.min(width, height) * 0.085), color: "#FFFFFF",
    align: "center", lineHeight: 1.05, letterSpacing: -1, fit: "shrink", maxChars: null,
  };
  const sub: TextNode = {
    ...structuredClone(head), id: subId, name: "Chapter subtitle", transform: { x: Math.round(width / 2), y: Math.round(height * 0.57), rotation: 0, scaleX: 1, scaleY: 1 },
    height: Math.round(height * 0.1), content: subtitle, font: { family: "Inter", weight: 400, style: "normal" }, size: Math.round(Math.min(width, height) * 0.036), letterSpacing: 1,
  };
  const scene: Scene = {
    id: newNodeId(), name: title, durationMs: 2500, root: [headId, subId], background: { type: "solid", color: "#18181B" },
    enter: { kind: "fade", durationMs: 400 }, exit: { kind: "fade", durationMs: 400 },
  };
  return core.dispatch({
    type: "batch",
    commands: [
      { type: "insert", nodes: [head], parent: null, index: core.doc.root.length },
      { type: "insert", nodes: [sub], parent: null, index: core.doc.root.length + 1 },
      { type: "timeline", video: { ...v, scenes: [...v.scenes, scene] }, root: [...core.doc.root], background: core.doc.artboard.background },
    ],
  });
}

/** Appends a keyframe at `timeMs` onto a layer cleanly within limits. */
export function planAddKeyframeAt(doc: Doc, id: NodeId, kf: Keyframe): Command | null {
  if (!doc.video) return null;
  const prev = doc.video.layers[id] ?? { animation: null, clip: null };
  const list = [...(prev.keyframes ?? [])];
  if (list.length >= LIMITS.keyframesMax) return null;
  const next = [...list.filter((k) => Math.abs(k.timeMs - kf.timeMs) > 25), kf].sort((a, b) => a.timeMs - b.timeMs);
  return timelineCmd(doc, { layers: { ...doc.video.layers, [id]: { ...prev, keyframes: next } } });
}
