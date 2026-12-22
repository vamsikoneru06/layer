import { createEmptyDoc, type Doc, type Node, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { EditorCore } from "./editor-core";
import {
  arrangeCircleSelection,
  collectDocColors,
  replaceDocColor,
  selectSame,
  tidyGridSelection,
} from "./layout-ops";
import { fromTransform } from "./math";
import { layoutGridBands, measureDistanceLines } from "./snapping";

function rect(id: string, x: number, y: number, color = "#FF0000", w = 60, h = 60): ShapeNode {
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
    fill: { type: "solid", color },
    stroke: null,
  };
}

function txt(id: string, x: number, y: number, color = "#111111"): TextNode {
  return {
    id,
    type: "text",
    name: id,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 120,
    height: 40,
    opacity: 1,
    visible: true,
    lock: "free",
    content: "Hello",
    font: { family: "Inter", weight: 500, style: "normal" },
    size: 24,
    color,
    align: "left",
    lineHeight: 1.2,
    letterSpacing: 0,
    fit: "none",
    maxChars: null,
  };
}

function docOf(nodes: Node[]): Doc {
  const doc = createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "custom", size: { width: 1000, height: 1000 } });
  for (const n of nodes) doc.nodes[n.id] = n;
  doc.root = nodes.map((n) => n.id);
  return doc;
}

describe("arrangeCircleSelection & tidyGridSelection", () => {
  it("arranges selected layers evenly round a circle", () => {
    const core = new EditorCore(docOf([rect("a", 100, 100), rect("b", 200, 100), rect("c", 300, 100), rect("d", 400, 100)]));
    core.select(["a", "b", "c", "d"]);
    expect(arrangeCircleSelection(core, { radius: 100, rotateToCenter: true })).toBe(true);
    const a = core.doc.nodes.a!.transform;
    const b = core.doc.nodes.b!.transform;
    const c = core.doc.nodes.c!.transform;
    expect(a.x).toBeCloseTo(250, 1);
    expect(a.y).toBeCloseTo(0, 1);
    expect(b.x).toBeCloseTo(350, 1);
    expect(b.y).toBeCloseTo(100, 1);
    expect(c.y).toBeCloseTo(200, 1);
    expect(b.rotation).toBeCloseTo(90, 1);
  });

  it("tidies scattered layers into a uniform grid", () => {
    const core = new EditorCore(docOf([rect("a", 100, 100), rect("b", 230, 105), rect("c", 110, 220), rect("d", 250, 225)]));
    core.select(["a", "b", "c", "d"]);
    expect(tidyGridSelection(core, { gapX: 20, gapY: 20 })).toBe(true);
    expect(core.doc.nodes.b!.transform.x - core.doc.nodes.a!.transform.x).toBeCloseTo(80, 1);
    expect(core.doc.nodes.c!.transform.y - core.doc.nodes.a!.transform.y).toBeCloseTo(80, 1);
    expect(core.doc.nodes.a!.transform.y).toBeCloseTo(core.doc.nodes.b!.transform.y, 1);
  });
});

describe("selectSame & replaceDocColor", () => {
  it("selects layers sharing the same fill or type", () => {
    const core = new EditorCore(docOf([rect("a", 50, 50, "#FF0000"), rect("b", 150, 50, "#00FF00"), rect("c", 250, 50, "#FF0000"), txt("t1", 350, 50)]));
    core.select(["a"]);
    expect(selectSame(core, "fill")).toBe(true);
    expect(core.getState().selection).toEqual(["a", "c"]);

    expect(selectSame(core, "type")).toBe(true);
    expect(core.getState().selection).toEqual(["a", "b", "c"]);
  });

  it("collects and replaces colours across layers and artboard", () => {
    const core = new EditorCore(docOf([rect("a", 50, 50, "#FF0000"), txt("t1", 150, 50, "#ff0000")]));
    expect(collectDocColors(core.doc)).toContain("#FF0000");
    expect(replaceDocColor(core, "#FF0000", "#0088FF")).toBe(true);
    expect((core.doc.nodes.a as ShapeNode).fill).toEqual({ type: "solid", color: "#0088FF" });
    expect((core.doc.nodes.t1 as TextNode).color).toBe("#0088FF");
  });
});

describe("skew matrix, layoutGridBands & measureDistanceLines", () => {
  it("applies skewX and skewY in fromTransform", () => {
    const m = fromTransform({ x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, skewX: 45, skewY: 0 });
    expect(m[2]).toBeCloseTo(1, 6);
  });

  it("computes column and row layout grid bands", () => {
    const bands = layoutGridBands(1000, 800, { columns: 4, gutter: 20, margin: 40, rows: 2, rowGutter: 20, visible: true });
    expect(bands.columns).toHaveLength(4);
    expect(bands.columns[0]!.from).toBe(40);
    expect(bands.columns[0]!.size).toBeCloseTo((1000 - 80 - 60) / 4, 4);
    expect(bands.rows).toHaveLength(2);
  });

  it("measures distances from selection to hovered layer or artboard edges", () => {
    const doc = docOf([rect("a", 130, 130, "#FF0000", 60, 60), rect("b", 260, 130, "#00FF00", 60, 60)]);
    const between = measureDistanceLines(doc, ["a"], "b");
    expect(between.some((l) => l.axis === "x" && Math.round(l.distance) === 70)).toBe(true);
    const edges = measureDistanceLines(doc, ["a"], null);
    expect(edges.some((l) => l.axis === "x" && l.from === 0 && Math.round(l.distance) === 100)).toBe(true);
  });
});
