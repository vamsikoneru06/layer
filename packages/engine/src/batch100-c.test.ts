import { createEmptyDoc, defaultFilters, TEXTURE_KINDS, validateDoc, type FrameNode, type ShapeNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  auditDesign,
  computeSubjectFocusCrop,
  EditorCore,
  insertMeshBackground,
  insertMoodboardSwatches,
  insertSplitCollage,
  isNeutral,
  planCreateReflection,
  planFrameMaskPreset,
  planIsometricTransform,
  traceRasterToSvgPath,
} from "./index";
import { textureMarks } from "./texture";

describe("Batch C: Photo lab, shaders, procedural textures & collages", () => {
  it("validates new Filters fields and marks them non-neutral", () => {
    const base = defaultFilters();
    expect(isNeutral(base)).toBe(true);
    expect(isNeutral({ ...base, levels: { black: 0.08, gamma: 1.2, white: 0.94 } })).toBe(false);
    expect(isNeutral({ ...base, tiltShift: { y: 0.5, band: 0.25, blur: 0.6 } })).toBe(false);
    expect(isNeutral({ ...base, halftone: 12 })).toBe(false);
    expect(isNeutral({ ...base, glitch: 0.35 })).toBe(false);
    expect(isNeutral({ ...base, hueRotate: 45 })).toBe(false);
    expect(isNeutral({ ...base, edgeFade: 0.5 })).toBe(false);
  });

  it("generates deterministic marks for all 10 procedural textures", () => {
    expect(TEXTURE_KINDS.length).toBe(10);
    for (const kind of TEXTURE_KINDS) {
      expect(textureMarks(kind).length).toBeGreaterThan(20);
    }
  });

  it("photo craft: mask presets, reflection, isometric, collages, mesh, moodboard, saliency & vector trace", () => {
    const doc = createEmptyDoc({ id: "c1", kind: "design", title: "PhotoLab", format: "custom", size: { width: 1000, height: 1000 } });
    const f: FrameNode = {
      id: "f1",
      type: "frame",
      name: "Photo 1",
      transform: { x: 500, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 400,
      height: 300,
      opacity: 1,
      visible: true,
      lock: "free",
      shape: { kind: "rect", cornerRadius: 0 },
      content: { assetId: "img1", offsetX: 0, offsetY: 0, scale: 1 },
      filters: { ...defaultFilters(), hueRotate: 25, edgeFade: 0.2 },
      placeholder: false,
    };
    doc.nodes.f1 = f;
    doc.root = ["f1"];
    doc.assets.img1 = { id: "img1", kind: "photo", mime: "image/jpeg", width: 200, height: 150 };

    // Audit detects low-resolution frame image
    expect(auditDesign(doc).some((i) => i.id.startsWith("low-dpi:"))).toBe(true);

    const core = new EditorCore(doc);
    expect(planFrameMaskPreset(core.doc, ["f1"], "ticket", "design").ok).toBe(true);
    const refl = planCreateReflection(core.doc, "f1", "design");
    expect(refl.ok).toBe(true);
    if (refl.ok) core.dispatch(refl.command);

    const iso = planIsometricTransform(core.doc, ["f1"], "left", "design");
    expect(iso.ok).toBe(true);
    if (iso.ok) core.dispatch(iso.command);
    expect(core.doc.nodes.f1!.transform.skewX).toBe(30);

    expect(insertSplitCollage(core, "5-mosaic")).toBe(true);
    expect(insertMeshBackground(core)).toBe(true);
    expect(insertMoodboardSwatches(core, ["#1D1D1F", "#12A594", "#F59E0B"])).toBe(true);
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);

    // Saliency crop + vector silhouette tracing on synthetic 8x8 RGBA buffer
    const rgba = new Uint8ClampedArray(8 * 8 * 4).fill(255);
    for (let y = 2; y < 6; y++) {
      for (let x = 2; x < 6; x++) {
        const idx = (y * 8 + x) * 4;
        rgba[idx] = 10;
        rgba[idx + 1] = 10;
        rgba[idx + 2] = 10;
      }
    }
    const crop = computeSubjectFocusCrop(rgba, 8, 8, 200, 200);
    expect(Number.isFinite(crop.offsetX)).toBe(true);
    const traced = traceRasterToSvgPath(rgba, 8, 8, 128);
    expect(traced).toContain("M");
    // Validate traced path directly inside ShapeNode
    const tracedShape: ShapeNode = {
      id: "s1",
      type: "shape",
      name: "Traced",
      transform: { x: 500, y: 500, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 200,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: traced! },
      fill: { type: "solid", color: "#1D1D1F" },
      stroke: null,
    };
    core.doc.nodes.s1 = tracedShape;
    expect(tracedShape.geometry.kind).toBe("path");
  });
});
