import { createEmptyDoc, validateDoc, type FrameNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  addAudioTrack,
  addBeatMarkers,
  applyAutoAnimateMatch,
  applyCinemaGrade,
  EditorCore,
  exportCaptionsSrt,
  exportCaptionsVtt,
  insertCountdownScenes,
  insertLowerThird,
  insertProgressBar,
  insertSplitScreen,
  parseSrtOrVtt,
  planKineticPreset,
  planRippleDeleteScene,
  retimeVideo,
  sceneLayerBars,
  splitAudioTrack,
  timelineDuration,
} from "./index";

describe("Batch D: Video studio, motion, beat markers, SRT/VTT & audio splitting", () => {
  it("inserts lower-thirds, progress bars, split screens & countdowns cleanly", () => {
    const doc = createEmptyDoc({ id: "d-vid", kind: "design", title: "Video", format: "video-landscape" });
    const core = new EditorCore(doc);

    expect(insertLowerThird(core, "Alex Rivera", "Product Lead")).toBe(true);
    expect(insertProgressBar(core)).toBe(true);
    expect(insertSplitScreen(core, "pip")).toBe(true);
    expect(insertCountdownScenes(core, 3)).toBe(true);
    expect(core.doc.video?.scenes.length).toBe(4);
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);

    // Layer bars map visibility windows cleanly
    const bars = sceneLayerBars(core.doc);
    expect(bars.length).toBe(core.doc.root.length);
  });

  it("retimes video, adds beat markers, splits audio tracks, and applies cinema grades", () => {
    const doc = createEmptyDoc({ id: "d-vid2", kind: "design", title: "Audio", format: "video-landscape" });
    const f: FrameNode = {
      id: "f1",
      type: "frame",
      name: "Clip frame",
      transform: { x: 960, y: 540, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 1920,
      height: 1080,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 0 },
      content: null,
      filters: { preset: null, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, vignette: 0, grain: 0, blur: 0, sharpen: 0 },
      placeholder: true,
    };
    doc.nodes.f1 = f;
    doc.root = ["f1"];

    const core = new EditorCore(doc);
    const beatCmd = addBeatMarkers(core.doc, 120);
    expect(beatCmd).not.toBeNull();
    if (beatCmd) core.dispatch(beatCmd);
    expect(core.doc.video?.markers?.length).toBeGreaterThan(2);

    const added = addAudioTrack(core.doc, { id: "aud1", kind: "audio", mime: "audio/mpeg", durationMs: 10_000 }, { name: "Bed" });
    expect(added).not.toBeNull();
    if (added) {
      core.dispatch(added.command);
      const splitCmd = splitAudioTrack(core.doc, added.id, 1500);
      expect(splitCmd).not.toBeNull();
      if (splitCmd) core.dispatch(splitCmd);
      expect(core.doc.video?.audio?.length).toBe(2);
    }

    const gradeCmd = applyCinemaGrade(core.doc, "teal-orange");
    expect(gradeCmd).not.toBeNull();
    if (gradeCmd) core.dispatch(gradeCmd);

    const baseDur = timelineDuration(core.doc.video!);
    const retimeCmd = retimeVideo(core.doc, 1.5);
    expect(retimeCmd).not.toBeNull();
    if (retimeCmd) core.dispatch(retimeCmd);
    expect(timelineDuration(core.doc.video!)).toBeGreaterThan(baseDur);
  });

  it("imports/exports SRT & VTT captions, kinetic presets, auto-animate & ripple delete", () => {
    const srt = "1\n00:00:00,200 --> 00:00:01,500\nHello world!\n\n2\n00:00:01,600 --> 00:00:03,000\nSecond caption line\n";
    const cues = parseSrtOrVtt(srt);
    expect(cues.length).toBe(2);
    expect(exportCaptionsSrt(cues)).toContain("00:00:00,200 --> 00:00:01,500");
    expect(exportCaptionsVtt(cues)).toContain("WEBVTT");

    const doc = createEmptyDoc({ id: "d-vid3", kind: "design", title: "Motion", format: "video-landscape" });
    const t: TextNode = {
      id: "t1", type: "text", name: "Title", transform: { x: 400, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 500, height: 80, opacity: 1, visible: true, lock: "free", content: "Hello",
      font: { family: "Inter", weight: 700, style: "normal" }, size: 48, color: "#1D1D1F",
      align: "center", lineHeight: 1.2, letterSpacing: 0, fit: "none", maxChars: null,
    };
    doc.nodes.t1 = t;
    doc.root = ["t1"];
    // Second scene with moved Title
    doc.nodes.t2 = { ...t, id: "t2", transform: { ...t.transform, x: 900, y: 400 } };
    doc.video!.scenes.push({ id: "s2", name: "Scene 2", durationMs: 2500, root: ["t2"], background: { type: "solid", color: "#FFFFFF" }, enter: { kind: "none" }, exit: { kind: "none" } });
    // Activate scene 2 cleanly: move current scene 1's root into scene[0].root and put scene 2 in doc.root
    doc.video!.scenes[0]!.root = ["t1"];
    doc.video!.scenes[0]!.background = { type: "solid", color: "#FFFFFF" };
    doc.video!.scenes[1]!.root = [];
    doc.video!.scenes[1]!.background = null;
    doc.video!.current = 1;
    doc.root = ["t2"];

    const core = new EditorCore(doc);
    const kin = planKineticPreset(core.doc, "t2", "bounce-in");
    expect(kin).not.toBeNull();
    const morph = applyAutoAnimateMatch(core.doc);
    expect(morph).not.toBeNull();
    const rip = planRippleDeleteScene(core.doc, 0);
    expect(rip).not.toBeNull();
  });
});
