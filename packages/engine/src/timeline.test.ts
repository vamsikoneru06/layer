import { createEmptyDoc, LIMITS, validateDoc, type Doc, type Scene } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "./commands";
import { EditorCore } from "./editor-core";
import { recordingContext } from "./recording-ctx";
import { frame, rect, text } from "./test-docs";
import {
  addScene,
  clipHeld,
  clipSettings,
  clipTime,
  clipTimeFor,
  clipVolume,
  DEFAULT_CLIP,
  duplicateScene,
  goToScene,
  insertStickerLayer,
  locate,
  moveScene,
  removeScene,
  renderFrame,
  sceneClipFrames,
  sceneClips,
  sceneStarts,
  sceneView,
  setClipSettings,
  timelineDuration,
  timelineMedia,
  transitionAt,
  updateScene,
  fitSceneToClips,
} from "./timeline";

const run = (doc: Doc, cmd: Command | null): Doc => {
  expect(cmd).not.toBeNull();
  return applyCommand(doc, cmd!).doc;
};

const valid = (doc: Doc) => {
  const r = validateDoc(doc);
  expect(r.ok ? [] : r.issues).toEqual([]);
  return doc;
};

/** A vertical video with three scenes: "a" (a rect, edited), "b" (a clip), "c" (text on blue). */
function threeScenes(): Doc {
  let doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
  doc = run(doc, { type: "insert", nodes: [rect("r1", { x: 100, y: 100 })], parent: null, index: 0 });
  doc = run(doc, addScene(doc, "b"));
  doc = run(doc, { type: "asset", id: "clip", ref: { id: "clip", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 5000 } });
  doc = run(doc, { type: "insert", nodes: [{ ...frame("f1", { x: 540, y: 960 }, 1080, 1920), placeholder: false, content: { assetId: "clip", offsetX: 0, offsetY: 0, scale: 1 } }], parent: null, index: 0 });
  doc = run(doc, addScene(doc, "c"));
  doc = run(doc, { type: "artboard", patch: { background: { type: "solid", color: "#0000FF" } } });
  doc = run(doc, { type: "insert", nodes: [text("t1", { x: 540, y: 960 })], parent: null, index: 0 });
  return valid(run(doc, goToScene(doc, 0)));
}

const scene = (patch: Partial<Scene>): Scene => ({ id: "s", name: "S", durationMs: 2000, root: [], background: null, enter: { kind: "none" }, exit: { kind: "none" }, ...patch });

describe("timeline timing", () => {
  const video = { current: 0, layers: {}, scenes: [scene({ id: "a", durationMs: 1000 }), scene({ id: "b", durationMs: 2500 }), scene({ id: "c", durationMs: 500 })] };

  it("adds up scene lengths and start times", () => {
    expect(timelineDuration(video)).toBe(4000);
    expect(sceneStarts(video)).toEqual([0, 1000, 3500]);
  });

  it("finds the scene playing at a time, clamping to the video", () => {
    expect(locate(video, -5)).toEqual({ index: 0, local: 0 });
    expect(locate(video, 999)).toEqual({ index: 0, local: 999 });
    expect(locate(video, 1000)).toEqual({ index: 1, local: 0 });
    expect(locate(video, 3600)).toEqual({ index: 2, local: 100 });
    expect(locate(video, 99_999)).toEqual({ index: 2, local: 500 });
  });
});

describe("clipTime", () => {
  it("plays a clip from the scene's start and loops it when the scene is longer", () => {
    expect(clipTime(0, 2000)).toBe(0);
    expect(clipTime(1500, 2000)).toBe(1.5);
    expect(clipTime(2500, 2000)).toBe(0.5);
    expect(clipTime(-10, 2000)).toBe(0);
    expect(clipTime(100, 0)).toBe(0);
  });
});

describe("transitionAt", () => {
  it("fades in from and out to black", () => {
    const s = scene({ enter: { kind: "fade", durationMs: 400 }, exit: { kind: "fade", durationMs: 1000 } });
    expect(transitionAt(s, 0).alpha).toBe(0);
    expect(transitionAt(s, 200).alpha).toBeCloseTo(0.5);
    expect(transitionAt(s, 400)).toEqual({ alpha: 1, dx: 0, dy: 0 });
    expect(transitionAt(s, 1000)).toEqual({ alpha: 1, dx: 0, dy: 0 });
    expect(transitionAt(s, 1500).alpha).toBeCloseTo(0.5);
    expect(transitionAt(s, 2000).alpha).toBe(0);
  });

  it("slides in from the far edge and out towards the named one", () => {
    const s = scene({ enter: { kind: "slide", direction: "left", durationMs: 500 }, exit: { kind: "slide", direction: "down", durationMs: 500 } });
    expect(transitionAt(s, 0)).toEqual({ alpha: 1, dx: 1, dy: 0 });
    expect(transitionAt(s, 250).dx).toBeCloseTo(0.5);
    expect(transitionAt(s, 500)).toEqual({ alpha: 1, dx: 0, dy: 0 });
    expect(transitionAt(s, 1750).dy).toBeCloseTo(0.5);
    expect(transitionAt(s, 2000)).toEqual({ alpha: 1, dx: 0, dy: 1 });
  });
});

describe("switching scenes", () => {
  it("moves the target scene's layers and background into the document and keeps the rest", () => {
    const doc = threeScenes();
    expect(doc.root).toEqual(["r1"]);
    const atC = valid(run(doc, goToScene(doc, 2)));
    expect(atC.root).toEqual(["t1"]);
    expect(atC.artboard.background).toEqual({ type: "solid", color: "#0000FF" });
    expect(atC.video!.current).toBe(2);
    expect(atC.video!.scenes[0]).toMatchObject({ root: ["r1"], background: { type: "solid", color: "#FFFFFF" } });
    expect(atC.video!.scenes[2]).toMatchObject({ root: [], background: null });
  });

  it("is one undo step, and a no-op for the current scene or a still design", () => {
    const doc = threeScenes();
    const { inverse } = applyCommand(doc, goToScene(doc, 1)!);
    expect(applyCommand(applyCommand(doc, goToScene(doc, 1)!).doc, inverse).doc).toEqual(doc);
    expect(goToScene(doc, 0)).toBeNull();
    expect(goToScene(createEmptyDoc({ id: "s", kind: "design", title: "Still", format: "ig-post" }), 0)).toBeNull();
  });

  it("only lets the edited scene's layers be selected", () => {
    const core = new EditorCore(threeScenes());
    core.select(["r1", "t1", "f1"]);
    expect(core.getState().selection).toEqual(["r1"]);
    core.dispatch(goToScene(core.doc, 2)!);
    expect(core.getState().selection).toEqual([]);
  });

  it("views any scene as a still document", () => {
    const doc = threeScenes();
    expect(sceneView(doc, 0)).toBe(doc);
    const b = sceneView(doc, 1);
    expect(b.root).toEqual(["f1"]);
    expect(sceneView(doc, 1)).toBe(b);
    expect(sceneClips(doc, 1)).toEqual(["clip"]);
    expect(sceneClips(doc, 0)).toEqual([]);
    expect(timelineMedia(doc)).toEqual(["clip"]);
  });
});

describe("fitSceneToClips", () => {
  const clip = (durationMs: number) => ({ id: "c", kind: "video" as const, mime: "video/mp4" as const, width: 1080, height: 1920, durationMs });
  it("lengthens the scene being edited to the longest clip, and never shortens it", () => {
    const doc = threeScenes();
    const longer = valid(run(doc, fitSceneToClips(doc, [clip(4000), clip(9000)])));
    expect(longer.video!.scenes[0]!.durationMs).toBe(9000);
    expect(fitSceneToClips(longer, [clip(5000)])).toBeNull();
  });

  it("shortens to the clip only when asked to fit exactly", () => {
    const doc = threeScenes();
    expect(fitSceneToClips(doc, [clip(600)])).toBeNull();
    expect(run(doc, fitSceneToClips(doc, [clip(600)], { exact: true })).video!.scenes[0]!.durationMs).toBe(600);
    expect(run(doc, fitSceneToClips(doc, [clip(100)], { exact: true })).video!.scenes[0]!.durationMs).toBe(LIMITS.sceneMsMin);
  });

  it("ignores photos, and stays inside the scene limit", () => {
    const doc = threeScenes();
    expect(fitSceneToClips(doc, [{ id: "p", kind: "photo", mime: "image/jpeg", width: 10, height: 10 }])).toBeNull();
    expect(run(doc, fitSceneToClips(doc, [clip(LIMITS.sceneMsMax + 5000)])).video!.scenes[0]!.durationMs).toBe(LIMITS.sceneMsMax);
  });
});

describe("editing the scene list", () => {
  it("adds an empty scene after the current one and opens it", () => {
    const doc = threeScenes();
    const next = valid(run(doc, addScene(doc, "new")));
    expect(next.video!.scenes.map((s) => s.id)).toEqual(["scene-1", "new", "b", "c"]);
    expect(next.video!.current).toBe(1);
    expect(next.root).toEqual([]);
    expect(next.video!.scenes[0]!.root).toEqual(["r1"]);
  });

  it("duplicates the current scene's layers under new ids", () => {
    let doc = threeScenes();
    doc = run(doc, goToScene(doc, 2));
    doc = run(doc, updateScene(doc, 2, { enter: { kind: "fade", durationMs: 300 } }));
    const next = valid(run(doc, duplicateScene(doc, "copy")));
    expect(next.video!.scenes.map((s) => s.id)).toEqual(["scene-1", "b", "c", "copy"]);
    expect(next.video!.current).toBe(3);
    expect(next.video!.scenes[3]).toMatchObject({ name: "Scene 3 copy", enter: { kind: "fade", durationMs: 300 } });
    expect(next.root).toHaveLength(1);
    expect(next.root[0]).not.toBe("t1");
    expect(next.nodes[next.root[0]!]).toMatchObject({ type: "text", content: "Hello" });
    expect(next.artboard.background).toEqual({ type: "solid", color: "#0000FF" });
  });

  it("removes a scene and its layers, and undo restores both", () => {
    const doc = threeScenes();
    const cmd = removeScene(doc, 1)!;
    const { doc: next, inverse } = applyCommand(doc, cmd);
    valid(next);
    expect(next.video!.scenes.map((s) => s.id)).toEqual(["scene-1", "c"]);
    expect(next.nodes.f1).toBeUndefined();
    expect(next.root).toEqual(["r1"]);
    expect(applyCommand(next, inverse).doc).toEqual(doc);

    const first = valid(run(doc, removeScene(doc, 0)));
    expect(first.video!.scenes.map((s) => s.id)).toEqual(["b", "c"]);
    expect(first.video!.current).toBe(0);
    expect(first.root).toEqual(["f1"]);
    expect(first.nodes.r1).toBeUndefined();
  });

  it("never removes the last scene", () => {
    const doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
    expect(removeScene(doc, 0)).toBeNull();
  });

  it("reorders scenes and keeps editing the same one", () => {
    const doc = threeScenes();
    const next = valid(run(doc, moveScene(doc, 0, 2)));
    expect(next.video!.scenes.map((s) => s.id)).toEqual(["b", "c", "scene-1"]);
    expect(next.video!.current).toBe(2);
    expect(next.root).toEqual(["r1"]);
    expect(moveScene(doc, 1, 1)).toBeNull();
    expect(moveScene(doc, 1, 3)).toBeNull();
  });

  it("clamps lengths and shortens transitions that no longer fit", () => {
    const doc = threeScenes();
    const long = valid(run(doc, updateScene(doc, 0, { durationMs: 1_000_000 })));
    expect(long.video!.scenes[0]!.durationMs).toBe(60_000);

    const faded = run(doc, updateScene(doc, 0, { enter: { kind: "fade", durationMs: 2000 }, exit: { kind: "fade", durationMs: 2000 } }));
    expect(faded.video!.scenes[0]).toMatchObject({ enter: { durationMs: 2000 }, exit: { durationMs: 1000 } });
    const shorter = valid(run(faded, updateScene(faded, 0, { durationMs: 1500 })));
    expect(shorter.video!.scenes[0]).toMatchObject({ durationMs: 1500, enter: { kind: "fade", durationMs: 1500 }, exit: { kind: "none" } });

    const exitFirst = valid(run(doc, updateScene(doc, 0, { exit: { kind: "slide", direction: "up", durationMs: 2900 } })));
    expect(exitFirst.video!.scenes[0]).toMatchObject({ exit: { durationMs: 2900 }, enter: { kind: "none" } });
    expect(valid(run(doc, updateScene(doc, 2, { name: "x".repeat(200) }))).video!.scenes[2]!.name).toHaveLength(80);
  });
});

describe("renderFrame", () => {
  const opts = { measure: () => 10, image: () => "loading" as const, dpr: 1 };

  it("paints black, then the scene playing, faded by its transition", () => {
    let doc = threeScenes();
    doc = run(doc, updateScene(doc, 2, { enter: { kind: "fade", durationMs: 1000 } }));
    const rec = recordingContext();
    renderFrame(rec.ctx, doc, 6000 + 500, [1, 0, 0, 1, 0, 0], opts);
    const fills = rec.calls.filter((c) => c.op === "set:fillStyle").map((c) => c.args[0]);
    expect(fills[0]).toBe("#000000");
    expect(fills).toContain("#0000FF");
    const alphas = rec.calls.filter((c) => c.op === "set:globalAlpha").map((c) => c.args[0] as number);
    expect(alphas.some((a) => Math.abs(a - 0.5) < 1e-9)).toBe(true);
  });

  it("blends a dissolve with the neighbouring scene instead of black", () => {
    let doc = threeScenes();
    const fadeRec = recordingContext();
    const faded = run(doc, updateScene(doc, 2, { enter: { kind: "fade", durationMs: 1000 } }));
    renderFrame(fadeRec.ctx, faded, 6000 + 500, [1, 0, 0, 1, 0, 0], opts);
    expect(fadeRec.calls.filter((c) => c.op === "set:fillStyle").map((c) => c.args[0])).not.toContain("#FFFFFF");

    doc = run(doc, updateScene(doc, 2, { enter: { kind: "dissolve", durationMs: 1000 } }));
    const rec = recordingContext();
    renderFrame(rec.ctx, doc, 6000 + 500, [1, 0, 0, 1, 0, 0], opts);
    const fills = rec.calls.filter((c) => c.op === "set:fillStyle").map((c) => c.args[0]);
    // Scene "b" (white) is drawn first, then scene "c" (blue) on top of it.
    expect(fills.indexOf("#FFFFFF")).toBeGreaterThan(0);
    expect(fills.indexOf("#0000FF")).toBeGreaterThan(fills.indexOf("#FFFFFF"));
  });

  it("offsets a sliding scene by its share of the artboard", () => {
    let doc = threeScenes();
    doc = run(doc, updateScene(doc, 0, { enter: { kind: "slide", direction: "up", durationMs: 1000 } }));
    const rec = recordingContext();
    renderFrame(rec.ctx, doc, 0, [1, 0, 0, 1, 0, 0], opts);
    const transforms = rec.calls.filter((c) => c.op === "setTransform").map((c) => c.args);
    expect(transforms).toContainEqual([1, 0, 0, 1, 0, 1920]);
  });
});

describe("clipTimeFor", () => {
  const settings = (patch: Partial<typeof DEFAULT_CLIP>) => ({ ...DEFAULT_CLIP, ...patch });

  it("uses the whole clip at normal speed by default", () => {
    expect(clipTimeFor(DEFAULT_CLIP, 2500, 2000)).toBe(0.5);
    expect(clipHeld(DEFAULT_CLIP, 99_000, 2000)).toBe(false);
  });

  it("starts at the trim start and loops inside the trimmed window", () => {
    const s = settings({ trimStartMs: 1000, trimEndMs: 3000 });
    expect(clipTimeFor(s, 0, 5000)).toBe(1);
    expect(clipTimeFor(s, 1500, 5000)).toBe(2.5);
    expect(clipTimeFor(s, 2500, 5000)).toBe(1.5);
  });

  it("advances the media at the playback speed", () => {
    const s = settings({ speed: 2 });
    expect(clipTimeFor(s, 1000, 4000)).toBe(2);
    expect(clipTimeFor(s, 2500, 4000)).toBe(1);
  });

  it("holds the last frame of the window without loop, and reports when it has", () => {
    const s = settings({ trimStartMs: 500, trimEndMs: 1500, loop: false });
    expect(clipTimeFor(s, 400, 5000)).toBe(0.9);
    expect(clipHeld(s, 900, 5000)).toBe(false);
    expect(clipHeld(s, 1000, 5000)).toBe(true);
    expect(clipTimeFor(s, 5000, 5000)).toBe(1.5);
  });

  it("stays on the trim start for an empty window", () => {
    expect(clipTimeFor(settings({ trimStartMs: 2000 }), 500, 2000)).toBe(2);
  });
});

describe("clip settings", () => {
  /** Three scenes with the clip frame "f1" in scene 2, made the scene being edited. */
  const clipDoc = (): Doc => {
    const base = threeScenes();
    return run(base, goToScene(base, 1));
  };

  it("reads the defaults for a frame with no settings", () => {
    expect(clipSettings(clipDoc(), "f1")).toEqual(DEFAULT_CLIP);
  });

  it("finds the clip frames of a scene", () => {
    const doc = threeScenes();
    expect(sceneClipFrames(doc, 1)).toEqual([{ frameId: "f1", assetId: "clip" }]);
    expect(sceneClipFrames(doc, 0)).toEqual([]);
  });

  it("changes trim, speed and loop of a clip and undoes cleanly", () => {
    const doc = clipDoc();
    const cmd = setClipSettings(doc, "f1", { trimStartMs: 1000, trimEndMs: 3000, speed: 1.5, loop: false });
    const { doc: next, inverse } = applyCommand(doc, cmd!);
    valid(next);
    expect(clipSettings(next, "f1")).toEqual({ trimStartMs: 1000, trimEndMs: 3000, speed: 1.5, loop: false });
    expect(applyCommand(next, inverse).doc).toEqual(doc);
  });

  it("keeps the frame's animation when the clip changes", () => {
    const doc = clipDoc();
    const animation = { in: { kind: "fade" as const, durationMs: 300, delayMs: 0 }, out: { kind: "none" as const, durationMs: 0, delayMs: 0 } };
    const withAnimation = run(doc, { type: "timeline", video: { ...doc.video!, layers: { f1: { animation, clip: null } } }, root: doc.root, background: doc.artboard.background });
    const next = valid(run(withAnimation, setClipSettings(withAnimation, "f1", { speed: 2 })));
    expect(next.video!.layers.f1).toEqual({ animation, clip: { ...DEFAULT_CLIP, speed: 2 } });
  });

  it("stores a clip's volume only when it isn't full, clamped to 0..1", () => {
    const doc = clipDoc();
    const quiet = valid(run(doc, setClipSettings(doc, "f1", { volume: 0.4 })));
    expect(clipSettings(quiet, "f1").volume).toBe(0.4);
    expect(clipVolume(clipSettings(doc, "f1"))).toBe(1);
    const muted = valid(run(doc, setClipSettings(doc, "f1", { volume: -2 })));
    expect(clipSettings(muted, "f1").volume).toBe(0);
    const back = valid(run(quiet, setClipSettings(quiet, "f1", { volume: 1 })));
    expect(back.video!.layers.f1!.clip).not.toHaveProperty("volume");
    expect(setClipSettings(doc, "f1", { volume: 1 })).toBeNull();
  });

  it("clamps speed to the limits", () => {
    const doc = clipDoc();
    expect(clipSettings(run(doc, setClipSettings(doc, "f1", { speed: 10 })), "f1").speed).toBe(LIMITS.clipSpeedMax);
    expect(clipSettings(run(doc, setClipSettings(doc, "f1", { speed: 0.01 })), "f1").speed).toBe(LIMITS.clipSpeedMin);
  });

  it("keeps trims inside the clip and at least 100 ms apart", () => {
    const doc = clipDoc();
    const start = clipSettings(run(doc, setClipSettings(doc, "f1", { trimStartMs: 9000 })), "f1");
    expect(start.trimStartMs).toBe(5000);

    const end = clipSettings(run(doc, setClipSettings(doc, "f1", { trimStartMs: 1000, trimEndMs: 1050 })), "f1");
    expect(end).toMatchObject({ trimStartMs: 1000, trimEndMs: 1101 });

    // An end past the clip's length means "to the end", stored as null.
    expect(clipSettings(run(doc, setClipSettings(doc, "f1", { trimStartMs: 1000, trimEndMs: 99_999 })), "f1").trimEndMs).toBeNull();
  });

  it("is null when nothing would change, or the frame is not a clip", () => {
    const doc = clipDoc();
    expect(setClipSettings(doc, "f1", { loop: true, speed: 1 })).toBeNull();
    expect(setClipSettings(doc, "t1", { speed: 2 })).toBeNull();
    expect(setClipSettings(doc, "nope", { speed: 2 })).toBeNull();
    expect(setClipSettings(createEmptyDoc({ id: "s", kind: "design", title: "Still", format: "ig-post" }), "f1", { speed: 2 })).toBeNull();
  });

  it("gives a duplicated scene's clip the same settings under its new id", () => {
    let doc = clipDoc();
    doc = run(doc, setClipSettings(doc, "f1", { speed: 2 }));
    const next = valid(run(doc, duplicateScene(doc, "copy")));
    const copyFrame = next.root.find((id) => next.nodes[id]?.type === "frame")!;
    expect(copyFrame).not.toBe("f1");
    expect(clipSettings(next, copyFrame)).toMatchObject({ speed: 2 });
    expect(clipSettings(next, "f1")).toMatchObject({ speed: 2 });
  });
});

describe("insertStickerLayer", () => {
  const ref = { id: "a571c4e0-0000-4000-8000-000000000001", kind: "sticker" as const, mime: "image/svg+xml" as const, width: 200, height: 100 };

  it("adds a sticker at the centre, a fifth of the page wide, and selects it", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d", kind: "design", title: "Post", format: "ig-post" }));
    expect(insertStickerLayer(core, ref, "Arrow")).toBe(true);
    const node = core.doc.nodes[core.getState().selection[0] ?? ""];
    expect(node).toMatchObject({ type: "sticker", width: 238, height: 119, transform: { x: 540, y: 540 } });
    valid(core.doc);
  });

  it("covers the whole page for an overlay", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d", kind: "design", title: "Reel", format: "video-vertical" }));
    insertStickerLayer(core, ref, "Border", { cover: true });
    expect(core.doc.nodes[core.getState().selection[0] ?? ""]).toMatchObject({ width: 1080, height: 1920, transform: { x: 540, y: 960 } });
  });
});
