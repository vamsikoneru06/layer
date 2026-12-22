import { createEmptyDoc, validateDoc, type Doc, type FrameNode, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  alignSelection,
  createVectorShape,
  EditorCore,
  handleKey,
  insertVectorShape,
  mirroredPoints,
  planReversePath,
  planRoundCorners,
  planSimplifyPath,
  selectByCondition,
  selectInvert,
  spiralPath,
  starPath,
  wavePath,
} from "./index";

function makeRect(id: string, x: number, y: number, w = 100, h = 80): ShapeNode {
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
    fill: { type: "solid", color: "#112233" },
    stroke: null,
  };
}

function makeDoc(nodes: ShapeNode[] = []): Doc {
  const doc = createEmptyDoc({ id: "b1", kind: "design", title: "Batch 1", format: "custom", size: { width: 800, height: 600 } });
  for (const n of nodes) doc.nodes[n.id] = n;
  doc.root = nodes.map((n) => n.id);
  return doc;
}

describe("Batch 1: Vector, shape & canvas precision", () => {
  it("validates per-corner rect radii on shapes and frames and 3D extrude", () => {
    const doc = makeDoc([
      {
        ...makeRect("r1", 200, 200),
        geometry: { kind: "rect", cornerRadius: 12, corners: [12, 24, 0, 8] },
        extrude: { depth: 18, angle: 135, color: "#000000" },
      },
    ]);
    const frame: FrameNode = {
      id: "f1",
      type: "frame",
      name: "f1",
      transform: { x: 400, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 150,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 10, corners: [0, 20, 0, 20] },
      content: null,
      filters: { preset: null, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, vignette: 0, grain: 0, blur: 0, sharpen: 0 },
      placeholder: false,
    };
    doc.nodes[frame.id] = frame;
    doc.root.push(frame.id);
    expect(validateDoc(doc)).toEqual({ ok: true, doc: expect.any(Object) });
  });

  it("generates Star, Spiral, and Wave vector shapes and inserts them", () => {
    expect(starPath(5, 0.45)).toContain("Z");
    expect(spiralPath(3)).toMatch(/^M/);
    expect(wavePath(3, 0.4)).toMatch(/^M/);
    const doc = makeDoc();
    const star = createVectorShape(doc, { kind: "star", points: 6, innerRatio: 0.4, color: "#FF0000" });
    expect(star.geometry.kind).toBe("path");
    const core = new EditorCore(doc);
    expect(insertVectorShape(core, { kind: "wave", cycles: 4, amplitude: 0.5, color: "#0055FF" })).toBe(true);
    expect(core.doc.root).toHaveLength(1);
  });

  it("rounds corners, simplifies, and reverses vector paths", () => {
    const core = new EditorCore(
      makeDoc([
        {
          ...makeRect("poly", 200, 200),
          geometry: { kind: "polygon", sides: 5 },
        },
        {
          ...makeRect("zig", 400, 200),
          geometry: { kind: "path", d: "M0 0 L0.2 0.01 L0.4 0 L0.8 0.5 L1 1" },
          fill: null,
          stroke: { color: "#111111", width: 2 },
        },
      ]),
    );
    const round = planRoundCorners(core.doc, ["poly"], core.mode, 14);
    expect(round.ok).toBe(true);
    if (round.ok) {
      expect(core.dispatch(round.command)).toBe(true);
      const rounded = core.doc.nodes["poly"] as ShapeNode;
      expect(rounded.geometry.kind).toBe("path");
      if (rounded.geometry.kind === "path") expect(rounded.geometry.d).toContain("Q");
    }

    const simp = planSimplifyPath(core.doc, ["zig"], core.mode, 0.08);
    expect(simp.ok).toBe(true);
    const rev = planReversePath(core.doc, ["zig"], core.mode);
    expect(rev.ok).toBe(true);
    if (rev.ok) {
      expect(core.dispatch(rev.command)).toBe(true);
      const revNode = core.doc.nodes["zig"] as ShapeNode;
      if (revNode.geometry.kind === "path") expect(revNode.geometry.d.startsWith("M1 1")).toBe(true);
    }
  });

  it("computes mirror symmetry arms for horizontal, vertical, quad, and mandala modes", () => {
    const stroke = [{ x: 100, y: 50 }, { x: 120, y: 80 }];
    const centre = { x: 400, y: 300 };
    expect(mirroredPoints(stroke, "none", centre)).toHaveLength(1);
    const h = mirroredPoints(stroke, "horizontal", centre);
    expect(h).toHaveLength(2);
    expect(h[1]![0]!.x).toBe(700);
    expect(mirroredPoints(stroke, "vertical", centre)).toHaveLength(2);
    expect(mirroredPoints(stroke, "quad", centre)).toHaveLength(4);
    expect(mirroredPoints(stroke, "mandala", centre)).toHaveLength(8);
  });

  it("supports align to key object keeping selection[0] stationary", () => {
    const a = makeRect("a", 150, 200, 100, 100);
    const b = makeRect("b", 500, 300, 80, 80);
    const core = new EditorCore(makeDoc([a, b]));
    core.select(["a", "b"]);
    expect(alignSelection(core, "left", "key")).toBe(true);
    expect(core.doc.nodes["a"]!.transform.x).toBe(150);
    // a left edge is 150 - 50 = 100; b width is 80 -> b center moves to 140
    expect(core.doc.nodes["b"]!.transform.x).toBe(140);
  });

  it("supports selection inversion, locked/hidden/overlapping filters, and wireframe shortcut", () => {
    const a = { ...makeRect("a", 200, 200, 100, 100), lock: "locked" as const };
    const b = { ...makeRect("b", 230, 210, 100, 100), visible: false };
    const c = makeRect("c", 600, 500, 80, 80);
    const core = new EditorCore(makeDoc([a, b, c]));

    core.select(["a"]);
    expect(selectInvert(core)).toBe(true);
    expect(core.getState().selection).toEqual(["b", "c"]);

    expect(selectByCondition(core, "locked")).toBe(true);
    expect(core.getState().selection).toEqual(["a"]);

    expect(selectByCondition(core, "hidden")).toBe(true);
    expect(core.getState().selection).toEqual(["b"]);

    core.select(["a"]);
    expect(selectByCondition(core, "overlapping")).toBe(true);
    expect(core.getState().selection).toEqual(["a", "b"]);

    expect(handleKey(core, { key: "y", mod: true, shift: true, alt: false })).toBe(true);
    expect(core.getState().wireframe).toBe(true);

    let activeTool = "select";
    expect(handleKey(core, { key: "i", mod: false, shift: false, alt: false }, (t) => { activeTool = t; })).toBe(true);
    expect(activeTool).toBe("eyedropper");
  });
});
