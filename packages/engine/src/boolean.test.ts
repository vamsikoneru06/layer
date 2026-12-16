import { validateDoc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands";
import { booleanBlocker, combineRings, outlineRings, planBoolean } from "./boolean";
import { combineSelection } from "./edit-ops";
import { EditorCore } from "./editor-core";
import { hitTest } from "./hit-test";
import type { Point } from "./math";
import { docWith, ellipse, rect, text } from "./test-docs";

/** Shoelace area of closed rings (holes, turned the other way, subtract). */
const area = (rings: Point[][]) =>
  Math.abs(
    rings.reduce((sum, r) => sum + r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0) / 2, 0),
  );

const square = (x: number, y: number, s: number): Point[] => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const A = [square(0, 0, 100)];
const B = [square(50, 50, 100)];

describe("combineRings", () => {
  it("unions two overlapping squares", () => {
    expect(area(combineRings("union", [A, B]))).toBeCloseTo(17500);
  });

  it("intersects them", () => {
    expect(area(combineRings("intersect", [A, B]))).toBeCloseTo(2500);
  });

  it("subtracts the top one from the bottom one", () => {
    expect(area(combineRings("subtract", [A, B]))).toBeCloseTo(7500);
  });

  it("excludes the overlap", () => {
    expect(area(combineRings("exclude", [A, B]))).toBeCloseTo(15000);
  });

  it("joins squares that share an edge into one outline", () => {
    const rings = combineRings("union", [[square(0, 0, 100)], [square(100, 0, 100)]]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(4);
    expect(area(rings)).toBeCloseTo(20000);
  });

  it("punches a hole when a small shape is subtracted from the middle", () => {
    const rings = combineRings("subtract", [[square(0, 0, 100)], [square(25, 25, 50)]]);
    expect(rings).toHaveLength(2);
    // The hole runs the other way round, so the signed areas cancel to 7500.
    const signed = rings.reduce((sum, r) => sum + r.reduce((s, p, i) => s + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0) / 2, 0);
    expect(Math.abs(signed)).toBeCloseTo(7500);
  });

  it("leaves nothing when disjoint shapes are intersected", () => {
    expect(combineRings("intersect", [[square(0, 0, 10)], [square(50, 50, 10)]])).toEqual([]);
  });

  it("combines three shapes at once", () => {
    expect(area(combineRings("union", [[square(0, 0, 10)], [square(20, 0, 10)], [square(40, 0, 10)]]))).toBeCloseTo(300);
    expect(area(combineRings("intersect", [[square(0, 0, 20)], [square(10, 0, 20)], [square(5, 5, 20)]]))).toBeCloseTo(150);
  });

  it("follows curves closely", () => {
    const circle = outlineRings({ kind: "ellipse" }, 200, 200);
    expect(area(combineRings("union", [circle, circle]))).toBeCloseTo(Math.PI * 100 * 100, -2);
  });
});

describe("planBoolean", () => {
  it("replaces the shapes with one path shape that looks like the bottom one", () => {
    const bottom = { ...rect("a", { x: 100, y: 100 }), fill: { type: "solid" as const, color: "#FF0000" } };
    const doc = docWith([rect("under", { x: 900, y: 900 }), bottom, ellipse("b", { x: 150, y: 150 }), rect("over", { x: 900, y: 900 })]);
    const plan = planBoolean(doc, ["a", "b"], "union");
    if ("error" in plan) throw new Error(plan.error);
    const after = applyCommand(doc, plan.command).doc;
    expect(validateDoc(after).ok).toBe(true);
    expect(after.root).toEqual(["under", plan.id, "over"]);
    const made = after.nodes[plan.id] as ShapeNode;
    expect(made).toMatchObject({ type: "shape", name: "Union", fill: { type: "solid", color: "#FF0000" }, geometry: { kind: "path" } });
    expect(hitTest(after, { x: 60, y: 60 })).toBe(plan.id);
    expect(hitTest(after, { x: 150, y: 195 })).toBe(plan.id);
    expect(hitTest(after, { x: 190, y: 190 })).toBeNull();
  });

  it("explains what can't be combined", () => {
    const doc = docWith([rect("a", {}), text("t", {}), { ...rect("l", {}), lock: "locked" as const }]);
    expect(booleanBlocker(doc, ["a"])).toMatch(/two or more/);
    expect(booleanBlocker(doc, ["a", "t"])).toMatch(/Only shapes/);
    expect(booleanBlocker(doc, ["a", "l"])).toMatch(/Unlock/);
  });

  it("runs as one undo step from the editor and selects the result", () => {
    const core = new EditorCore(docWith([rect("a", { x: 100, y: 100 }), rect("b", { x: 150, y: 150 })]));
    core.select(["a", "b"]);
    expect(combineSelection(core, "subtract")).toBe(true);
    const id = core.getState().selection[0]!;
    expect(core.getState().doc.root).toEqual([id]);
    core.history.undo();
    expect(core.getState().doc.root).toEqual(["a", "b"]);
  });
});
