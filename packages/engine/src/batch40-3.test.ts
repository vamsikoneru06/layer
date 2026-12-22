import { createEmptyDoc, defaultFilters, validateDoc, type Doc, type FrameNode, type Node, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { buildZip, computeHistogram, EditorCore, extractPhotoPaletteFromRgba, isNeutral } from "./index";

function makeDoc(nodes: Node[] = []): Doc {
  const doc = createEmptyDoc({ id: "b3", kind: "design", title: "Batch 3", format: "custom", size: { width: 800, height: 600 } });
  for (const n of nodes) doc.nodes[n.id] = n;
  doc.root = nodes.map((n) => n.id);
  return doc;
}

describe("Batch 3: Photo Lab, Effects & Batch Export", () => {
  it("validates splitTone, chromatic, posterize, threshold, invert, sepia, frame border, and new patterns", () => {
    const f: FrameNode = {
      id: "f1",
      type: "frame",
      name: "Photo",
      transform: { x: 400, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 400,
      height: 300,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 12 },
      content: null,
      placeholder: true,
      border: { color: "#FFFFFF", width: 8 },
      filters: {
        ...defaultFilters(),
        splitTone: { highlights: "#FFE8B3", shadows: "#1E3A5F", balance: 0.2 },
        chromatic: 0.35,
        posterize: 6,
        threshold: 0.55,
        invert: true,
        sepia: 0.4,
      },
    };
    const s: ShapeNode = {
      id: "s1",
      type: "shape",
      name: "Chevron",
      transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 150,
      height: 150,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "pattern", pattern: "chevron", color: "#111111", background: "#FFFFFF", scale: 1, angle: 0 },
      stroke: null,
    };
    expect(isNeutral(f.filters)).toBe(false);
    expect(validateDoc(makeDoc([f, s]))).toEqual({ ok: true, doc: expect.any(Object) });
  });

  it("computes normalised RGB & luminance histograms and extracts dominant photo palette", () => {
    // 4 solid red pixels + 4 solid blue pixels
    const pixels = new Uint8ClampedArray([
      250, 20, 20, 255, 250, 20, 20, 255, 250, 20, 20, 255, 250, 20, 20, 255,
      20, 40, 240, 255, 20, 40, 240, 255, 20, 40, 240, 255, 20, 40, 240, 255,
    ]);
    const hist = computeHistogram(pixels, 16);
    expect(hist.r).toHaveLength(16);
    expect(Math.max(...hist.r)).toBeLessThanOrEqual(1);
    const palette = extractPhotoPaletteFromRgba(pixels, 4);
    expect(palette).toHaveLength(2);
    expect(palette[0]).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("tracks compareOriginal chrome toggle on EditorCore without polluting history", () => {
    const core = new EditorCore(makeDoc());
    expect(core.getState().compareOriginal).toBe(false);
    core.setChrome({ compareOriginal: true });
    expect(core.getState().compareOriginal).toBe(true);
    expect(core.getState().canUndo).toBe(false);
  });

  it("builds valid stored PKZIP archives in memory", () => {
    const a = new TextEncoder().encode("hello");
    const b = new TextEncoder().encode("world!");
    const zip = buildZip([
      { name: "page-1.txt", data: a },
      { name: "page-2.txt", data: b },
    ]);
    // Starts with PK\x03\x04 local header and ends with PK\x05\x06 EOCD record
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);
    const eocd = zip.slice(-22);
    expect(eocd[0]).toBe(0x50);
    expect(eocd[1]).toBe(0x4b);
    expect(eocd[2]).toBe(0x05);
    expect(eocd[3]).toBe(0x06);
  });
});
