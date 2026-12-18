import { createEmptyDoc, validateDoc, type Doc, type FrameNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { addKeyframe, animateView, clearKeyframes, easeCurve, interpolateKeyframes, isLayerVisibleAt, removeKeyframe, setAnimation, setLayerTiming } from "./animation";
import { audioTrackSpan } from "./audio";
import { applyCommand } from "./commands";
import { checkPolicy, LAYOUT_LOCKED } from "./policy";
import { frame, rect, text } from "./test-docs";
import {
  clipHeld,
  clipTimeFor,
  freezeFrameAt,
  setClipSettings,
  splitLayerAt,
  transitionAt,
  trimLayerAt,
} from "./timeline";

const run = (doc: Doc, cmd: ReturnType<typeof setLayerTiming>): Doc => {
  expect(cmd).not.toBeNull();
  const next = applyCommand(doc, cmd!).doc;
  const v = validateDoc(next);
  expect(v.ok ? [] : v.issues).toEqual([]);
  return next;
};

function sampleVideo(): Doc {
  let doc = createEmptyDoc({ id: "v", kind: "design", title: "Edit", format: "video-vertical" });
  const r = rect("r1", { x: 540, y: 960 });
  const t = text("t1", { x: 540, y: 400 });
  const clipRef = { id: "clip1", kind: "video" as const, mime: "video/mp4" as const, width: 1080, height: 1920, durationMs: 6000 };
  const f: FrameNode = { ...frame("f1", { x: 540, y: 960 }, 1080, 1920), placeholder: false, content: { assetId: "clip1", offsetX: 0, offsetY: 0, scale: 1 } };
  doc = run(doc, { type: "asset", id: "clip1", ref: clipRef });
  doc = run(doc, { type: "insert", nodes: [r], parent: null, index: 0 });
  doc = run(doc, { type: "insert", nodes: [t], parent: null, index: 1 });
  doc = run(doc, { type: "insert", nodes: [f], parent: null, index: 2 });
  return doc;
}

describe("per-layer timing, split and trim", () => {
  it("hides layers outside their scene timing window and supports split/trim", () => {
    let doc = sampleVideo();
    doc = run(doc, setLayerTiming(doc, "r1", { startMs: 500, endMs: 2000 }));
    expect(isLayerVisibleAt(doc.video!.layers, "r1", 200, 3000)).toBe(false);
    expect(isLayerVisibleAt(doc.video!.layers, "r1", 1000, 3000)).toBe(true);
    expect(isLayerVisibleAt(doc.video!.layers, "r1", 2500, 3000)).toBe(false);

    const hiddenView = animateView(doc, doc.video!.layers, 200, 3000);
    expect(hiddenView.nodes.r1!.visible).toBe(false);

    doc = run(doc, splitLayerAt(doc, "r1", 1200));
    expect(doc.root).toHaveLength(4);
    expect(doc.video!.layers.r1!.timing).toEqual({ startMs: 500, endMs: 1200 });
    const splitCopyId = doc.root[1]!;
    expect(doc.video!.layers[splitCopyId]!.timing).toEqual({ startMs: 1200, endMs: 2000 });

    doc = run(doc, trimLayerAt(doc, "t1", 400, "start"));
    doc = run(doc, trimLayerAt(doc, "t1", 2200, "end"));
    expect(doc.video!.layers.t1!.timing).toEqual({ startMs: 400, endMs: 2200 });
  });
});

describe("keyframes and easing", () => {
  it("interpolates transforms and opacity across keyframes with easing", () => {
    expect(easeCurve("linear", 0.5)).toBe(0.5);
    expect(easeCurve("ease-in", 0.5)).toBeCloseTo(0.125);
    expect(easeCurve("ease-out", 0.5)).toBeCloseTo(0.875);
    expect(easeCurve("spring", 0)).toBe(0);
    expect(easeCurve("spring", 1)).toBe(1);

    let doc = sampleVideo();
    doc = run(doc, addKeyframe(doc, "r1", { id: "k1", timeMs: 0, x: 200, opacity: 0.2, easing: "linear" }));
    doc = run(doc, addKeyframe(doc, "r1", { id: "k2", timeMs: 1000, x: 800, opacity: 1, easing: "linear" }));
    const mid = interpolateKeyframes(doc.video!.layers.r1!.keyframes, 500, doc.nodes.r1!.transform, 1)!;
    expect(mid.transform.x).toBeCloseTo(500);
    expect(mid.opacity).toBeCloseTo(0.6);

    const view = animateView(doc, doc.video!.layers, 500, 3000);
    expect(view.nodes.r1!.transform.x).toBeCloseTo(500);

    doc = run(doc, removeKeyframe(doc, "r1", "k1"));
    expect(doc.video!.layers.r1!.keyframes).toHaveLength(1);
    doc = run(doc, clearKeyframes(doc, "r1"));
    expect(doc.video!.layers.r1?.keyframes).toBeUndefined();
  });
});

describe("new transitions, reverse and freeze frame", () => {
  it("computes dissolve, blur, wipe and zoom transition states", () => {
    const s = { id: "s", name: "S", durationMs: 2000, root: [], background: null, enter: { kind: "wipe" as const, direction: "left" as const, durationMs: 500 }, exit: { kind: "zoom" as const, direction: "in" as const, durationMs: 500 } };
    expect(transitionAt(s, 0).wipe).toEqual({ direction: "left", progress: 0 });
    expect(transitionAt(s, 250).wipe!.progress).toBeCloseTo(0.5);
    expect(transitionAt(s, 1750).scale).toBeLessThan(1);
    const s2 = { ...s, enter: { kind: "blur" as const, durationMs: 500 }, exit: { kind: "dissolve" as const, durationMs: 500 } };
    expect(transitionAt(s2, 0).blur).toBe(1);
    expect(transitionAt(s2, 1750).alpha).toBeCloseTo(0.5);
  });

  it("supports reversed playback and freeze frame", () => {
    let doc = sampleVideo();
    doc = run(doc, setClipSettings(doc, "f1", { trimStartMs: 1000, trimEndMs: 4000, reversed: true }));
    expect(clipTimeFor(doc.video!.layers.f1!.clip!, 1000, 6000)).toBeCloseTo(3);

    doc = run(doc, freezeFrameAt(doc, "f1", 1000, true));
    expect(doc.video!.layers.f1!.clip!.freezeAtMs).toBe(3000);
    expect(clipHeld(doc.video!.layers.f1!.clip!, 500, 6000)).toBe(true);
    expect(clipTimeFor(doc.video!.layers.f1!.clip!, 500, 6000)).toBe(3);

    doc = run(doc, freezeFrameAt(doc, "f1", 1000, false));
    expect(doc.video!.layers.f1!.clip!.freezeAtMs).toBeUndefined();
  });
});

describe("split layers and keyframe limits", () => {
  it("never shows both halves of a split together, and plays the cut straight through", () => {
    let doc = sampleVideo();
    const slide = { kind: "slide-up" as const, durationMs: 400, delayMs: 0 };
    doc = run(doc, setAnimation(doc, "r1", { in: slide, out: { ...slide, kind: "fade" } }));
    doc = run(doc, splitLayerAt(doc, "r1", 1500));
    const copy = doc.root[doc.root.indexOf("r1") + 1]!;
    const layers = doc.video!.layers;
    expect([isLayerVisibleAt(layers, "r1", 1500, 3000), isLayerVisibleAt(layers, copy, 1500, 3000)]).toEqual([false, true]);
    expect(isLayerVisibleAt(layers, copy, 3000, 3000)).toBe(true);
    expect(layers.r1!.animation).toMatchObject({ in: { kind: "slide-up" }, out: { kind: "none" } });
    expect(layers[copy]!.animation).toMatchObject({ in: { kind: "none" }, out: { kind: "fade" } });
  });

  it("keeps keyframe values within the document's limits", () => {
    let doc = sampleVideo();
    doc = run(doc, addKeyframe(doc, "r1", { id: "k1", timeMs: 99_999, scaleX: 500, opacity: 3, rotation: Number.NaN }));
    expect(doc.video!.layers.r1!.keyframes).toEqual([{ id: "k1", timeMs: 3000, scaleX: 100, opacity: 1 }]);
  });

  it("treats keyframes as layout, so a template's locks refuse them", () => {
    const base = sampleVideo();
    const doc: Doc = { ...base, nodes: { ...base.nodes, r1: { ...base.nodes.r1!, lock: "content-only" } } };
    const add = addKeyframe(doc, "r1", { id: "k1", timeMs: 0, x: 10 })!;
    expect(checkPolicy(doc, add, "design")).toMatchObject({ ok: false, reason: LAYOUT_LOCKED });
    expect(checkPolicy(doc, add, "template").ok).toBe(true);
    expect(checkPolicy(doc, setLayerTiming(doc, "r1", { startMs: 500, endMs: null })!, "design").ok).toBe(true);
  });

  it("measures when a music track is heard", () => {
    let doc = sampleVideo();
    doc = run(doc, { type: "asset", id: "song", ref: { id: "song", kind: "audio", mime: "audio/mpeg", durationMs: 1200 } });
    const track = { id: "a1", assetId: "song", name: "Song", startMs: 500, trimStartMs: 200, trimEndMs: null, volume: 1, loop: false };
    expect(audioTrackSpan(doc, track)).toEqual({ startMs: 500, endMs: 1500 });
    expect(audioTrackSpan(doc, { ...track, loop: true })).toEqual({ startMs: 500, endMs: 3000 });
  });
});
