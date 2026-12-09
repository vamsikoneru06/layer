import { createEmptyDoc, validateDoc, type VisualAssetRef, type Doc, type LayerAnimation } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { animateView, cameraContent, setAnimation, setCamera, textReveal } from "./animation";
import { applyCommand, type Command } from "./commands";
import { recordingContext } from "./recording-ctx";
import { renderDoc } from "./render";
import { frame, group, text } from "./test-docs";
import { addScene, clipSettings, duplicateScene, goToScene, photosToScenes, setClipSettings, splitScene, trimSceneAt } from "./timeline";

const run = (doc: Doc, cmd: Command | null): Doc => {
  expect(cmd).not.toBeNull();
  return applyCommand(doc, cmd!).doc;
};
const valid = (doc: Doc) => {
  const r = validateDoc(doc);
  expect(r.ok ? [] : r.issues).toEqual([]);
  return doc;
};
const video = () => createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-landscape" });
const clipRef: VisualAssetRef = { id: "clip", kind: "video", mime: "video/mp4", width: 1920, height: 1080, durationMs: 8000 };
const photoRef = (id: string): VisualAssetRef => ({ id, kind: "photo", mime: "image/jpeg", width: 1600, height: 1200 });
const fade: LayerAnimation = { in: { kind: "fade", durationMs: 500, delayMs: 0 }, out: { kind: "slide-up", durationMs: 500, delayMs: 0 } };

/** A landscape video whose one 4 s scene holds a full-bleed clip frame "f1" and a text "t1". */
function withClip(): Doc {
  let doc = video();
  doc = run(doc, { type: "asset", id: "clip", ref: clipRef });
  doc = run(doc, { type: "insert", nodes: [{ ...frame("f1", { x: 960, y: 540 }, 1920, 1080), placeholder: false, content: { assetId: "clip", offsetX: 0, offsetY: 0, scale: 1 } }], parent: null, index: 0 });
  doc = run(doc, { type: "insert", nodes: [text("t1", { x: 960, y: 540 }, "Hello world", 600, 100)], parent: null, index: 1 });
  doc = run(doc, { type: "timeline", video: { ...doc.video!, scenes: [{ ...doc.video!.scenes[0]!, durationMs: 4000 }] }, root: doc.root, background: doc.artboard.background });
  return valid(doc);
}

describe("camera moves", () => {
  const box = { width: 1000, height: 1000 };
  const photo = { width: 2000, height: 1000 }; // twice as wide: 500 px of room each side at cover fit
  const at = { assetId: "p", offsetX: 0, offsetY: 0, scale: 1 };

  it("zooms in or out by the amount over the scene, easing at both ends", () => {
    expect(cameraContent({ kind: "zoom-in", amount: 0.2 }, 0, box, photo, at).scale).toBe(1);
    expect(cameraContent({ kind: "zoom-in", amount: 0.2 }, 1, box, photo, at).scale).toBeCloseTo(1.2, 9);
    expect(cameraContent({ kind: "zoom-in", amount: 0.2 }, 0.5, box, photo, at).scale).toBeCloseTo(1.1, 9);
    expect(cameraContent({ kind: "zoom-in", amount: 0.2 }, 0.1, box, photo, at).scale).toBeLessThan(1.02);
    expect(cameraContent({ kind: "zoom-out", amount: 0.2 }, 0, box, photo, at).scale).toBeCloseTo(1.2, 9);
    expect(cameraContent({ kind: "zoom-out", amount: 0.2 }, 1, box, photo, at).scale).toBeCloseTo(1, 9);
  });

  it("pans across the room it has, never showing an edge", () => {
    const start = cameraContent({ kind: "pan-left", amount: 0.1 }, 0, box, photo, at);
    const end = cameraContent({ kind: "pan-left", amount: 0.1 }, 1, box, photo, at);
    // At 1.1× the picture is 2200 px wide in a 1000 px frame: 600 px of room each side.
    expect(start).toMatchObject({ scale: 1.1, offsetY: 0 });
    expect(start.offsetX).toBeCloseTo(600, 6);
    expect(end.offsetX).toBeCloseTo(-600, 6);
    expect(cameraContent({ kind: "pan-right", amount: 0.1 }, 0, box, photo, at).offsetX).toBeCloseTo(-600, 6);
    // Vertically there is only the 10% zoom's room: 50 px each side.
    expect(cameraContent({ kind: "pan-up", amount: 0.1 }, 0, box, photo, at).offsetY).toBeCloseTo(50, 6);
    expect(cameraContent({ kind: "pan-down", amount: 0.1 }, 1, box, photo, at).offsetY).toBeCloseTo(50, 6);
  });

  it("pans around where the user placed the picture, within what's left", () => {
    const placed = cameraContent({ kind: "pan-left", amount: 0.1 }, 0, box, photo, { ...at, offsetX: 400 });
    expect(placed.offsetX).toBeCloseTo(600, 6); // 400 + the 200 px of room left on that side
  });

  it("is set, kept and removed with the frame's other settings", () => {
    let doc = withClip();
    doc = run(doc, setClipSettings(doc, "f1", { speed: 2 }));
    doc = run(doc, setAnimation(doc, "f1", fade));
    doc = valid(run(doc, setCamera(doc, "f1", { kind: "pan-up", amount: 0.3 })));
    expect(doc.video!.layers.f1).toEqual({ animation: fade, clip: { trimStartMs: 0, trimEndMs: null, speed: 2, loop: true }, camera: { kind: "pan-up", amount: 0.3 } });
    // Changing the clip or the animation keeps the camera.
    doc = run(doc, setClipSettings(doc, "f1", { loop: false }));
    doc = run(doc, setAnimation(doc, "f1", null));
    expect(doc.video!.layers.f1!.camera).toEqual({ kind: "pan-up", amount: 0.3 });
    // Amounts are kept inside the limits.
    expect(run(doc, setCamera(doc, "f1", { kind: "zoom-in", amount: 3 })).video!.layers.f1!.camera!.amount).toBe(0.5);
    doc = run(doc, setCamera(doc, "f1", null));
    expect(doc.video!.layers.f1).toEqual({ animation: null, clip: { trimStartMs: 0, trimEndMs: null, speed: 2, loop: false } });
    expect(setCamera(doc, "f1", null)).toBeNull();
    expect(setCamera(doc, "t1", { kind: "zoom-in", amount: 0.2 })).toBeNull();
  });

  it("moves the frame's picture when the scene plays, nested frames included", () => {
    let doc = withClip();
    doc = run(doc, setCamera(doc, "f1", { kind: "zoom-in", amount: 0.2 }));
    const mid = animateView(doc, doc.video!.layers, 2000, 4000);
    expect(mid.nodes.f1).toMatchObject({ type: "frame", content: { scale: 1.1 } });
    expect(doc.nodes.f1).toMatchObject({ content: { scale: 1 } }); // the document itself is untouched
  });
});

describe("typewriter text", () => {
  const typing: LayerAnimation = { in: { kind: "typewriter", durationMs: 1000, delayMs: 0 }, out: { kind: "typewriter", durationMs: 1000, delayMs: 0 } };

  it("reveals text over the in motion and takes it back over the out motion", () => {
    let doc = withClip();
    doc = valid(run(doc, setAnimation(doc, "t1", typing)));
    const layers = doc.video!.layers;
    expect(textReveal(doc, layers, 0, 4000)).toEqual({ t1: 0 });
    expect(textReveal(doc, layers, 500, 4000)).toEqual({ t1: 0.5 });
    expect(textReveal(doc, layers, 2000, 4000)).toEqual({ t1: 1 });
    expect(textReveal(doc, layers, 3500, 4000)).toEqual({ t1: 0.5 });
    // Other layers and other motions aren't listed.
    expect(textReveal(withClip(), {}, 500, 4000)).toBeNull();
  });

  it("draws the first letters over the full text's layout", () => {
    const doc = withClip();
    const rec = recordingContext();
    renderDoc(rec.ctx, doc, [1, 0, 0, 1, 0, 0], { measure: (s) => s.length * 10, image: () => "loading", dpr: 1, reveal: { t1: 5 / 11 } });
    const drawn = rec.calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(drawn).toEqual(["Hello"]);
    const none = recordingContext();
    renderDoc(none.ctx, doc, [1, 0, 0, 1, 0, 0], { measure: (s) => s.length * 10, image: () => "loading", dpr: 1, reveal: { t1: 0 } });
    expect(none.calls.some((c) => c.op === "fillText")).toBe(false);
  });
});

describe("splitScene", () => {
  it("cuts the scene at the playhead into two parts that add up to it", () => {
    let doc = withClip();
    doc = run(doc, setClipSettings(doc, "f1", { trimStartMs: 1000, speed: 2 }));
    doc = run(doc, setAnimation(doc, "t1", fade));
    doc = run(doc, { type: "timeline", video: { ...doc.video!, scenes: [{ ...doc.video!.scenes[0]!, name: "Intro", enter: { kind: "fade", durationMs: 300 }, exit: { kind: "fade", durationMs: 300 } }] }, root: doc.root, background: doc.artboard.background });
    const cut = valid(run(doc, splitScene(doc, 1500, "s2")));
    const [a, b] = cut.video!.scenes;
    expect(a).toMatchObject({ name: "Intro", durationMs: 1500, enter: { kind: "fade" }, exit: { kind: "none" } });
    expect(b).toMatchObject({ id: "s2", name: "Intro", durationMs: 2500, enter: { kind: "none" }, exit: { kind: "fade" } });
    expect(cut.video!.current).toBe(1);

    // The second part's clip starts where the first part left it: 1 s + 1.5 s at 2× = 4 s into the media.
    const copy = cut.root.find((id) => cut.nodes[id]?.type === "frame")!;
    expect(clipSettings(cut, copy)).toMatchObject({ trimStartMs: 4000, speed: 2 });
    expect(clipSettings(cut, "f1")).toMatchObject({ trimStartMs: 1000 });
    // The text keeps its in motion in the first part and its out motion in the second.
    const textCopy = cut.root.find((id) => cut.nodes[id]?.type === "text")!;
    expect(cut.video!.layers.t1!.animation).toMatchObject({ in: { kind: "fade" }, out: { kind: "none" } });
    expect(cut.video!.layers[textCopy]!.animation).toMatchObject({ in: { kind: "none" }, out: { kind: "slide-up" } });
  });

  it("is one undo step", () => {
    const doc = withClip();
    const cmd = splitScene(doc, 2000, "s2")!;
    const { doc: after, inverse } = applyCommand(doc, cmd);
    expect(after.video!.scenes).toHaveLength(2);
    expect(applyCommand(after, inverse).doc).toEqual(doc);
  });

  it("won't leave a part shorter than a scene can be", () => {
    const doc = withClip();
    expect(splitScene(doc, 100, "s2")).toBeNull();
    expect(splitScene(doc, 3950, "s2")).toBeNull();
  });
});

describe("duplicateScene", () => {
  it("copies the settings of layers inside groups too", () => {
    let doc = withClip();
    doc = run(doc, { type: "delete", id: "f1" });
    const inner = { ...frame("inner", { x: 0, y: 0 }, 400, 300), placeholder: false, content: { assetId: "clip", offsetX: 0, offsetY: 0, scale: 1 } };
    doc = run(doc, { type: "insert", nodes: [group("g", { x: 500, y: 500 }, ["inner"]), inner], parent: null, index: 0 });
    doc = run(doc, { type: "asset", id: "clip", ref: clipRef });
    doc = valid(run(doc, setClipSettings(doc, "inner", { speed: 0.5 })));
    const copied = valid(run(doc, duplicateScene(doc, "s2")));
    const g = copied.nodes[copied.root[0]!];
    expect(g?.type).toBe("group");
    const innerCopy = g?.type === "group" ? g.children[0]! : "";
    expect(innerCopy).not.toBe("inner");
    expect(clipSettings(copied, innerCopy).speed).toBe(0.5);
  });
});

describe("photosToScenes", () => {
  it("makes one full-bleed scene per photo, each with a camera move and fades", () => {
    const doc = video();
    const { command, count } = photosToScenes(doc, [photoRef("p1"), photoRef("p2"), photoRef("p3")], { sceneMs: 2500, fadeMs: 300 });
    expect(count).toBe(3);
    const made = valid(run(doc, command));
    // The empty first scene took the first photo.
    expect(made.video!.scenes).toHaveLength(3);
    for (const s of made.video!.scenes) expect(s).toMatchObject({ durationMs: 2500, enter: { kind: "fade", durationMs: 300 }, exit: { kind: "fade", durationMs: 300 } });
    const frames = Object.values(made.nodes).filter((n) => n.type === "frame");
    expect(frames).toHaveLength(3);
    for (const f of frames) expect(f).toMatchObject({ width: 1920, height: 1080, transform: { x: 960, y: 540 } });
    const cameras = frames.map((f) => made.video!.layers[f.id]!.camera!.kind);
    expect(new Set(cameras).size).toBe(3);
    expect(Object.keys(made.assets).sort()).toEqual(["p1", "p2", "p3"]);
  });

  it("adds after a scene that already has layers, and stops at the length limit", () => {
    let doc = withClip();
    doc = run(doc, addScene(doc, "b"));
    doc = run(doc, goToScene(doc, 0));
    const many = Array.from({ length: 40 }, (_, i) => photoRef(`p${i}`));
    const { command, count } = photosToScenes(doc, many, { sceneMs: 3000, fadeMs: 400 });
    const made = valid(run(doc, command));
    expect(count).toBeLessThan(40);
    expect(made.video!.scenes.length).toBe(2 + count);
    expect(made.video!.scenes[1]!.root.length + (made.video!.current === 1 ? made.root.length : 0)).toBeGreaterThan(0);
  });

  it("does nothing for a still design or no photos", () => {
    expect(photosToScenes(createEmptyDoc({ id: "d", kind: "design", title: "x", format: "ig-post" }), [photoRef("p")]).count).toBe(0);
    expect(photosToScenes(video(), []).command).toBeNull();
  });
});

describe("trimSceneAt", () => {
  it("drops the end of the scene after the playhead", () => {
    const doc = withClip();
    const cut = valid(run(doc, trimSceneAt(doc, 1500, "end")));
    expect(cut.video!.scenes[0]!.durationMs).toBe(1500);
    expect(clipSettings(cut, "f1").trimStartMs).toBe(0);
  });

  it("drops the start and moves the clip on, so the scene opens on the same frame", () => {
    let doc = withClip();
    doc = run(doc, setClipSettings(doc, "f1", { trimStartMs: 1000, speed: 2 }));
    const { doc: cut, inverse } = applyCommand(doc, trimSceneAt(doc, 1500, "start")!);
    valid(cut);
    expect(cut.video!.scenes[0]!.durationMs).toBe(doc.video!.scenes[0]!.durationMs - 1500);
    // 1 s + 1.5 s at 2x = 4 s into the media.
    expect(clipSettings(cut, "f1")).toMatchObject({ trimStartMs: 4000, speed: 2 });
    expect(applyCommand(cut, inverse).doc).toEqual(doc);
  });

  it("won't leave the scene shorter than a scene can be", () => {
    const doc = withClip();
    expect(trimSceneAt(doc, 100, "end")).toBeNull();
    expect(trimSceneAt(doc, doc.video!.scenes[0]!.durationMs - 100, "start")).toBeNull();
  });
});
