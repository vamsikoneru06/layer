import { createEmptyDoc, defaultFilters, emptyScene, validateDoc, type Doc, type FrameNode, type Node, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  addMarker,
  animateView,
  ANIMATION_PRESETS,
  audioTimeFor,
  auditDesign,
  EditorCore,
  motionAt,
  planStaggerAnimation,
  removeMarker,
  setLayerTiming,
  trackVolumeAt,
} from "./index";

function makeRect(id: string, x = 200, y = 200): ShapeNode {
  return {
    id,
    type: "shape",
    name: id,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 120,
    height: 120,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 0 },
    fill: { type: "solid", color: "#222222" },
    stroke: null,
  };
}

function makeText(id: string, color: string, size = 18, x = 200, y = 200): TextNode {
  return {
    id,
    type: "text",
    name: id,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 300,
    height: 60,
    opacity: 1,
    visible: true,
    lock: "free",
    content: "Sample",
    font: { family: "Inter", weight: 400, style: "normal" },
    size,
    color,
    align: "left",
    lineHeight: 1.2,
    letterSpacing: 0,
    fit: "none",
    maxChars: null,
  };
}

function makeVideoDoc(nodes: Node[]): Doc {
  const base = createEmptyDoc({ id: "v1", kind: "design", title: "Video", format: "video-landscape" });
  for (const n of nodes) base.nodes[n.id] = n;
  base.root = nodes.map((n) => n.id);
  const s = { ...emptyScene("s1", "Scene 1", 4000), background: null };
  base.video = {
    scenes: [s],
    current: 0,
    layers: {},
    markers: [],
    audio: [],
  };
  return base;
}

describe("Batch 4: Video Timeline, Audio, Animation & Pro Workflow", () => {
  it("staggers selected layers and respects easing curves & layer visibility windows", () => {
    const a = makeRect("a", 150, 200);
    const b = makeRect("b", 350, 200);
    const doc = makeVideoDoc([a, b]);
    const core = new EditorCore(doc);

    const staggerCmd = planStaggerAnimation(core.doc, ["a", "b"], 200);
    expect(staggerCmd).not.toBeNull();
    if (staggerCmd) expect(core.dispatch(staggerCmd)).toBe(true);
    expect(core.doc.video!.layers.a!.animation!.in.delayMs).toBe(0);
    expect(core.doc.video!.layers.b!.animation!.in.delayMs).toBe(200);

    const timeCmd = setLayerTiming(core.doc, "a", { startMs: 500, endMs: 2500 });
    expect(timeCmd).not.toBeNull();
    if (timeCmd) expect(core.dispatch(timeCmd)).toBe(true);

    const beforeWindow = animateView(core.doc, core.doc.video!.layers, 200, 4000);
    expect(beforeWindow.nodes.a!.visible).toBe(false);
    const insideWindow = animateView(core.doc, core.doc.video!.layers, 1500, 4000);
    expect(insideWindow.nodes.a!.opacity).toBe(1);

    const m = motionAt({ in: { kind: "fade", durationMs: 1000, delayMs: 0, easing: "linear" }, out: { kind: "none", durationMs: 0, delayMs: 0 } }, 500, 4000);
    expect(m.alpha).toBeCloseTo(0.5, 4);
    expect(ANIMATION_PRESETS.some((p) => p.name === "Punch")).toBe(true);
  });

  it("applies audio fade-in, fade-out, mute, and playback speed", () => {
    const doc = makeVideoDoc([]);
    doc.assets.aud1 = { id: "aud1", kind: "audio", mime: "audio/mpeg", durationMs: 10_000 };
    const track = {
      id: "tr1",
      assetId: "aud1",
      name: "BGM",
      startMs: 1000,
      trimStartMs: 0,
      trimEndMs: null,
      volume: 1,
      loop: false,
      fadeInMs: 1000,
      fadeOutMs: 1000,
      speed: 2,
      muted: false,
    };
    doc.video!.audio = [track];
    expect(validateDoc(doc)).toEqual({ ok: true, doc: expect.any(Object) });

    // At t=1500ms, played=500ms * speed 2 -> 1.0s into file, volume fade-in 500/1000 = 0.5
    expect(audioTimeFor(track, 1500, 10_000)).toBeCloseTo(1.0, 4);
    expect(trackVolumeAt(doc, track, 1500)).toBeCloseTo(0.5, 2);

    // Total playback duration = 10_000 / 2 = 5000ms (ends at 6000ms). At t=5500ms -> remaining 500ms -> fadeOut 0.5
    expect(trackVolumeAt(doc, track, 5500)).toBeCloseTo(0.5, 2);

    // Muted track is silent and skipped
    const muted = { ...track, muted: true };
    expect(audioTimeFor(muted, 1500, 10_000)).toBeNull();
    expect(trackVolumeAt(doc, muted, 1500)).toBe(0);
  });

  it("adds and removes scene markers and validates timeline", () => {
    const doc = makeVideoDoc([]);
    const core = new EditorCore(doc);
    const addCmd = addMarker(core.doc, 1200, "Chorus");
    expect(addCmd).not.toBeNull();
    if (addCmd) expect(core.dispatch(addCmd)).toBe(true);
    expect(core.doc.video!.markers).toHaveLength(1);
    expect(validateDoc(core.doc)).toEqual({ ok: true, doc: expect.any(Object) });

    const markerId = core.doc.video!.markers![0]!.id;
    const remCmd = removeMarker(core.doc, markerId);
    expect(remCmd).not.toBeNull();
    if (remCmd) expect(core.dispatch(remCmd)).toBe(true);
    expect(core.doc.video!.markers).toHaveLength(0);
  });

  it("audits contrast, tiny text, empty photo slots, missing alt text, and off-canvas layers", () => {
    const doc = createEmptyDoc({ id: "a1", kind: "design", title: "Audit", format: "custom", size: { width: 800, height: 600 } });
    const badContrast = makeText("t1", "#E5E5E5", 8, 200, 200);
    const offscreen = makeRect("r1", 2000, 200);
    const emptySlot: FrameNode = {
      id: "f1",
      type: "frame",
      name: "Hero",
      transform: { x: 400, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 200,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 0 },
      content: null,
      filters: defaultFilters(),
      placeholder: true,
    };
    doc.nodes = { t1: badContrast, r1: offscreen, f1: emptySlot };
    doc.root = ["t1", "r1", "f1"];

    const issues = auditDesign(doc);
    expect(issues.some((i) => i.id === "contrast:t1" && i.fixColor)).toBe(true);
    expect(issues.some((i) => i.id === "small-text:t1")).toBe(true);
    expect(issues.some((i) => i.id === "offcanvas:r1")).toBe(true);
    expect(issues.some((i) => i.id === "empty-frame:f1")).toBe(true);
  });
});
