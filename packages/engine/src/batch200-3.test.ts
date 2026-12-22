import { createEmptyDoc, defaultFilters, type FrameNode, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  applyTransitionAllScenes,
  auditCaptionsTiming,
  buildContactSheetDoc,
  checkPaletteCvdSafety,
  EditorCore,
  exportCssDesignTokens,
  exportMarkersAsYouTubeChapters,
  extractBrandKitFromDoc,
  formatExportTemplate,
  insertChapterTitleScene,
  insertRoundedQrBlock,
  layerTreeStats,
  mergeAdjacentCaptions,
  nodeCssSnippet,
  optimizeSvgMarkup,
  addKeyframe,
  planAutoClipFrame,
  planBatchRenameLayers,
  planCrossfadeAudioTracks,
  planDirectionalStagger,
  planFixAllContrastIssues,
  planFlipLightDarkTheme,
  planLockByKind,
  planLoopAudioToEnd,
  planMixBalance,
  planMotionGhostTrail,
  planReverseKeyframes,
  planRippleShiftFromMs,
  planSnapScenesToMarkers,
  planSuggestMissingAltText,
  planTrimAudioAtPlayhead,
  previewDocWithTokens,
  printPreflightSummary,
  quantizeKeyframesToMs,
  replaceCaptionsText,
  scaleLayerKeyframes,
  shiftAllCaptionsMs,
  sliceDocToSelection,
  splitLongCaptions,
  swapArtboardOrientation,
  wcagColorMatrix,
} from "./index";

describe("Batch 200 (6-10): Motion, Audio, Print Export, Workflow & Creator Pro", () => {
  it("runs motion choreography, keyframe time-stretch/reverse/quantize, ghost trail & chapters", () => {
    const doc = createEmptyDoc({ id: "mp1", kind: "design", title: "Motion", format: "video-landscape" });
    const shape: ShapeNode = {
      id: "sh1", type: "shape", name: "Box", transform: { x: 400, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 120, height: 120, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 8 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
    };
    const shape2: ShapeNode = { ...shape, id: "sh2", name: "Box 2" };
    const core = new EditorCore(doc);
    core.dispatch({
      type: "batch",
      commands: [{ type: "insert", nodes: [shape], parent: null, index: 0 }, { type: "insert", nodes: [shape2], parent: null, index: 1 }],
    });

    const stag = planDirectionalStagger(core.doc, ["sh1", "sh2"], "reverse", 150);
    expect(stag).not.toBeNull();
    if (stag) core.dispatch(stag);
    expect(core.doc.video?.layers.sh1?.animation?.in.delayMs).toBe(150);

    const k1 = addKeyframe(core.doc, "sh1", { id: "k1", timeMs: 0, opacity: 0 });
    if (k1) core.dispatch(k1);
    const k2 = addKeyframe(core.doc, "sh1", { id: "k2", timeMs: 630, opacity: 1 });
    if (k2) core.dispatch(k2);
    const rev = planReverseKeyframes(core.doc, "sh1");
    if (rev) core.dispatch(rev);
    expect(core.doc.video?.layers.sh1?.keyframes?.[0]?.opacity).toBe(1);

    const sc = scaleLayerKeyframes(core.doc, "sh1", 0.5);
    if (sc) core.dispatch(sc);
    const qz = quantizeKeyframesToMs(core.doc, "sh1", 250);
    if (qz) core.dispatch(qz);

    const tr = applyTransitionAllScenes(core.doc, { kind: "fade", durationMs: 300 }, { kind: "fade", durationMs: 300 });
    expect(tr).not.toBeNull();
    expect(planMotionGhostTrail(core.doc, ["sh1"], "design").ok).toBe(true);
    expect(insertChapterTitleScene(core, "Intro", "Act I")).toBe(true);
    expect(core.doc.video?.scenes.length).toBe(2);
  });

  it("handles audio mixing, trimming, marker chapters & caption timing/cleaning", () => {
    const doc = createEmptyDoc({ id: "ap1", kind: "design", title: "Audio", format: "video-landscape" });
    doc.video!.audio = [
      { id: "a1", assetId: "as1", name: "Voice", startMs: 0, trimStartMs: 0, trimEndMs: 5000, volume: 0.8, loop: false, eqPreset: "voice-clarity" },
      { id: "a2", assetId: "as2", name: "Music", startMs: 2000, trimStartMs: 0, trimEndMs: 9000, volume: 0.9, loop: false },
    ];
    doc.video!.markers = [{ id: "m1", timeMs: 2000, label: "Beat 1" }];
    const core = new EditorCore(doc);

    const mix = planMixBalance(core.doc);
    if (mix) core.dispatch(mix);
    expect(core.doc.video!.audio![1]!.duck).toBe(true);
    expect(planLoopAudioToEnd(core.doc, "a2")).not.toBeNull();
    expect(planCrossfadeAudioTracks(core.doc, 600)).not.toBeNull();
    expect(planTrimAudioAtPlayhead(core.doc, "a1", 3200, "end")).not.toBeNull();
    expect(planRippleShiftFromMs(core.doc, 1000, 500, "design").ok).toBe(true);
    expect(exportMarkersAsYouTubeChapters(core.doc.video!.markers!)).toBe("00:02 Beat 1");
    expect(planSnapScenesToMarkers(core)).toBe(false); // 1 scene -> safe no-op

    const cues = [
      { id: "c1", startMs: 0, endMs: 1200, text: "This line is intentionally much longer than forty two characters for testing" },
      { id: "c2", startMs: 1300, endMs: 2000, text: "Short" },
      { id: "c3", startMs: 2100, endMs: 2800, text: "Follow up" },
    ];
    const audit = auditCaptionsTiming(cues);
    expect(audit.longCues).toBe(1);
    expect(splitLongCaptions(cues).length).toBeGreaterThan(3);
    expect(shiftAllCaptionsMs(cues, 500)[0]!.startMs).toBe(500);
    expect(mergeAdjacentCaptions(cues.slice(1), 200).length).toBe(1);
    expect(replaceCaptionsText(cues, "Short", "Brief")[1]!.text).toBe("Brief");
  });

  it("handles export utilities, print preflight, WCAG matrix & creator productivity helpers", () => {
    const doc = createEmptyDoc({ id: "ex1", kind: "design", title: "My Brand {{year}}", format: "ig-post" });
    const t: TextNode = {
      id: "t1", type: "text", name: "Headline", transform: { x: 540, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 600, height: 100, opacity: 1, visible: true, lock: "free", content: "Launch {{year}}",
      font: { family: "Space Grotesk", weight: 700, style: "normal" }, size: 42, color: "#E5E5EA",
      align: "center", lineHeight: 1.2, letterSpacing: 0, fit: "none", maxChars: null,
    };
    const f: FrameNode = {
      id: "f1", type: "frame", name: "Hero portrait", transform: { x: 540, y: 700, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 500, height: 400, opacity: 1, visible: true, lock: "free", shape: { kind: "rect", cornerRadius: 12 },
      placeholder: false, content: { assetId: "ph1", offsetX: 0, offsetY: 0, scale: 1 }, filters: defaultFilters(),
    };
    doc.assets.ph1 = { id: "ph1", kind: "photo", mime: "image/jpeg", width: 1000, height: 800 };
    const core = new EditorCore(doc);
    core.dispatch({
      type: "batch",
      commands: [{ type: "insert", nodes: [t], parent: null, index: 0 }, { type: "insert", nodes: [f], parent: null, index: 1 }],
    });

    const flipped = swapArtboardOrientation(createEmptyDoc({ id: "x", kind: "design", title: "Rect", format: "ig-portrait" }));
    expect(flipped.artboard).toMatchObject({ width: 1350, height: 1080 });
    expect(buildContactSheetDoc([doc]).root.length).toBe(2);
    expect(printPreflightSummary(core.doc).fonts).toContain("Space Grotesk");
    expect(wcagColorMatrix(["#1D1D1F", "#FFFFFF"])[0]!.aaa).toBe(true);
    expect(exportCssDesignTokens(["#1D1D1F"], ["Space Grotesk"])).toContain("--vash-color-1");
    expect(optimizeSvgMarkup('<svg>  <rect x="10.12345" />  </svg>')).toBe('<svg><rect x="10.12" /></svg>');
    expect(formatExportTemplate("{title}-{width}x{height}@{scale}x", { title: "Hero", width: 1080, height: 1350, scale: 2 })).toBe("hero-1080x1350@2x");
    expect(sliceDocToSelection(core.doc, ["t1"])?.root).toEqual(["t1"]);
    expect(checkPaletteCvdSafety(["#1D1D1F", "#FFFFFF"]).safe).toBe(true);
    expect(nodeCssSnippet(t)).toContain("font-size: 42px;");

    expect(layerTreeStats(core.doc).total).toBe(2);
    expect(planBatchRenameLayers(core.doc, ["t1", "f1"], { prefix: "Hero ", numbered: true }, "design").ok).toBe(true);
    expect(planLockByKind(core.doc, "frame", "locked", "design").ok).toBe(true);
    expect(planFixAllContrastIssues(core.doc, "design").ok).toBe(true);
    expect(planSuggestMissingAltText(core.doc, "design").ok).toBe(true);
    expect(planFlipLightDarkTheme(core.doc, "design").ok).toBe(true);
    expect(planAutoClipFrame(core.doc, ["t1", "f1"], "design").ok).toBe(true);
    expect((previewDocWithTokens(core.doc, { year: "2026" }).nodes.t1 as TextNode).content).toBe("Launch 2026");
    expect(extractBrandKitFromDoc(core.doc).headingFont).toBe("Space Grotesk");
    expect(insertRoundedQrBlock(core, "https://vash.example")).toBe(true);
  });
});
