import { LIMITS, validateDoc, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands";
import { DEFAULT_DRAW, eraseCommand, isErasable, pathThrough, simplify, smoothPoints, strokeNode } from "./draw";
import { EditorCore } from "./editor-core";
import { hitTest } from "./hit-test";
import { createInteraction, type PointerInput } from "./interaction";
import { flattenPath } from "./outline";
import { docWith, rect } from "./test-docs";

const pen = DEFAULT_DRAW.brush;

/** A horizontal line from x 100 to 500 at y 300, as a drawn stroke. */
function line(id = "s"): ShapeNode {
  return strokeNode([{ x: 100, y: 300 }, { x: 500, y: 300 }], { ...pen, smoothing: 0 }, 0.5, id)!;
}

describe("smoothing and simplifying", () => {
  it("keeps the ends and averages the middle", () => {
    const out = smoothPoints([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }], 1);
    expect(out[0]).toEqual({ x: 0, y: 0 });
    expect(out[2]).toEqual({ x: 20, y: 0 });
    expect(out[1]!.y).toBeCloseTo(10 / 3);
  });

  it("drops points that lie on a straight line", () => {
    const pts = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 2 * i }));
    expect(simplify(pts, 0.1)).toEqual([pts[0], pts[49]]);
  });

  it("keeps a corner", () => {
    const out = simplify([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 10, y: 10 }], 0.1);
    expect(out).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
  });
});

describe("pathThrough", () => {
  it("fits a unit box around the points", () => {
    const box = pathThrough([{ x: 100, y: 200 }, { x: 300, y: 400 }], false)!;
    expect(box).toEqual({ d: "M0 0L1 1", x: 200, y: 300, width: 200, height: 200 });
  });

  it("gives a dot and a flat line a size", () => {
    expect(pathThrough([{ x: 5, y: 5 }], false)).toMatchObject({ width: 1, height: 1, d: "M0.5 0.5L0.5 0.5" });
    expect(pathThrough([{ x: 0, y: 5 }, { x: 10, y: 5 }], false)).toMatchObject({ width: 10, height: 1 });
  });

  it("draws curves through every point when smoothing", () => {
    const box = pathThrough([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }], true)!;
    expect(box.d.match(/C/g)).toHaveLength(2);
    const ring = flattenPath(box.d, 2)[0]!;
    expect(ring.at(-1)).toEqual({ x: 1, y: 0 });
  });
});

describe("strokeNode", () => {
  it("makes a valid, round-capped shape layer", () => {
    const node = strokeNode(Array.from({ length: 40 }, (_, i) => ({ x: 100 + i * 10, y: 300 + Math.sin(i / 3) * 40 })), pen, 0.5, "s")!;
    expect(node).toMatchObject({ type: "shape", fill: null, stroke: { color: pen.color, width: pen.width, cap: "round" }, lock: "free" });
    const doc = docWith([node]);
    expect(validateDoc(doc).ok).toBe(true);
  });

  it("makes a highlighter see-through and multiplied", () => {
    const node = strokeNode([{ x: 0, y: 0 }, { x: 100, y: 0 }], { ...pen, kind: "highlighter" }, 0.5)!;
    expect(node.opacity).toBeLessThan(1);
    expect(node.blend).toBe("multiply");
  });

  it("stays under the path length limit for a very long scribble", () => {
    const pts = Array.from({ length: 20000 }, (_, i) => ({ x: (i * 7) % 1000, y: (i * 13) % 997 }));
    const node = strokeNode(pts, { ...pen, smoothing: 0 }, 0.5)!;
    expect((node.geometry as { d: string }).d.length).toBeLessThanOrEqual(LIMITS.pathChars);
  });
});

describe("eraseCommand", () => {
  it("cuts a stroke in two where the eraser crosses it", () => {
    const doc = docWith([line()]);
    const cmd = eraseCommand(doc, [{ x: 300, y: 250 }, { x: 300, y: 350 }], 10)!;
    const after = applyCommand(doc, cmd).doc;
    expect(after.nodes.s).toBeUndefined();
    expect(after.root).toHaveLength(2);
    const [left, right] = after.root.map((id) => after.nodes[id] as ShapeNode);
    expect(left!.transform.x).toBeLessThan(300);
    expect(right!.transform.x).toBeGreaterThan(300);
    expect(left!.stroke).toEqual(line().stroke);
    expect(validateDoc(after).ok).toBe(true);
  });

  it("deletes a stroke erased end to end", () => {
    const doc = docWith([line()]);
    const after = applyCommand(doc, eraseCommand(doc, [{ x: 80, y: 300 }, { x: 520, y: 300 }], 10)!).doc;
    expect(after.root).toEqual([]);
  });

  it("does nothing away from any stroke, and leaves filled shapes and locked strokes alone", () => {
    const doc = docWith([line(), rect("r", { x: 300, y: 600 }), { ...line("locked"), lock: "locked" }]);
    expect(eraseCommand(doc, [{ x: 300, y: 600 }], 10)).toBeNull();
    expect(isErasable(doc, "r")).toBe(false);
    expect(isErasable(doc, "locked")).toBe(false);
  });

  it("keeps the pieces where the stroke was in the layer order", () => {
    const doc = docWith([rect("under", {}), line(), rect("over", {})]);
    const after = applyCommand(doc, eraseCommand(doc, [{ x: 300, y: 300 }], 10)!).doc;
    expect(after.root[0]).toBe("under");
    expect(after.root.at(-1)).toBe("over");
    expect(after.root).toHaveLength(4);
  });
});

describe("hit testing a drawn line", () => {
  it("picks it near the stroke but not across the area it bends around", () => {
    const vee = strokeNode([{ x: 100, y: 100 }, { x: 300, y: 500 }, { x: 500, y: 100 }], { ...pen, smoothing: 0 }, 0.5, "v")!;
    const doc = docWith([vee]);
    expect(hitTest(doc, { x: 300, y: 498 })).toBe("v");
    expect(hitTest(doc, { x: 300, y: 150 })).toBeNull();
  });
});

describe("the draw tool", () => {
  const p = (x: number, y: number): PointerInput => ({ x, y, button: 0, shift: false, alt: false });

  it("adds one stroke per drag, as one undo step", () => {
    const core = new EditorCore(docWith([]));
    const ui = createInteraction(core);
    ui.setTool("draw");
    ui.pointerDown(p(100, 100));
    for (let i = 1; i <= 20; i++) ui.pointerMove(p(100 + i * 10, 100 + (i % 2) * 8));
    ui.pointerUp(p(300, 100));
    const doc = core.getState().doc;
    expect(doc.root).toHaveLength(1);
    expect(doc.nodes[doc.root[0]!]).toMatchObject({ type: "shape", stroke: { cap: "round" } });
    core.history.undo();
    expect(core.getState().doc.root).toHaveLength(0);
  });

  it("erases with the eraser and shows its outline", () => {
    const core = new EditorCore(docWith([line()]));
    const ui = createInteraction(core);
    ui.setTool("draw");
    ui.setDraw({ ...DEFAULT_DRAW, mode: "eraser", eraserSize: 20 });
    ui.pointerMove(p(300, 200));
    expect(core.getState().brush).toEqual({ at: { x: 300, y: 200 }, radius: 10 });
    ui.pointerDown(p(300, 250));
    ui.pointerMove(p(300, 350));
    ui.pointerUp(p(300, 350));
    expect(core.getState().doc.root).toHaveLength(2);
    ui.setTool("select");
    expect(core.getState().brush).toBeNull();
  });
});
