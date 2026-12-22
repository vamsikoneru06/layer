import { describe, expect, it } from "vitest";
import { createEmptyDoc, type ShapeNode } from "@vash/schema";
import { EditorCore } from "./editor-core";
import {
  analyzeTimelinePacing,
  estimateAudioLoudnessHealth,
  exportCaptionsTranscript,
  exportSceneScriptNotesMarkdown,
  planAutoExitFades,
  planBatchTransitionSpeed,
  planBounceKeyframes,
  planCloneLayerMotion,
  planDominoCascade,
  planFixCaptionTimingAndMinDur,
  planGenerateBeatMarkers,
  planKenBurnsAllFrames,
  planMasterOutroAudioFade,
  planParallaxDepthStagger,
  planPingPongKeyframes,
  planPresetMotionPath,
  planSequenceAudioEndToEnd,
  planSfxAtSceneCuts,
  planSnapDelaysToMarkers,
  planThinKeyframes,
  planTransformCaptionCase,
  sampleCubicBezier,
  setAnimationEaseAll,
  stripCaptionFillerWords,
} from "./index";

describe("Batch 300 Domains 7-8 (Motion Choreography & Audio/Captions Studio)", () => {
  it("choreographs motion cascades, paths, bounce keyframes, Ken Burns, and pacing analysis", () => {
    expect(sampleCubicBezier(0.25, 0.1, 0.25, 1, 0)).toBe(0);
    expect(sampleCubicBezier(0.25, 0.1, 0.25, 1, 1)).toBe(1);
    expect(sampleCubicBezier(0.25, 0.1, 0.25, 1, 0.5)).toBeGreaterThan(0.5);

    const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Video", format: "video-vertical" });
    const core = new EditorCore(doc);
    const s1: ShapeNode = {
      id: "n1", type: "shape", name: "Card 1", transform: { x: 400, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 300, height: 300, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 12 }, fill: { type: "solid", color: "#111111" }, stroke: null,
    };
    const s2: ShapeNode = { ...s1, id: "n2", name: "Card 2", width: 140, height: 140, transform: { x: 400, y: 800, rotation: 0, scaleX: 1, scaleY: 1 } };
    core.dispatch({ type: "insert", nodes: [s1, s2], parent: null, index: 0 });

    const depthPlan = planParallaxDepthStagger(core.doc, ["n1", "n2"]);
    expect(depthPlan.ok).toBe(true);
    if (depthPlan.ok) core.dispatch(depthPlan.command);

    expect(planAutoExitFades(core.doc, 300).ok).toBe(true);
    const cascade = planDominoCascade(core.doc, ["n1", "n2"], 100, "slide-up");
    expect(cascade.ok).toBe(true);
    if (cascade.ok) core.dispatch(cascade.command);
    expect(setAnimationEaseAll(core.doc, "ease-in-out").ok).toBe(true);

    const bounce = planBounceKeyframes(core.doc, ["n1"], 50, 900);
    expect(bounce.ok).toBe(true);
    if (bounce.ok) core.dispatch(bounce.command);

    const pingpong = planPingPongKeyframes(core.doc, "n1");
    expect(pingpong.ok).toBe(true);
    if (pingpong.ok) core.dispatch(pingpong.command);

    expect(planThinKeyframes(core.doc, "n1", 200).ok).toBe(true);
    expect(planCloneLayerMotion(core.doc, ["n1", "n2"]).ok).toBe(true);
    expect(planPresetMotionPath(core.doc, ["n1"], "orbit").ok).toBe(true);
    expect(planBatchTransitionSpeed(core.doc, 400).ok).toBe(true);

    // Add frame & verify Ken Burns
    expect(planKenBurnsAllFrames(core.doc).ok).toBe(false);
    const pacing = analyzeTimelinePacing(core.doc);
    expect(pacing.totalMs).toBeGreaterThan(0);
  });

  it("generates BPM beat markers, cut SFX, sequences audio, and cleans/exports captions", () => {
    const doc = createEmptyDoc({ id: "v2", kind: "design", title: "Reel", format: "video-vertical" });
    doc.video!.scenes.push({
      id: "sc-2",
      name: "Second Beat",
      durationMs: 2500,
      root: [],
      background: { type: "solid", color: "#FFFFFF" },
      enter: { kind: "fade", durationMs: 300 },
      exit: { kind: "none" },
      notes: "Mention product pricing clearly.",
    });
    doc.video!.audio = [
      { id: "a1", assetId: "aud-1", name: "Intro VO", startMs: 0, trimStartMs: 0, trimEndMs: 2000, volume: 0.9, loop: false },
      { id: "a2", assetId: "aud-2", name: "BGM Bed", startMs: 0, trimStartMs: 0, trimEndMs: 3000, volume: 0.7, loop: true },
    ];
    doc.video!.captions = {
      style: {
        font: { family: "Inter", weight: 700, style: "normal" },
        size: 48,
        color: "#FFFFFF",
        highlight: null,
        background: "#111111",
        outline: null,
        shadow: true,
        uppercase: false,
        position: "bottom",
        margin: 0.08,
        maxWords: 5,
      },
      cues: [
        { id: "c1", startMs: 0, endMs: 400, text: "um welcome to the studio" },
        { id: "c2", startMs: 350, endMs: 1200, text: "uh lets check this out" },
      ],
    };

    const core = new EditorCore(doc);
    const beatPlan = planGenerateBeatMarkers(core.doc, 120);
    expect(beatPlan.ok).toBe(true);
    if (beatPlan.ok) core.dispatch(beatPlan.command);

    expect(planSnapDelaysToMarkers(core.doc, ["any"]).ok).toBe(true);
    expect(planSfxAtSceneCuts(core.doc, "whoosh").ok).toBe(true);
    expect(planSequenceAudioEndToEnd(core.doc, 100).ok).toBe(true);
    expect(planMasterOutroAudioFade(core.doc, 1200).ok).toBe(true);

    const health = estimateAudioLoudnessHealth(core.doc);
    expect(health.unmutedTracks).toBe(2);
    expect(health.warning).toBeTruthy();

    expect(stripCaptionFillerWords(core.doc).ok).toBe(true);
    expect(planFixCaptionTimingAndMinDur(core.doc, 800).ok).toBe(true);
    expect(planTransformCaptionCase(core.doc, "title").ok).toBe(true);
    expect(exportCaptionsTranscript(core.doc, "markdown")).toContain("welcome");
    expect(exportSceneScriptNotesMarkdown(core.doc)).toContain("Mention product pricing");
  });
});
