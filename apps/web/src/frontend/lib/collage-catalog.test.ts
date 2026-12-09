import { LIMITS, validatePathData } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { MARK_PIECES, PAPER_PIECES, TEXTURE_PIECES } from "./collage-catalog";

const ALL = [...PAPER_PIECES, ...MARK_PIECES, ...TEXTURE_PIECES];
const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;

describe("collage catalogue", () => {
  it("has unique ids, names and positive sizes", () => {
    expect(new Set(ALL.map((p) => p.id)).size).toBe(ALL.length);
    for (const { id, spec } of ALL) {
      expect(spec.name.trim().length, id).toBeGreaterThan(0);
      expect(spec.width, id).toBeGreaterThan(0);
      expect(spec.height, id).toBeGreaterThan(0);
    }
  });

  it("uses valid paths that stay inside the unit box", () => {
    for (const { id, spec } of ALL) {
      if (spec.geometry.kind !== "path") continue;
      expect(validatePathData(spec.geometry.d, LIMITS.pathChars), id).toEqual({ ok: true });
      for (const n of spec.geometry.d.match(NUMBER) ?? []) expect(Number(n) >= 0 && Number(n) <= 1, `${id}: ${n}`).toBe(true);
    }
  });

  it("draws every piece with a fill, a stroke or a texture", () => {
    for (const { id, spec } of ALL) expect(Boolean(spec.fill || spec.stroke || spec.texture), id).toBe(true);
  });

  it("makes textures full-page, multiplied and see-through, within the schema's scale limits", () => {
    for (const { id, spec } of TEXTURE_PIECES) {
      expect(spec.fullBleed, id).toBe(true);
      expect(spec.blend, id).toBe("multiply");
      expect(spec.opacity!, id).toBeLessThanOrEqual(0.4);
    }
    for (const { spec } of ALL) {
      if (spec.texture) {
        expect(spec.texture.scale).toBeGreaterThanOrEqual(LIMITS.textureScaleMin);
        expect(spec.texture.scale).toBeLessThanOrEqual(LIMITS.textureScaleMax);
      }
    }
  });
});
