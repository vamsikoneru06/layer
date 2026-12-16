import { validateDoc, type Doc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands";
import { photoEraseCommand, photoFraction } from "./draw";
import { anchorsOf, anchorsPath, corner, moveAnchorPart, penNode, pointsCommand, smooth } from "./pen";
import { docWith, frame } from "./test-docs";

const pen = (anchors = [corner({ x: 100, y: 100 }), smooth({ x: 300, y: 100 }, { x: 350, y: 150 }), corner({ x: 300, y: 300 })], closed = false) =>
  penNode({ anchors, closed }, "#000000", 4, "p")!;

describe("pen paths", () => {
  it("writes lines between corners and curves where a handle was pulled", () => {
    const box = anchorsPath({ anchors: [corner({ x: 0, y: 0 }), corner({ x: 100, y: 50 })], closed: false })!;
    expect(box).toMatchObject({ d: "M0 0L1 1", x: 50, y: 25, width: 100, height: 50 });
    const node = pen();
    expect(node.geometry).toMatchObject({ kind: "path" });
    expect((node.geometry as { d: string }).d).toContain("C");
    expect(validateDoc(docWith([node])).ok).toBe(true);
  });

  it("closes a path with a final segment and Z", () => {
    const node = pen(undefined, true);
    expect((node.geometry as { d: string }).d.endsWith("Z")).toBe(true);
  });

  it("reads its own anchors back, and moving none keeps the shape where it was", () => {
    const doc = docWith([pen()]);
    const path = anchorsOf(doc, "p")!;
    expect(path.anchors).toHaveLength(3);
    expect(path.closed).toBe(false);
    const next = applyCommand(doc, pointsCommand(doc, "p", path)!).doc.nodes.p as ShapeNode;
    const before = doc.nodes.p as ShapeNode;
    expect(next.transform.x).toBeCloseTo(before.transform.x);
    expect(next.width).toBeCloseTo(before.width);
  });

  it("moves an anchor with its handles, and keeps the rest of the path in place", () => {
    const doc = docWith([pen()]);
    const path = anchorsOf(doc, "p")!;
    const moved = moveAnchorPart(path, 0, "p", { x: path.anchors[0]!.p.x - 100, y: path.anchors[0]!.p.y }, false);
    const next = applyCommand(doc, pointsCommand(doc, "p", moved)!).doc;
    const again = anchorsOf(next, "p")!;
    const node = next.nodes.p as ShapeNode;
    // The last anchor, untouched, is still at (300, 300) on the artboard.
    const last = again.anchors[2]!.p;
    expect(node.transform.x + last.x).toBeCloseTo(300, 1);
    expect(node.transform.y + last.y).toBeCloseTo(300, 1);
    expect(node.width).toBeGreaterThan((doc.nodes.p as ShapeNode).width);
  });

  it("mirrors the opposite handle of a smooth point unless told not to", () => {
    const path = { anchors: [smooth({ x: 0, y: 0 }, { x: 10, y: 0 })], closed: false };
    expect(moveAnchorPart(path, 0, "out", { x: 0, y: 10 }, true).anchors[0]!.in).toEqual({ x: 0, y: -10 });
    expect(moveAnchorPart(path, 0, "out", { x: 0, y: 10 }, false).anchors[0]!.in).toEqual({ x: -10, y: 0 });
  });

  it("refuses paths it can't edit point by point", () => {
    const arc: ShapeNode = { ...pen(), geometry: { kind: "path", d: "M0 0A1 1 0 0 1 1 1" } };
    expect(anchorsOf(docWith([arc]), "p")).toBeNull();
    const twoRuns: ShapeNode = { ...pen(), geometry: { kind: "path", d: "M0 0L1 1M0 1L1 0" } };
    expect(anchorsOf(docWith([twoRuns]), "p")).toBeNull();
  });
});

describe("photo eraser", () => {
  const withPhoto = (): Doc => {
    const doc = docWith([{ ...frame("f", { x: 500, y: 500 }, 200, 200), placeholder: false, content: { assetId: "a1", offsetX: 0, offsetY: 0, scale: 1 } }]);
    doc.assets.a1 = { id: "a1", kind: "photo", mime: "image/jpeg", width: 400, height: 200 };
    return doc;
  };

  it("maps artboard points to fractions of the photo", () => {
    const doc = withPhoto();
    const f = doc.nodes.f!;
    const centre = photoFraction(doc, "f", { x: f.transform.x, y: f.transform.y });
    expect(centre!.x).toBeCloseTo(0.5);
    expect(centre!.y).toBeCloseTo(0.5);
  });

  it("adds a valid eraser stroke, and a restore stroke after it", () => {
    const doc = withPhoto();
    const f = doc.nodes.f!;
    const cmd = photoEraseCommand(doc, "f", [{ x: f.transform.x - 20, y: f.transform.y }, { x: f.transform.x + 20, y: f.transform.y }], 10, false);
    const next = applyCommand(doc, cmd!).doc;
    expect(validateDoc(next).ok).toBe(true);
    const again = applyCommand(next, photoEraseCommand(next, "f", [{ x: f.transform.x, y: f.transform.y }], 10, true)!).doc;
    const strokes = (again.nodes.f as { erase?: Array<{ restore: boolean; points: number[] }> }).erase!;
    expect(strokes.map((s) => s.restore)).toEqual([false, true]);
    expect(strokes[1]!.points).toHaveLength(2);
    // The photo is 400 wide drawn at 400 (cover of a 200 frame by a 2:1 photo): a 20 px brush is 5% of it.
    expect((strokes[0] as unknown as { size: number }).size).toBeCloseTo(0.05);
  });
});
