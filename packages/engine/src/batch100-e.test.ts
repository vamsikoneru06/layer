import { createEmptyDoc, defaultFilters, type FrameNode, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  auditDesign,
  computeTopAlignedCrop,
  EditorCore,
  exportDocHtmlCss,
  findUnusedAssets,
  insertPosterComposition,
  isOutOfCmykGamut,
  planPurgeUnusedAssets,
  planSelectiveStylePaste,
  styleOf,
} from "./index";

describe("Batch E: workspace studio, purge, poster starters, selective style & gamut audit", () => {
  it("finds and purges unused assets cleanly via undoable batch", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "Purge", format: "custom", size: { width: 800, height: 800 } }));
    core.dispatch({
      type: "asset",
      id: "unused-1",
      ref: { id: "unused-1", kind: "photo", mime: "image/png", width: 100, height: 100 },
    });
    core.dispatch({
      type: "asset",
      id: "used-1",
      ref: { id: "used-1", kind: "photo", mime: "image/png", width: 400, height: 400 },
    });
    const frame: FrameNode = {
      id: "f1",
      type: "frame",
      name: "Photo",
      transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 200,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 0 },
      placeholder: false,
      content: { assetId: "used-1", offsetX: 0, offsetY: 0, scale: 1 },
      filters: defaultFilters(),
    };
    core.dispatch({ type: "insert", nodes: [frame], parent: null, index: 0 });

    expect(findUnusedAssets(core.doc)).toEqual(["unused-1"]);
    const plan = planPurgeUnusedAssets(core.doc, "design");
    expect(plan.ok).toBe(true);
    if (plan.ok) core.dispatch(plan.command);
    expect(findUnusedAssets(core.doc)).toEqual([]);
    expect(core.doc.assets["used-1"]).toBeDefined();
    core.undo();
    expect(findUnusedAssets(core.doc)).toEqual(["unused-1"]);
  });

  it("inserts curated poster starter compositions and exports HTML/CSS", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d2", kind: "design", title: "Poster", format: "custom", size: { width: 1080, height: 1350 } }));
    expect(insertPosterComposition(core, "swiss-grid")).toBe(true);
    expect(core.doc.root.length).toBe(3);

    const html = exportDocHtmlCss(core.doc);
    expect(html).toContain("DESIGN<br/>SYSTEMS 26");
    expect(html).toContain("position: relative;");
  });

  it("supports selective fill-only and effects-only style paste", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d3", kind: "design", title: "Style", format: "custom", size: { width: 800, height: 800 } }));
    const s1: ShapeNode = {
      id: "s1",
      type: "shape",
      name: "Source",
      transform: { x: 100, y: 100, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100,
      height: 100,
      opacity: 0.6,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color: "#DC2626" },
      stroke: null,
    };
    const s2: ShapeNode = {
      id: "s2",
      type: "shape",
      name: "Target",
      transform: { x: 260, y: 100, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100,
      height: 100,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color: "#1D4ED8" },
      stroke: null,
    };
    core.dispatch({
      type: "batch",
      commands: [
        { type: "insert", nodes: [s1], parent: null, index: 0 },
        { type: "insert", nodes: [s2], parent: null, index: 1 },
      ],
    });
    const style = styleOf(core.doc.nodes["s1"]!);
    const fillPlan = planSelectiveStylePaste(core.doc, ["s2"], "design", style, "fill");
    expect(fillPlan.ok).toBe(true);
    if (fillPlan.ok) core.dispatch(fillPlan.command);
    const updated = core.doc.nodes["s2"];
    expect(updated?.type === "shape" && updated.fill?.type === "solid" ? updated.fill.color : null).toBe("#DC2626");
    expect(updated?.opacity).toBe(1);

    const fxPlan = planSelectiveStylePaste(core.doc, ["s2"], "design", style, "effects");
    expect(fxPlan.ok).toBe(true);
    if (fxPlan.ok) core.dispatch(fxPlan.command);
    expect(core.doc.nodes["s2"]?.opacity).toBeCloseTo(0.6);
  });

  it("flags neon CMYK gamut colors in audit and computes top-aligned portrait crops", () => {
    expect(isOutOfCmykGamut("#00FF00")).toBe(true);
    expect(isOutOfCmykGamut("#1D1D1F")).toBe(false);

    const core = new EditorCore(createEmptyDoc({ id: "d4", kind: "design", title: "Gamut", format: "custom", size: { width: 800, height: 800 } }));
    const neon: ShapeNode = {
      id: "neon",
      type: "shape",
      name: "Neon Box",
      transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100,
      height: 100,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color: "#00FF66" },
      stroke: null,
    };
    core.dispatch({ type: "insert", nodes: [neon], parent: null, index: 0 });
    const issues = auditDesign(core.doc);
    expect(issues.some((i) => i.id === "cmyk-gamut:neon")).toBe(true);

    const crop = computeTopAlignedCrop(
      {
        id: "f",
        type: "frame",
        name: "Portrait",
        transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
        width: 400,
        height: 400,
        opacity: 1,
        visible: true,
        lock: "free",
        shape: { kind: "rect", cornerRadius: 0 },
        placeholder: false,
        content: null,
        filters: defaultFilters(),
      },
      1000,
      1500,
    );
    expect(crop.offsetX).toBe(0);
    expect(crop.offsetY).toBe(100);
    expect(crop.scale).toBe(1);
  });
});
