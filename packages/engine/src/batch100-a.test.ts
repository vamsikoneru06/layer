import { createEmptyDoc, validateDoc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  EditorCore,
  createPatternBackdrop,
  nodesInPolygon,
  pathEndpoints,
  planConcentricRings,
  planResetTransform,
  planRoughenPath,
  planSetSpacing,
  planSimplifyAnchors,
  planSlicePath,
  planSmoothAllAnchors,
  planSwapPositions,
  planSwapSizes,
  planToggleAnchorCorner,
  safeAreaGuides,
  strokeDashArray,
} from "./index";

function makeShape(id: string, x: number, y: number, w = 200, h = 200): ShapeNode {
  return {
    id,
    type: "shape",
    name: id,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 0 },
    fill: { type: "solid", color: "#2563EB" },
    stroke: { color: "#1D1D1F", width: 2 },
  };
}

describe("Batch A: Canvas superpowers & vector craft", () => {
  it("nodesInPolygon selects layers enclosed inside a polygon lasso", () => {
    const doc = createEmptyDoc({ id: "d1", kind: "design", title: "Lasso", format: "custom", size: { width: 1000, height: 1000 } });
    doc.nodes.a = makeShape("a", 200, 200, 80, 80);
    doc.nodes.b = makeShape("b", 800, 800, 80, 80);
    doc.root = ["a", "b"];
    const poly = [{ x: 100, y: 100 }, { x: 350, y: 100 }, { x: 350, y: 350 }, { x: 100, y: 350 }];
    expect(nodesInPolygon(doc, poly)).toEqual(["a"]);
  });

  it("planSlicePath splits a closed shape into two valid path halves", () => {
    const doc = createEmptyDoc({ id: "d2", kind: "design", title: "Slice", format: "custom", size: { width: 800, height: 800 } });
    doc.nodes.s1 = makeShape("s1", 400, 400, 200, 200);
    doc.root = ["s1"];
    const plan = planSlicePath(doc, ["s1"], { x: 200, y: 400 }, { x: 600, y: 400 }, "design");
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const core = new EditorCore(doc);
    expect(core.dispatch(plan.command)).toBe(true);
    expect(core.doc.root.length).toBe(2);
    expect(core.doc.nodes.s1).toBeUndefined();
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);
  });

  it("planRoughenPath & planConcentricRings produce valid vector outlines", () => {
    const doc = createEmptyDoc({ id: "d3", kind: "design", title: "Vector", format: "custom", size: { width: 800, height: 800 } });
    doc.nodes.s1 = makeShape("s1", 400, 400, 160, 160);
    doc.root = ["s1"];
    const rough = planRoughenPath(doc, ["s1"], "design", { amplitude: 6, detail: 16 });
    expect(rough.ok).toBe(true);
    const rings = planConcentricRings(doc, ["s1"], "design", { count: 3, step: 14 });
    expect(rings.ok).toBe(true);
    if (rings.ok) {
      const core = new EditorCore(doc);
      expect(core.dispatch(rings.command)).toBe(true);
      expect(core.doc.root.length).toBe(4);
      expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);
    }
  });

  it("anchor smoothing, simplification, and corner toggling keep paths valid", () => {
    const doc = createEmptyDoc({ id: "d4", kind: "design", title: "Anchors", format: "custom", size: { width: 800, height: 800 } });
    doc.nodes.p1 = {
      ...makeShape("p1", 400, 400, 200, 200),
      geometry: { kind: "path", d: "M0 0L0.33 0.1L0.66 0.15L1 0L0.9 1L0 1Z" },
    };
    doc.root = ["p1"];
    const smoothed = planSmoothAllAnchors(doc, "p1", "design");
    expect(smoothed.ok).toBe(true);
    const toggled = planToggleAnchorCorner(doc, "p1", 1, "design");
    expect(toggled.ok).toBe(true);
    const simplified = planSimplifyAnchors(doc, "p1", "design", 35);
    expect(simplified.ok).toBe(true);
  });

  it("swap positions, swap sizes, spacing, reset transform & backdrop generators work cleanly", () => {
    const doc = createEmptyDoc({ id: "d5", kind: "design", title: "Arrange", format: "custom", size: { width: 1000, height: 1000 } });
    doc.nodes.a = { ...makeShape("a", 100, 200, 80, 120), transform: { x: 100, y: 200, rotation: 35, scaleX: 1.5, scaleY: -1, skewX: 12, skewY: 0 } };
    doc.nodes.b = makeShape("b", 500, 600, 140, 60);
    doc.root = ["a", "b"];

    const core = new EditorCore(doc);
    const swapPos = planSwapPositions(core.doc, ["a", "b"], "design");
    expect(swapPos.ok).toBe(true);
    if (swapPos.ok) core.dispatch(swapPos.command);
    expect(core.doc.nodes.a!.transform.x).toBe(500);
    expect(core.doc.nodes.b!.transform.x).toBe(100);

    const swapSize = planSwapSizes(core.doc, ["a", "b"], "design");
    expect(swapSize.ok).toBe(true);
    if (swapSize.ok) core.dispatch(swapSize.command);
    expect(core.doc.nodes.a!.width).toBe(140);

    const reset = planResetTransform(core.doc, ["a"], "design");
    expect(reset.ok).toBe(true);
    if (reset.ok) core.dispatch(reset.command);
    expect(core.doc.nodes.a!.transform.rotation).toBe(0);
    expect(core.doc.nodes.a!.transform.scaleX).toBe(1);
    expect(core.doc.nodes.a!.transform.scaleY).toBe(1);

    const spaced = planSetSpacing(core.doc, ["a", "b"], "design", "x", 24);
    expect(spaced.ok).toBe(true);

    for (const kind of ["isometric", "radar", "bauhaus-stripes", "confetti", "halftone-dots"] as const) {
      const backdrop = createPatternBackdrop(doc, kind);
      expect(backdrop.geometry.kind).toBe("path");
    }
    expect(safeAreaGuides(1080, 1920, "reels").y.length).toBeGreaterThan(0);
    expect(strokeDashArray("morse", 2).length).toBeGreaterThan(4);
    const ep = pathEndpoints("M0 0.5L1 0.5", 100, 50);
    expect(ep?.start.point.x).toBe(-50);
    expect(ep?.end.point.x).toBe(50);
  });
});
