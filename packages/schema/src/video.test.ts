import { describe, expect, it } from "vitest";
import { CATEGORIES, createEmptyDoc, defaultFilters, emptyScene, migrateDoc, parseDoc, validateDoc } from "./index";
import { sampleTemplate } from "./fixtures";
import type { Doc, FrameNode, TextNode } from "./types";

const text = (id: string): TextNode => ({
  id,
  type: "text",
  name: id,
  transform: { x: 540, y: 960, rotation: 0, scaleX: 1, scaleY: 1 },
  width: 800,
  height: 120,
  opacity: 1,
  visible: true,
  lock: "free",
  content: "Hello",
  font: { family: "Inter", weight: 400, style: "normal" },
  size: 64,
  color: "#000000",
  align: "center",
  lineHeight: 1.2,
  letterSpacing: 0,
  fit: "none",
  maxChars: null,
});

const clipFrame = (id: string, assetId: string): FrameNode => ({
  id,
  type: "frame",
  name: id,
  transform: { x: 540, y: 960, rotation: 0, scaleX: 1, scaleY: 1 },
  width: 1080,
  height: 1920,
  opacity: 1,
  visible: true,
  lock: "free",
  shape: { kind: "rect", cornerRadius: 0 },
  content: { assetId, offsetX: 0, offsetY: 0, scale: 1 },
  filters: defaultFilters(),
  placeholder: false,
});

/** Two scenes: the first is being edited (layers in root), the second holds a clip. */
function sampleVideo(): Doc {
  const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Reel", format: "video-vertical" });
  return {
    ...doc,
    root: ["t1"],
    nodes: { t1: text("t1"), f1: clipFrame("f1", "clip1") },
    assets: { clip1: { id: "clip1", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 4000 } },
    video: {
      current: 0,
      scenes: [
        { ...emptyScene("s1", "Intro"), background: null, enter: { kind: "fade", durationMs: 500 } },
        { ...emptyScene("s2", "Clip", 4000), root: ["f1"], exit: { kind: "slide", direction: "left", durationMs: 400 } },
      ],
      layers: {
        t1: { animation: { in: { kind: "slide-up", durationMs: 600, delayMs: 200 }, out: { kind: "none", durationMs: 0, delayMs: 0 } }, clip: null },
        f1: { animation: null, clip: { trimStartMs: 500, trimEndMs: 3500, speed: 1.5, loop: true } },
      },
    },
  };
}

const issuesOf = (doc: unknown) => {
  const r = validateDoc(doc);
  return r.ok ? [] : r.issues;
};

function mutate(fn: (doc: any) => void): Doc {
  const doc = structuredClone(sampleVideo());
  fn(doc);
  return doc;
}

describe("video designs", () => {
  it("creates video formats as a one-scene timeline", () => {
    const doc = createEmptyDoc({ id: "d", kind: "design", title: "Untitled", format: "video-landscape" });
    expect(doc.artboard).toMatchObject({ width: 1920, height: 1080 });
    expect(doc.video).toEqual({ current: 0, scenes: [{ id: "scene-1", name: "Scene 1", durationMs: 3000, root: [], background: null, enter: { kind: "none" }, exit: { kind: "none" } }], layers: {} });
    expect(validateDoc(doc).ok).toBe(true);
  });

  it("keeps still designs still", () => {
    expect(createEmptyDoc({ id: "d", kind: "design", title: "Untitled", format: "ig-post" }).video).toBeNull();
  });

  it("accepts scenes with layers, clips and transitions", () => {
    expect(issuesOf(sampleVideo())).toEqual([]);
  });

  it("requires every layer to belong to exactly one scene", () => {
    expect(issuesOf(mutate((d) => (d.video.scenes[1].root = [])))).toContainEqual({ path: "nodes.f1", message: "is not reachable from root" });
    expect(issuesOf(mutate((d) => (d.video.scenes[1].root = ["f1", "t1"])))).toContainEqual({ path: "video.scenes.1.root.1", message: "node 't1' is already placed under 'root'" });
    expect(issuesOf(mutate((d) => d.video.scenes[1].root.push("ghost")))).toContainEqual({ path: "video.scenes.1.root.1", message: "references missing node 'ghost'" });
  });

  it("keeps the edited scene's layers and background in the document itself", () => {
    expect(issuesOf(mutate((d) => (d.video.scenes[0].root = ["t1"])))).toContainEqual({
      path: "video.scenes.0.root",
      message: "must be empty for the scene being edited (its layers are in root)",
    });
    expect(issuesOf(mutate((d) => (d.video.scenes[0].background = { type: "solid", color: "#000000" })))).toContainEqual({
      path: "video.scenes.0.background",
      message: "must be null for the scene being edited",
    });
    expect(issuesOf(mutate((d) => (d.video.scenes[1].background = null)))).toContainEqual({ path: "video.scenes.1.background", message: "is required" });
    expect(issuesOf(mutate((d) => (d.video.current = 2)))).toContainEqual({ path: "video.current", message: "must be between 0 and 1" });
  });

  it("enforces scene, transition and total length limits", () => {
    const issues = issuesOf(
      mutate((d) => {
        d.video.scenes[0].durationMs = 100;
        d.video.scenes[1].enter = { kind: "fade", durationMs: 5000 };
        d.video.scenes[1].exit = { kind: "slide", direction: "sideways", durationMs: 400 };
      }),
    );
    expect(issues).toContainEqual({ path: "video.scenes.0.durationMs", message: "must be between 500 and 60000" });
    expect(issues).toContainEqual({ path: "video.scenes.1.enter.durationMs", message: "must be between 100 and 3000" });
    expect(issues).toContainEqual({ path: "video.scenes.1.exit.direction", message: "must be one of: left, right, up, down" });

    const crowded = mutate((d) => {
      d.video.scenes[0].enter = { kind: "fade", durationMs: 2000 };
      d.video.scenes[0].exit = { kind: "fade", durationMs: 1500 };
    });
    expect(issuesOf(crowded)).toContainEqual({
      path: "video.scenes.0",
      message: "transitions must fit within the scene",
    });

    const long = mutate((d) => {
      d.video.scenes = Array.from({ length: 4 }, (_, i) => ({ ...emptyScene(`s${i}`, `S${i}`, 50_000), background: i === 0 ? null : { type: "solid", color: "#FFFFFF" } }));
      d.video.scenes[1].root = ["f1"];
    });
    expect(issuesOf(long)).toContainEqual({ path: "video.scenes", message: "the video must be at most 180 seconds long" });
  });

  it("checks clip assets and only lets frames hold clips in videos", () => {
    expect(issuesOf(mutate((d) => (d.assets.clip1.mime = "video/quicktime")))).toContainEqual({ path: "assets.clip1.mime", message: "must be one of: video/mp4, video/webm" });
    expect(issuesOf(mutate((d) => delete d.assets.clip1.durationMs))).toContainEqual({ path: "assets.clip1.durationMs", message: "is required" });
    expect(issuesOf(mutate((d) => (d.assets.clip1.durationMs = 600_000)))).toContainEqual({ path: "assets.clip1.durationMs", message: "must be between 1 and 60000" });

    const still = { ...sampleTemplate(), kind: "design", root: ["photo1", "heading", "f1"], nodes: { ...sampleTemplate().nodes, f1: clipFrame("f1", "clip1") }, assets: { ...sampleTemplate().assets, clip1: sampleVideo().assets.clip1 } };
    expect(issuesOf(still)).toContainEqual({ path: "nodes.f1.content.assetId", message: "asset 'clip1' must be a photo" });
  });

  it("accepts a loop motion and rejects an unknown one", () => {
    expect(issuesOf(mutate((d) => (d.video.layers.t1.animation.loop = "pulse")))).toEqual([]);
    expect(issuesOf(mutate((d) => (d.video.layers.t1.animation.loop = "orbit")))).toContainEqual({ path: "video.layers.t1.animation.loop", message: "must be one of: pulse, float, spin, wiggle, swing, heartbeat" });
  });

  it("checks layer animations and clip settings", () => {
    const issues = issuesOf(
      mutate((d) => {
        d.video.layers.t1.animation.in.kind = "spin";
        d.video.layers.t1.animation.out.durationMs = 9000;
        d.video.layers.f1.clip.speed = 10;
        d.video.layers.f1.clip.trimEndMs = 400;
        d.video.layers["bad id!"] = { animation: null, clip: null };
      }),
    );
    expect(issues).toContainEqual({ path: "video.layers.t1.animation.in.kind", message: "must be one of: none, fade, slide-up, slide-down, slide-left, slide-right, zoom-in, zoom-out, pop, typewriter, blur, flip, bounce, wipe" });
    expect(issues).toContainEqual({ path: "video.layers.t1.animation.out.durationMs", message: "must be between 0 and 5000" });
    expect(issues).toContainEqual({ path: "video.layers.f1.clip.speed", message: "must be between 0.25 and 4" });
    expect(issues).toContainEqual({ path: "video.layers.f1.clip.trimEndMs", message: "must be after trimStartMs" });
    expect(issues.some((i) => i.path === "video.layers.bad id!")).toBe(true);
    // A deleted layer's leftover settings don't make the document invalid.
    expect(issuesOf(mutate((d) => (d.video.layers.gone = { animation: null, clip: null })))).toEqual([]);
  });

  it("checks clip volume, which is optional", () => {
    expect(issuesOf(mutate((d) => (d.video.layers.f1.clip.volume = 0.5)))).toEqual([]);
    expect(issuesOf(mutate((d) => (d.video.layers.f1.clip.volume = 1.5))).length).toBeGreaterThan(0);
    expect(issuesOf(mutate((d) => (d.video.layers.f1.clip.volume = "loud"))).length).toBeGreaterThan(0);
  });

  it("checks camera moves, which are optional", () => {
    expect(issuesOf(mutate((d) => (d.video.layers.f1.camera = { kind: "pan-left", amount: 0.2 })))).toEqual([]);
    expect(issuesOf(mutate((d) => (d.video.layers.f1.camera = null)))).toEqual([]);
    const issues = issuesOf(mutate((d) => (d.video.layers.f1.camera = { kind: "spin", amount: 2 })));
    expect(issues).toContainEqual({ path: "video.layers.f1.camera.kind", message: "must be one of: zoom-in, zoom-out, pan-left, pan-right, pan-up, pan-down" });
    expect(issues).toContainEqual({ path: "video.layers.f1.camera.amount", message: "must be between 0.05 and 0.5" });
    expect(issuesOf(mutate((d) => (d.video.layers.t1.animation.in.kind = "typewriter")))).toEqual([]);
  });

  it("allows video templates", () => {
    expect(issuesOf({ ...sampleVideo(), kind: "template" })).toEqual([]);
  });

  it("migrates version 2 documents to still designs", () => {
    const { video: _video, ...v2 } = { ...sampleTemplate(), schemaVersion: 2 };
    const migrated = migrateDoc(v2);
    expect(migrated).toEqual({ ok: true, doc: { ...v2, schemaVersion: 3, video: null }, migrated: true });
    expect(parseDoc(v2).ok).toBe(true);
  });

  it("lists 33 template categories, each once", () => {
    expect(CATEGORIES).toHaveLength(33);
    expect(new Set(CATEGORIES).size).toBe(33);
  });

  it("validates layer timing, keyframes, easing, reversed and frozen clips, and the new transitions and effects", () => {
    const doc = mutate((d) => {
      d.video.scenes[0].enter = { kind: "wipe", direction: "left", durationMs: 400 };
      d.video.scenes[0].exit = { kind: "zoom", direction: "in", durationMs: 400 };
      d.video.scenes[1].enter = { kind: "dissolve", durationMs: 500 };
      d.video.scenes[1].exit = { kind: "blur", durationMs: 400 };
      d.video.layers.t1.animation.in.easing = "spring";
      d.video.layers.t1.timing = { startMs: 200, endMs: 2500 };
      d.video.layers.t1.keyframes = [
        { id: "kf1", timeMs: 200, x: 540, opacity: 0.5, easing: "ease-in-out" },
        { id: "kf2", timeMs: 1200, x: 640, opacity: 1 },
      ];
      d.video.layers.f1.clip.reversed = true;
      d.video.layers.f1.clip.freezeAtMs = 1000;
      d.video.fx = { t1: { kind: "chromakey", intensity: 0.6, secondary: 0.2, color: "#00FF00" } };
    });
    expect(issuesOf(doc)).toEqual([]);

    expect(issuesOf(mutate((d) => {
      d.video.layers.t1.timing = { startMs: 2000, endMs: 1000 };
    }))).toContainEqual({ path: "video.layers.t1.timing.endMs", message: "must be after startMs" });
    expect(issuesOf(mutate((d) => {
      d.video.scenes[0].enter = { kind: "zoom", direction: "left", durationMs: 400 };
    }))).toContainEqual(expect.objectContaining({ path: "video.scenes.0.enter.direction" }));
  });
});
