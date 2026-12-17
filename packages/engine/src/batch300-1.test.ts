import { describe, expect, it } from "vitest";
import { createEmptyDoc, type FrameNode, type ShapeNode, type TextNode } from "@vash/schema";
import { EditorCore } from "./editor-core";
import {
  arcWedgePath,
  archWindowPath,
  auditPhotoAspectDistortion,
  beautifyFractions,
  bestInkOnBackground,
  bracePath,
  buildColorSpecimenDoc,
  buildSmoothGradientStops,
  cloudPath,
  crestShieldPath,
  dividerPath,
  EDITORIAL_DUOTONES,
  ELEVATION_LEVELS,
  formatHookVariant,
  generate603010Palette,
  insertCalloutWithLeader,
  insertDraftWatermark,
  insertEditorialStack,
  insertHoneycombGrid,
  insertIsometricCube,
  insertPhotoGalleryStrip,
  insertPhyllotaxisDots,
  insertPullQuoteBlock,
  insertVector300Shape,
  METALLIC_CONIC_PRESETS,
  mirrorGradientStops,
  mixHexColors,
  morphPathsNormalized,
  planConsolidateSimilarColors,
  planFlattenGradientFill,
  planHandDrawnJitter,
  planMergeTextNodes,
  planQuantizeGradientAngles,
  planResetAllFrameFilters,
  planScaleHierarchy,
  planShiftDocTemperature,
  planSlicePhotoGrid,
  planSplitParagraphs,
  planSwapFillStroke,
  planSyncFiltersFromKey,
  planTightenDisplayTracking,
  planWrapWithPaddingBox,
  PRO_LOOK_PATCHES,
  recommendLineHeightForScript,
  reticlePath,
  rgbToHsv,
  scoreRgbaSharpness,
  smoothStarPath,
  textReadabilityReport,
  ticketStubPath,
  toGrayscaleHex,
  transformDevCase,
  vector300Path,
} from "./index";

describe("Batch 300 Domains 1-4 (Vector, Typography, Color, Photo Lab)", () => {
  it("builds normalized unit-box vector 300 paths and inserts vector compositions", () => {
    const paths = [
      smoothStarPath(6, 0.45),
      crestShieldPath("classic"),
      reticlePath(),
      bracePath("curly"),
      dividerPath("wave"),
      arcWedgePath(-120, 120),
      ticketStubPath(),
      cloudPath(),
      archWindowPath(),
      vector300Path("shield"),
    ];
    for (const d of paths) {
      expect(d.length).toBeGreaterThan(8);
      const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      expect(nums.length).toBeGreaterThan(0);
      for (const n of nums) {
        expect(n).toBeGreaterThanOrEqual(-0.2);
        expect(n).toBeLessThanOrEqual(1.2);
      }
    }

    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "ig-post" }));
    expect(insertVector300Shape(core, "smooth-star")).toBe(true);
    expect(insertIsometricCube(core)).toBe(true);
    expect(insertHoneycombGrid(core, 3, 2)).toBe(true);
    expect(insertPhyllotaxisDots(core, 16)).toBe(true);
    expect(insertCalloutWithLeader(core, "Callout")).toBe(true);
    expect(core.doc.root.length).toBeGreaterThanOrEqual(5);

    const firstShapeId = core.doc.root[0]!;
    const jitter = planHandDrawnJitter(core.doc, [firstShapeId], 0.02, "template");
    expect(jitter.ok).toBe(true);
    const wrapped = planWrapWithPaddingBox(core.doc, [firstShapeId], 16, "template");
    expect(wrapped.ok).toBe(true);
    const morphed = morphPathsNormalized("M 0 0 L 1 0 L 1 1 Z", "M 0.2 0.2 L 0.8 0.2 L 0.8 0.8 Z", 0.5);
    expect(morphed).toContain("M ");
  });

  it("handles developer text cases, editorial stacks, splitting/merging, and hooks", () => {
    expect(transformDevCase("Hello World Test", "snake")).toBe("hello_world_test");
    expect(transformDevCase("Hello World Test", "kebab")).toBe("hello-world-test");
    expect(transformDevCase("hello world test", "camel")).toBe("helloWorldTest");
    expect(transformDevCase("Hello World", "constant")).toBe("HELLO_WORLD");
    expect(transformDevCase("abcd", "alternating")).toBe("aBcD");
    expect(beautifyFractions("Add 1/2 cup and 3/4 tsp")).toContain("½");
    expect(textReadabilityReport("Short sentence. Another short one.").grade).toBe("Easy");
    expect(recommendLineHeightForScript("Hello world")).toBeGreaterThan(1);
    expect(formatHookVariant("Design Systems", "how-to")).toContain("Design Systems");

    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "ig-post" }));
    expect(insertEditorialStack(core)).toBe(true);
    expect(insertPullQuoteBlock(core)).toBe(true);
    expect(insertDraftWatermark(core)).toBe(true);

    const textIds = core.doc.root.filter((id) => core.doc.nodes[id]?.type === "text");
    expect(textIds.length).toBeGreaterThanOrEqual(3);

    const firstText = core.doc.nodes[textIds[0]!] as TextNode;
    core.dispatch({ type: "update", id: firstText.id, patch: { content: "Para one\n\nPara two" } });
    const split = planSplitParagraphs(core.doc, [firstText.id], 12, "template");
    expect(split.ok).toBe(true);

    const merged = planMergeTextNodes(core.doc, textIds.slice(0, 2), "template");
    expect(merged.ok).toBe(true);

    const scaled = planScaleHierarchy(core.doc, textIds.slice(0, 3), 18, "template");
    expect(scaled.ok).toBe(true);

    const tightened = planTightenDisplayTracking(core.doc, [firstText.id], "template");
    expect(tightened.ok).toBe(true);
  });

  it("computes color science helpers, palettes, gradients, specimen docs, and swaps", () => {
    expect(rgbToHsv(255, 0, 0).h).toBe(0);
    expect(mixHexColors("#000000", "#ffffff", 0.5).toLowerCase()).toBe("#808080");
    expect(toGrayscaleHex("#ff0000")).toMatch(/^#/);
    expect(bestInkOnBackground("#111111").toLowerCase()).toBe("#ffffff");
    const pal = generate603010Palette("#0066CC", false);
    expect(pal.primary60).toMatch(/^#/);
    expect(pal.accent10).toBe("#0066CC");

    const stops = buildSmoothGradientStops("#000000", "#ffffff");
    expect(stops.length).toBeGreaterThanOrEqual(3);
    expect(mirrorGradientStops(stops).length).toBeGreaterThan(stops.length);
    expect(METALLIC_CONIC_PRESETS.length).toBeGreaterThanOrEqual(3);

    const specimen = buildColorSpecimenDoc(["#111111", "#666666", "#eeeeee"]);
    expect(specimen.root.length).toBeGreaterThan(3);

    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "ig-post" }));
    const s1: ShapeNode = {
      id: "s1",
      type: "shape",
      name: "S1",
      visible: true,
      lock: "free",
      opacity: 1,
      width: 120,
      height: 120,
      transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color: "#111111" },
      stroke: { color: "#ff0000", width: 4 },
    };
    const s2: ShapeNode = {
      ...s1,
      id: "s2",
      transform: { x: 400, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      fill: { type: "linear", angle: 37, stops: [{ offset: 0, color: "#121212" }, { offset: 1, color: "#fefefe" }] },
    };
    core.dispatch({ type: "insert", nodes: [s1, s2], parent: null, index: 0 });

    expect(planSwapFillStroke(core.doc, ["s1"], "template").ok).toBe(true);
    expect(planQuantizeGradientAngles(core.doc, ["s2"], "template").ok).toBe(true);
    expect(planFlattenGradientFill(core.doc, ["s2"], "template").ok).toBe(true);
    expect(planConsolidateSimilarColors(core.doc, 10, "template").ok).toBe(true);
    expect(planShiftDocTemperature(core.doc, 15, "template").ok).toBe(true);
  });

  it("handles photo lab strips, grid slicing, sharpness scoring, looks, and aspect audits", () => {
    expect(ELEVATION_LEVELS.length).toBeGreaterThanOrEqual(4);
    expect(EDITORIAL_DUOTONES.length).toBeGreaterThanOrEqual(4);
    expect(Object.keys(PRO_LOOK_PATCHES).length).toBeGreaterThanOrEqual(4);

    const buf = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      const v = ((i / 4) % 2) * 200;
      buf[i] = v;
      buf[i + 1] = v;
      buf[i + 2] = v;
      buf[i + 3] = 255;
    }
    expect(scoreRgbaSharpness(buf, 16, 16)).toBeGreaterThan(0);

    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "ig-post" }));
    expect(insertPhotoGalleryStrip(core, 3, 12)).toBe(true);
    const frameIds = core.doc.root.filter((id) => core.doc.nodes[id]?.type === "frame");
    expect(frameIds.length).toBe(3);

    const f0 = core.doc.nodes[frameIds[0]!] as FrameNode;
    core.dispatch({
      type: "update",
      id: f0.id,
      patch: {
        content: { assetId: "asset-1", offsetX: 0, offsetY: 0, scale: 1 },
        filters: { ...f0.filters, contrast: 25 },
      },
    });
    expect(planSyncFiltersFromKey(core.doc, frameIds, "template").ok).toBe(true);
    expect(planResetAllFrameFilters(core.doc, "template").ok).toBe(true);
    expect(planSlicePhotoGrid(core.doc, [f0.id], 2, 2, 8, "template").ok).toBe(true);
    expect(Array.isArray(auditPhotoAspectDistortion(core.doc))).toBe(true);
  });
});
