import { createEmptyDoc, defaultFilters, validateDoc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  anchorReadout,
  EditorCore,
  FILTER_PRESETS,
  gearPath,
  guidesFromSelection,
  insertDotMatrixPattern,
  insertRadialSunburst,
  insertVectorProShape,
  isNeutral,
  nudgeSelectionStep,
  pathMetrics,
  planDistributeCenters,
  planFitToArtboard,
  planMasonryArrange,
  planMergePathsToCompound,
  planMirrorAcrossCanvas,
  planMirrorPath,
  planMoveByAnchor,
  planOffsetArray,
  planPathToCalligraphyRibbon,
  planSetCornerRadiusAll,
  planStaircaseArrange,
  planSubdividePath,
  planSwapContents,
  simplifyPathTolerance,
  squirclePath,
} from "./index";

describe("Batch 200 (1-2): Vector pro primitives, path engineering & precision CAD ops", () => {
  it("generates vector pro shapes, subdivides, mirrors, tapers ribbon & computes metrics", () => {
    expect(gearPath(8)).toContain("M");
    expect(squirclePath(4)).toContain("Z");

    const core = new EditorCore(createEmptyDoc({ id: "vp1", kind: "design", title: "Vector", format: "custom", size: { width: 1000, height: 1000 } }));
    expect(insertVectorProShape(core, "callout")).toBe(true);
    expect(insertVectorProShape(core, "seal")).toBe(true);
    expect(insertDotMatrixPattern(core, 3, 2)).toBe(true);
    expect(insertRadialSunburst(core, 8)).toBe(true);

    const p: ShapeNode = {
      id: "p1",
      type: "shape",
      name: "Open",
      transform: { x: 400, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 100,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: "M0.1 0.5 L0.5 0.2 L0.9 0.5" },
      fill: null,
      stroke: { color: "#1D1D1F", width: 4, join: "bevel", dashOffset: 8 },
    };
    core.dispatch({ type: "insert", nodes: [p], parent: null, index: core.doc.root.length });
    expect(pathMetrics(core.doc.nodes.p1!).pointCount).toBe(3);

    const sub = planSubdividePath(core.doc, ["p1"], "design");
    expect(sub.ok).toBe(true);
    if (sub.ok) core.dispatch(sub.command);
    expect(pathMetrics(core.doc.nodes.p1!).pointCount).toBe(5);

    const mir = planMirrorPath(core.doc, ["p1"], "x", "design");
    expect(mir.ok).toBe(true);

    const ribbon = planPathToCalligraphyRibbon(core.doc, ["p1"], "design", 14);
    expect(ribbon.ok).toBe(true);
    if (ribbon.ok) core.dispatch(ribbon.command);
    expect(core.doc.nodes.p1!.type === "shape" && core.doc.nodes.p1!.fill).not.toBeNull();

    const rings = planOffsetArray(core.doc, ["p1"], 3, 20, "design");
    expect(rings.ok).toBe(true);
    expect(simplifyPathTolerance("M0 0.5 L0.25 0.502 L0.5 0.5 L1 0.5", 0.02)).toBe("M0 0.5 L1 0.5");
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);
  });

  it("merges paths, distributes centers, swaps contents, masonry, staircase, anchor & fit", () => {
    const core = new EditorCore(createEmptyDoc({ id: "vp2", kind: "design", title: "CAD", format: "custom", size: { width: 1000, height: 1000 } }));
    const mk = (id: string, x: number, y: number, color: string): ShapeNode => ({
      id,
      type: "shape",
      name: id,
      transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100,
      height: 80,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color },
      stroke: null,
    });
    core.dispatch({
      type: "batch",
      commands: [
        { type: "insert", nodes: [mk("a", 100, 100, "#DC2626")], parent: null, index: 0 },
        { type: "insert", nodes: [mk("b", 220, 300, "#1D4ED8")], parent: null, index: 1 },
        { type: "insert", nodes: [mk("c", 700, 100, "#12A594")], parent: null, index: 2 },
      ],
    });

    const dist = planDistributeCenters(core.doc, ["a", "b", "c"], "x", "design");
    expect(dist.ok).toBe(true);
    if (dist.ok) core.dispatch(dist.command);
    expect(core.doc.nodes.b!.transform.x).toBe(400);

    const swap = planSwapContents(core.doc, ["a", "b"], "design");
    expect(swap.ok).toBe(true);
    if (swap.ok) core.dispatch(swap.command);
    expect((core.doc.nodes.a as ShapeNode).fill).toEqual({ type: "solid", color: "#1D4ED8" });

    expect(planSetCornerRadiusAll(core.doc, ["a", "b", "c"], 16, "design").ok).toBe(true);
    expect(planMasonryArrange(core.doc, ["a", "b", "c"], 2, 16, "design").ok).toBe(true);
    expect(planStaircaseArrange(core.doc, ["a", "b", "c"], 30, 30, "design").ok).toBe(true);
    expect(planFitToArtboard(core.doc, ["a"], "contain", "design").ok).toBe(true);
    expect(planMirrorAcrossCanvas(core.doc, ["a"], "x", "design").ok).toBe(true);
    expect(guidesFromSelection(core.doc, ["a"]).length).toBe(4);

    const tl = anchorReadout(core.doc.nodes.a!, "tl");
    expect(tl.x).toBe(50);
    const mv = planMoveByAnchor(core.doc, "a", "tl", 200, 200, "design");
    expect(mv.ok).toBe(true);
    if (mv.ok) core.dispatch(mv.command);
    expect(anchorReadout(core.doc.nodes.a!, "tl")).toEqual({ x: 200, y: 200 });

    core.select(["a"]);
    expect(nudgeSelectionStep(core, 10, -5)).toBe(true);
    expect(core.doc.nodes.a!.transform.x).toBe(260);
  });

  it("supports compound paths and new shader filter fields", () => {
    const core = new EditorCore(createEmptyDoc({ id: "vp3", kind: "design", title: "Compound", format: "custom", size: { width: 1000, height: 1000 } }));
    const s1: ShapeNode = {
      id: "s1", type: "shape", name: "P1", transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100, height: 100, opacity: 1, visible: true, lock: "free", geometry: { kind: "path", d: "M0.1 0.1 L0.9 0.1 L0.5 0.9 Z" }, fill: { type: "solid", color: "#111111" }, stroke: null,
    };
    const s2: ShapeNode = {
      id: "s2", type: "shape", name: "P2", transform: { x: 350, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100, height: 100, opacity: 1, visible: true, lock: "free", geometry: { kind: "path", d: "M0.2 0.2 L0.8 0.2 L0.8 0.8 Z" }, fill: { type: "solid", color: "#111111" }, stroke: null,
    };
    core.dispatch({ type: "batch", commands: [{ type: "insert", nodes: [s1], parent: null, index: 0 }, { type: "insert", nodes: [s2], parent: null, index: 1 }] });
    const merged = planMergePathsToCompound(core.doc, ["s1", "s2"], "design");
    expect(merged.ok).toBe(true);
    if (merged.ok) core.dispatch(merged.command);
    expect(core.doc.root.length).toBe(1);

    const f = defaultFilters();
    expect(isNeutral({ ...f, vibrance: 0.3 })).toBe(false);
    expect(isNeutral({ ...f, matteLift: 0.2 })).toBe(false);
    expect(isNeutral({ ...f, tintWash: "#F59E0B" })).toBe(false);
    expect(isNeutral({ ...f, radialFocus: 0.4 })).toBe(false);
    expect(FILTER_PRESETS.some((p) => p.key === "portra")).toBe(true);
  });
});
