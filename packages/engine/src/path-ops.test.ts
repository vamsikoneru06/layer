import { createEmptyDoc, type Doc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { EditorCore } from "./editor-core";
import { runPlan } from "./edit-ops";
import { planOffsetPath, planOutlineStroke } from "./path-ops";

function rect(id: string, x: number, y: number, extra: Partial<ShapeNode> = {}): ShapeNode {
  return {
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
    fill: { type: "solid", color: "#FF0000" },
    stroke: null,
    ...extra,
  };
}

function docOf(nodes: ShapeNode[]): Doc {
  const doc = createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "custom", size: { width: 800, height: 800 } });
  for (const n of nodes) doc.nodes[n.id] = n;
  doc.root = nodes.map((n) => n.id);
  return doc;
}

describe("planOutlineStroke", () => {
  it("converts a stroke-only shape into a filled path in place", () => {
    const core = new EditorCore(docOf([rect("line", 200, 200, { fill: null, stroke: { color: "#112233", width: 10, cap: "round" } })]));
    expect(runPlan(core, planOutlineStroke(core.doc, ["line"], "design"))).toBe(true);
    const out = core.doc.nodes.line as ShapeNode;
    expect(out.geometry.kind).toBe("path");
    expect(out.fill).toEqual({ type: "solid", color: "#112233" });
    expect(out.stroke).toBeNull();
    expect(out.width).toBeCloseTo(110, 0);
  });

  it("extracts stroke into a separate filled layer above when the shape also has a fill", () => {
    const core = new EditorCore(docOf([rect("box", 200, 200, { stroke: { color: "#000000", width: 8 } })]));
    expect(runPlan(core, planOutlineStroke(core.doc, ["box"], "design"))).toBe(true);
    expect(core.doc.root.length).toBe(2);
    const orig = core.doc.nodes[core.doc.root[0]!] as ShapeNode;
    const strokeLayer = core.doc.nodes[core.doc.root[1]!] as ShapeNode;
    expect(orig.stroke).toBeNull();
    expect(orig.fill).toEqual({ type: "solid", color: "#FF0000" });
    expect(strokeLayer.fill).toEqual({ type: "solid", color: "#000000" });
    expect(strokeLayer.geometry.kind).toBe("path");
  });
});

describe("planOffsetPath", () => {
  it("expands and insets a closed shape by distance", () => {
    const core = new EditorCore(docOf([rect("r", 300, 300)]));
    expect(runPlan(core, planOffsetPath(core.doc, ["r"], "design", 15))).toBe(true);
    const expanded = core.doc.nodes.r as ShapeNode;
    expect(expanded.geometry.kind).toBe("path");
    expect(expanded.width).toBeCloseTo(130, 0);
    expect(expanded.height).toBeCloseTo(110, 0);

    expect(runPlan(core, planOffsetPath(core.doc, ["r"], "design", -15))).toBe(true);
    const inset = core.doc.nodes.r as ShapeNode;
    expect(inset.width).toBeCloseTo(100, 0);
    expect(inset.height).toBeCloseTo(80, 0);
  });

  it("can keep the original shape when creating an offset copy", () => {
    const core = new EditorCore(docOf([rect("r", 300, 300)]));
    expect(runPlan(core, planOffsetPath(core.doc, ["r"], "design", 10, { keepOriginal: true }))).toBe(true);
    expect(core.doc.root.length).toBe(2);
  });

  it("refuses an inset larger than the shape", () => {
    const plan = planOffsetPath(docOf([rect("r", 300, 300)]), ["r"], "design", -60);
    expect(plan.ok).toBe(false);
  });
});
