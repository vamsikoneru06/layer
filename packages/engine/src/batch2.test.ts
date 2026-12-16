import { createEmptyDoc, defaultFilters, parseDoc, type Doc, type FrameNode, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { createBlob, generateBlobPath, insertBlob } from "./blob";
import { photoRetouchCommand, planRecognizeShape, recognizeDoodle, strokeNode } from "./draw";
import { EditorCore } from "./editor-core";
import { isNeutral } from "./filters";
import { runPlan } from "./edit-ops";
import { createTable, insertTable } from "./table";

function docWithPhoto(): Doc {
  const doc = createEmptyDoc({ id: "d1", kind: "design", title: "Test", format: "custom", size: { width: 800, height: 800 } });
  doc.assets.a1 = { id: "a1", kind: "photo", mime: "image/jpeg", width: 1000, height: 800 };
  const frame: FrameNode = {
    id: "f1",
    type: "frame",
    name: "Photo",
    transform: { x: 400, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 400,
    height: 400,
    opacity: 1,
    visible: true,
    lock: "free",
    shape: { kind: "rect", cornerRadius: 0 },
    content: { assetId: "a1", offsetX: 0, offsetY: 0, scale: 1 },
    filters: defaultFilters(),
    placeholder: false,
  };
  doc.nodes.f1 = frame;
  doc.root = ["f1"];
  return doc;
}

describe("blob generator", () => {
  it("builds a deterministic valid closed SVG path", () => {
    const a = generateBlobPath(6, 0.35, 7);
    const b = generateBlobPath(6, 0.35, 7);
    expect(a).toBe(b);
    expect(a.startsWith("M")).toBe(true);
    expect(a.endsWith("Z")).toBe(true);
  });

  it("inserts a valid blob shape node", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "T", format: "ig-post" }));
    expect(insertBlob(core, { lobes: 5, irregularity: 0.4, seed: 3 })).toBe(true);
    const parsed = parseDoc(core.doc);
    expect(parsed.ok).toBe(true);
    expect(createBlob(core.doc).geometry.kind).toBe("path");
  });
});

describe("editable tables", () => {
  it("inserts a valid TableNode and preserves structure on parseDoc", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d1", kind: "design", title: "T", format: "ig-post" }));
    expect(insertTable(core, { rows: 3, cols: 4 })).toBe(true);
    const parsed = parseDoc(core.doc);
    expect(parsed.ok).toBe(true);
    const t = createTable(core.doc, { rows: 3, cols: 4 });
    expect(t.rows).toHaveLength(3);
    expect(t.rows[0]).toHaveLength(4);
  });
});

describe("blur & pixelate brush + selective colour", () => {
  it("records blur, pixelate and restore retouch strokes in photo coordinates", () => {
    const doc = docWithPhoto();
    const cmd1 = photoRetouchCommand(doc, "f1", [{ x: 350, y: 350 }, { x: 450, y: 450 }], 20, "blur");
    expect(cmd1?.type).toBe("update");
    const core = new EditorCore(doc);
    expect(core.dispatch(cmd1!)).toBe(true);
    const cmd2 = photoRetouchCommand(core.doc, "f1", [{ x: 400, y: 400 }], 20, "pixelate");
    expect(core.dispatch(cmd2!)).toBe(true);
    expect((core.doc.nodes.f1 as FrameNode).retouch).toHaveLength(2);
    expect(parseDoc(core.doc).ok).toBe(true);
  });

  it("treats non-zero selective colour adjustments as non-neutral", () => {
    const base = docWithPhoto().nodes.f1 as FrameNode;
    expect(isNeutral(base.filters)).toBe(true);
    expect(isNeutral({ ...base.filters, selective: { reds: { hue: 0.3, saturation: 0, lightness: 0 } } })).toBe(false);
    expect(isNeutral({ ...base.filters, selective: { reds: { hue: 0, saturation: 0, lightness: 0 } } })).toBe(true);
  });
});

describe("doodle shape recognition", () => {
  it("recognises a straight line, circle and rectangle", () => {
    const linePts = Array.from({ length: 12 }, (_, i) => ({ x: 100 + i * 20, y: 200 + (i % 2) }));
    expect(recognizeDoodle(linePts)?.kind).toBe("line");

    const circlePts = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return { x: 300 + Math.cos(a) * 80, y: 300 + Math.sin(a) * 80 };
    });
    expect(recognizeDoodle(circlePts)?.kind).toBe("ellipse");

    const rectPts = [
      { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 300, y: 100 },
      { x: 300, y: 150 }, { x: 300, y: 200 },
      { x: 200, y: 200 }, { x: 100, y: 200 },
      { x: 100, y: 150 }, { x: 101, y: 102 },
    ];
    expect(recognizeDoodle(rectPts)?.kind).toBe("rect");
  });

  it("converts a selected doodle stroke into a clean shape layer", () => {
    const circlePts = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return { x: 300 + Math.cos(a) * 80, y: 300 + Math.sin(a) * 80 };
    });
    const stroke = strokeNode(circlePts, { kind: "pen", color: "#1D1D1F", width: 6, smoothing: 0.4 }, 1, "s1")!;
    const doc = createEmptyDoc({ id: "d1", kind: "design", title: "T", format: "ig-post" });
    doc.nodes.s1 = stroke;
    doc.root = ["s1"];
    const core = new EditorCore(doc);
    expect(runPlan(core, planRecognizeShape(core.doc, ["s1"], "design"))).toBe(true);
    expect((core.doc.nodes.s1 as ShapeNode).geometry.kind).toBe("ellipse");
  });
});
