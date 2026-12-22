import { LIMITS, type Doc, type EasingKind, type LayerAnimation, type LayerKeyframe, type LayerSettings, type MotionKind, type MotionPath, type Node, type NodeId } from "@vash/schema";
import { toLayerKeyframes, type RelativeKeyframe } from "./animation";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Evaluates a standard 1D normalized cubic bezier easing curve (`p1x,p1y,p2x,p2y`) at `t` in `0..1`. */
export function sampleCubicBezier(p1x: number, p1y: number, p2x: number, p2y: number, t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x === 0 || x === 1) return x;
  let u = x;
  for (let i = 0; i < 6; i++) {
    const cx = 3 * (1 - u) ** 2 * u * p1x + 3 * (1 - u) * u ** 2 * p2x + u ** 3;
    const dx = 3 * (1 - u) ** 2 * p1x + 6 * (1 - u) * u * (p2x - p1x) + 3 * u ** 2 * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    u = Math.max(0, Math.min(1, u - (cx - x) / dx));
  }
  return r2(3 * (1 - u) ** 2 * u * p1y + 3 * (1 - u) * u ** 2 * p2y + u ** 3);
}

function emptySettings(): LayerSettings {
  return { animation: null, clip: null };
}

function timelinePlan(doc: Doc, video: NonNullable<Doc["video"]>, selection: readonly NodeId[], mode: EditMode, notice: string): Plan {
  return checked(
    doc,
    { type: "timeline", video, root: [...doc.root], background: doc.artboard.background },
    mode,
    selection,
    notice,
  );
}

/** Applies a smooth domino cascade delay across selected layers from top/left to bottom/right. */
export function planDominoCascade(doc: Doc, selection: readonly NodeId[], stepMs = 90, kind: MotionKind = "slide-up", mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Animations require a video timeline.");
  const ids = topLevelSelection(doc, selection);
  if (ids.length === 0) return refuse("Select layers to animate.");
  const sorted = [...ids].sort((a, b) => {
    const na = doc.nodes[a];
    const nb = doc.nodes[b];
    if (!na || !nb) return 0;
    return na.transform.y - nb.transform.y || na.transform.x - nb.transform.x;
  });

  const layers = { ...doc.video.layers };
  sorted.forEach((id, i) => {
    const cur = layers[id] ?? emptySettings();
    const anim: LayerAnimation = cur.animation
      ? { ...cur.animation, in: { ...cur.animation.in, kind: cur.animation.in.kind === "none" ? kind : cur.animation.in.kind, delayMs: i * stepMs } }
      : { in: { kind, durationMs: 420, delayMs: i * stepMs }, out: { kind: "fade", durationMs: 280, delayMs: 0 } };
    layers[id] = { ...cur, animation: anim };
  });
  return timelinePlan(doc, { ...doc.video, layers }, ids, mode, `Applied ${stepMs}ms domino stagger.`);
}

/** Staggers entrance delays inversely by layer area (smaller / foreground items animate slightly faster for depth). */
export function planParallaxDepthStagger(doc: Doc, selection: readonly NodeId[], baseStepMs = 110, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Animations require a video timeline.");
  const ids = topLevelSelection(doc, selection);
  if (ids.length < 2) return refuse("Select 2 or more layers for depth stagger.");
  const byArea = [...ids].sort((a, b) => {
    const na = doc.nodes[a];
    const nb = doc.nodes[b];
    return (nb ? nb.width * nb.height : 0) - (na ? na.width * na.height : 0);
  });
  const layers = { ...doc.video.layers };
  byArea.forEach((id, idx) => {
    const cur = layers[id] ?? emptySettings();
    const base = cur.animation ?? { in: { kind: "fade", durationMs: 450, delayMs: 0 }, out: { kind: "none", durationMs: 300, delayMs: 0 } };
    layers[id] = { ...cur, animation: { ...base, in: { ...base.in, delayMs: idx * baseStepMs } } };
  });
  return timelinePlan(doc, { ...doc.video, layers }, ids, mode, "Applied parallax depth stagger.");
}

/** Adds clean fade-out exits to every animated layer in the current scene that currently has `out.kind === "none"`. */
export function planAutoExitFades(doc: Doc, outDurationMs = 300, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const layers = { ...doc.video.layers };
  let count = 0;
  for (const id of doc.root) {
    const cur = layers[id];
    if (!cur?.animation || cur.animation.out.kind !== "none") continue;
    layers[id] = {
      ...cur,
      animation: { ...cur.animation, out: { kind: "fade", durationMs: outDurationMs, delayMs: 0 } },
    };
    count++;
  }
  if (count === 0) return refuse("No missing exit animations on this scene.");
  return timelinePlan(doc, { ...doc.video, layers }, [], mode, `Added exit fades to ${count} layers.`);
}

/** Keyframes hold absolute values, so moving them to another layer keeps the motion but starts from where that layer rests. */
function rebaseKeyframes(keyframes: readonly LayerKeyframe[], from: Node, to: Node): LayerKeyframe[] {
  const a = from.transform;
  const b = to.transform;
  return keyframes.map((k) => ({
    ...k,
    id: newNodeId(),
    ...(k.x !== undefined ? { x: k.x - a.x + b.x } : {}),
    ...(k.y !== undefined ? { y: k.y - a.y + b.y } : {}),
    ...(k.scaleX !== undefined ? { scaleX: (k.scaleX / a.scaleX) * b.scaleX } : {}),
    ...(k.scaleY !== undefined ? { scaleY: (k.scaleY / a.scaleY) * b.scaleY } : {}),
    ...(k.rotation !== undefined ? { rotation: k.rotation - a.rotation + b.rotation } : {}),
  }));
}

/** Copies the keyframes, loop, and entrance/exit animation from the first selected layer to the rest. */
export function planCloneLayerMotion(doc: Doc, selection: readonly NodeId[], mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  if (selection.length < 2) return refuse("Select a source animated layer first, plus targets.");
  const srcSettings = doc.video.layers[selection[0]!];
  if (!srcSettings?.animation && !srcSettings?.keyframes?.length && !srcSettings?.motionPath) {
    return refuse("The first selected layer has no motion settings.");
  }
  const source = doc.nodes[selection[0]!];
  const layers = { ...doc.video.layers };
  for (const targetId of selection.slice(1)) {
    const cur = layers[targetId] ?? emptySettings();
    const target = doc.nodes[targetId];
    if (!source || !target) continue;
    layers[targetId] = {
      ...cur,
      animation: srcSettings.animation ? structuredClone(srcSettings.animation) : cur.animation,
      keyframes: srcSettings.keyframes ? rebaseKeyframes(srcSettings.keyframes, source, target) : cur.keyframes,
      motionPath: srcSettings.motionPath ? structuredClone(srcSettings.motionPath) : cur.motionPath,
    };
  }
  return timelinePlan(doc, { ...doc.video, layers }, selection, mode, "Copied motion settings to selected layers.");
}

/** Builds a smooth parametric motion path (`orbit` | `figure8` | `wave`) for a selected layer. */
export function planPresetMotionPath(
  doc: Doc,
  selection: readonly NodeId[],
  kind: "orbit" | "figure8" | "wave",
  radiusPx = 90,
  durationMs = 2400,
  mode: EditMode = "design",
): Plan {
  if (!doc.video) return refuse("Motion paths require a video timeline.");
  if (selection.length === 0) return refuse("Select layer(s) to attach a motion path.");
  const steps = 12;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    if (kind === "orbit") {
      pts.push({ x: Math.round(Math.cos(a) * radiusPx), y: Math.round(Math.sin(a) * radiusPx) });
    } else if (kind === "figure8") {
      pts.push({ x: Math.round(Math.sin(a) * radiusPx), y: Math.round(Math.sin(a * 2) * (radiusPx * 0.55)) });
    } else {
      const t = i / steps;
      pts.push({ x: Math.round((t - 0.5) * radiusPx * 2.4), y: Math.round(Math.sin(t * Math.PI * 2) * (radiusPx * 0.6)) });
    }
  }
  const path: MotionPath = { points: pts, durationMs, delayMs: 0, orient: false, ease: "ease-in-out" };
  const layers = { ...doc.video.layers };
  for (const id of selection) {
    const cur = layers[id] ?? emptySettings();
    layers[id] = { ...cur, motionPath: path };
  }
  return timelinePlan(doc, { ...doc.video, layers }, selection, mode, `Applied ${kind} motion path.`);
}

/** Builds an elastic 4-keyframe bounce sequence (drop -> overshoot -> settle). */
export function planBounceKeyframes(doc: Doc, selection: readonly NodeId[], dropPx = 40, durationMs = 900, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Keyframes require a video timeline.");
  if (selection.length === 0) return refuse("Select layer(s) for bounce keyframes.");
  const kfs: RelativeKeyframe[] = [
    { timeMs: 0, dy: -dropPx, scale: 0.9, opacity: 0, easing: "ease-out" },
    { timeMs: Math.round(durationMs * 0.55), dy: 8, scale: 1.04, opacity: 1, easing: "ease-in-out" },
    { timeMs: Math.round(durationMs * 0.8), dy: -4, scale: 0.98, opacity: 1, easing: "ease-in-out" },
    { timeMs: durationMs, dy: 0, scale: 1, opacity: 1, easing: "linear" },
  ];
  const layers = { ...doc.video.layers };
  for (const id of selection) {
    const node = doc.nodes[id];
    if (!node) continue;
    layers[id] = { ...(layers[id] ?? emptySettings()), keyframes: toLayerKeyframes(node, kfs) };
  }
  return timelinePlan(doc, { ...doc.video, layers }, selection, mode, "Generated multi-point bounce keyframes.");
}

/** Reverses a selected layer's keyframes to append a seamless ping-pong return leg. */
export function planPingPongKeyframes(doc: Doc, nodeId: NodeId, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const cur = doc.video.layers[nodeId];
  if (!cur?.keyframes || cur.keyframes.length < 2) return refuse("Layer needs at least 2 keyframes to ping-pong.");
  const sorted = [...cur.keyframes].sort((a, b) => a.timeMs - b.timeMs);
  const endMs = sorted[sorted.length - 1]!.timeMs;
  if (sorted.length * 2 - 1 > LIMITS.keyframesMax) return refuse(`A layer can hold ${LIMITS.keyframesMax} keyframes, and this would need ${sorted.length * 2 - 1}.`);
  const sceneMs = doc.video.scenes[doc.video.current]?.durationMs ?? LIMITS.sceneMsMax;
  if (endMs * 2 > sceneMs) return refuse("There isn't room in the scene for the return trip. Make the scene longer or speed the keyframes up.");
  const mirrored = sorted.slice(0, -1).reverse().map((kf) => ({
    ...kf,
    id: newNodeId(),
    timeMs: endMs + (endMs - kf.timeMs),
  }));
  const layers = { ...doc.video.layers, [nodeId]: { ...cur, keyframes: [...sorted, ...mirrored] } };
  return timelinePlan(doc, { ...doc.video, layers }, [nodeId], mode, "Extended keyframes into ping-pong loop.");
}

/** Thins dense keyframes by removing intermediate points closer together than `minStepMs`. */
export function planThinKeyframes(doc: Doc, nodeId: NodeId, minStepMs = 150, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const cur = doc.video.layers[nodeId];
  if (!cur?.keyframes || cur.keyframes.length <= 2) return refuse("Need 3+ keyframes to simplify.");
  const sorted = [...cur.keyframes].sort((a, b) => a.timeMs - b.timeMs);
  const kept: LayerKeyframe[] = [sorted[0]!];
  for (let i = 1; i < sorted.length - 1; i++) {
    if (sorted[i]!.timeMs - kept[kept.length - 1]!.timeMs >= minStepMs) kept.push(sorted[i]!);
  }
  kept.push(sorted[sorted.length - 1]!);
  if (kept.length === sorted.length) return refuse("Keyframes are already spaced nicely.");
  const layers = { ...doc.video.layers, [nodeId]: { ...cur, keyframes: kept } };
  return timelinePlan(doc, { ...doc.video, layers }, [nodeId], mode, `Simplified from ${sorted.length} to ${kept.length} keyframes.`);
}

/** Applies a slow Ken Burns camera zoom/pan across every photo/video frame in the active scene. */
export function planKenBurnsAllFrames(doc: Doc, amount = 0.14, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const kinds = ["zoom-in", "pan-right", "zoom-out", "pan-left"] as const;
  const layers = { ...doc.video.layers };
  let count = 0;
  for (const id of doc.root) {
    const node = doc.nodes[id];
    if (!node || node.type !== "frame") continue;
    const cur = layers[id] ?? emptySettings();
    layers[id] = { ...cur, camera: { kind: kinds[count % kinds.length]!, amount } };
    count++;
  }
  if (count === 0) return refuse("No photo/video frames on this scene.");
  return timelinePlan(doc, { ...doc.video, layers }, [], mode, `Applied Ken Burns motion to ${count} frames.`);
}

/** Scales every scene enter/exit transition duration proportionally and clamps smoothly. */
export function planBatchTransitionSpeed(doc: Doc, durationMs: number, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const clamped = Math.max(150, Math.min(2000, Math.round(durationMs)));
  const scenes = doc.video.scenes.map((sc) => ({
    ...sc,
    enter: sc.enter.kind === "none" ? sc.enter : { ...sc.enter, durationMs: clamped },
    exit: sc.exit.kind === "none" ? sc.exit : { ...sc.exit, durationMs: clamped },
  }));
  return timelinePlan(doc, { ...doc.video, scenes }, [], mode, `Normalized scene transitions to ${clamped}ms.`);
}

/** Snaps each selected layer's animation delay to the nearest scene timeline marker. */
export function planSnapDelaysToMarkers(doc: Doc, selection: readonly NodeId[], mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const markers = doc.video.markers ?? [];
  if (markers.length === 0) return refuse("Add timeline markers first.");
  let sceneStart = 0;
  for (let i = 0; i < doc.video.current; i++) sceneStart += doc.video.scenes[i]?.durationMs ?? 0;
  const sceneDur = doc.video.scenes[doc.video.current]?.durationMs ?? 3000;
  const localMarkers = markers
    .map((m) => m.timeMs - sceneStart)
    .filter((t) => t >= 0 && t <= sceneDur);
  if (localMarkers.length === 0) return refuse("No markers fall inside the current scene.");

  const layers = { ...doc.video.layers };
  for (const id of selection) {
    const cur = layers[id] ?? emptySettings();
    const anim = cur.animation ?? { in: { kind: "fade", durationMs: 400, delayMs: 0 }, out: { kind: "none", durationMs: 300, delayMs: 0 } };
    const nearest = localMarkers.reduce((best, t) => (Math.abs(t - anim.in.delayMs) < Math.abs(best - anim.in.delayMs) ? t : best), localMarkers[0]!);
    layers[id] = { ...cur, animation: { ...anim, in: { ...anim.in, delayMs: Math.round(nearest) } } };
  }
  return timelinePlan(doc, { ...doc.video, layers }, selection, mode, "Snapped animation delays to timeline markers.");
}

/** Summarizes scene pacing flags (fast cuts under 1.2s, long static holds over 8s, total runtime). */
export function analyzeTimelinePacing(doc: Doc): { totalMs: number; avgSceneMs: number; fastCuts: string[]; longHolds: string[] } {
  if (!doc.video) return { totalMs: 0, avgSceneMs: 0, fastCuts: [], longHolds: [] };
  const scenes = doc.video.scenes;
  const totalMs = scenes.reduce((s, sc) => s + sc.durationMs, 0);
  const fastCuts = scenes.filter((sc) => sc.durationMs < 1200).map((sc) => sc.name);
  const longHolds = scenes.filter((sc) => sc.durationMs > 8000).map((sc) => sc.name);
  return { totalMs, avgSceneMs: scenes.length ? Math.round(totalMs / scenes.length) : 0, fastCuts, longHolds };
}

export function setAnimationEaseAll(doc: Doc, easing: EasingKind, mode: EditMode = "design"): Plan {
  if (!doc.video) return refuse("Requires a video timeline.");
  const layers = { ...doc.video.layers };
  let count = 0;
  for (const id of doc.root) {
    const cur = layers[id];
    if (!cur?.animation) continue;
    layers[id] = { ...cur, animation: { ...cur.animation, in: { ...cur.animation.in, easing }, out: { ...cur.animation.out, easing } } };
    count++;
  }
  if (count === 0) return refuse("No animated layers in this scene.");
  return timelinePlan(doc, { ...doc.video, layers }, [], mode, `Applied ${easing} easing across scene.`);
}
