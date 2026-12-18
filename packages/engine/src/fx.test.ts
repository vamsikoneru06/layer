import type { FxKind } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { FX_PRESETS, fxPresetMeta, fxShakeOffset } from "./fx";

const EXPECTED_ACTIVE_FX: readonly FxKind[] = [
  "glow",
  "halation",
  "streak",
  "prism",
  "rays",
  "glitch",
  "scanlines",
  "kaleido",
  "shake",
  "film",
  "duotone",
  "mosaic",
  "halftone",
  "leak",
  "vhs",
  "vignette",
  "zoomblur",
  "neon",
  "snow",
  "rain",
  "confetti",
  "chromakey",
  "pixelate",
  "sepia",
  "invert",
  "posterize",
  "letterbox",
  "rgb-split",
  "vignette-pulse",
];

describe("fx presets & deterministic shake math", () => {
  it("provides metadata for every active effect kind", () => {
    expect(FX_PRESETS.map((p) => p.kind).sort()).toEqual([...EXPECTED_ACTIVE_FX].sort());
    for (const kind of EXPECTED_ACTIVE_FX) {
      const meta = fxPresetMeta(kind);
      expect(meta?.label).not.toMatch(/^S_/);
      expect(meta?.defaultIntensity).toBeGreaterThan(0);
    }
  });

  it("computes deterministic multi-octave shake and zero offset when inactive", () => {
    expect(fxShakeOffset(null, 500)).toEqual({ dx: 0, dy: 0, scale: 1, rotationDeg: 0 });
    expect(fxShakeOffset({ kind: "glow", intensity: 0.8, secondary: 0.5, color: "#FFFFFF" }, 500)).toEqual({
      dx: 0,
      dy: 0,
      scale: 1,
      rotationDeg: 0,
    });

    const a = fxShakeOffset({ kind: "shake", intensity: 0.6, secondary: 0.5, color: "#FFFFFF" }, 450, 1080);
    const b = fxShakeOffset({ kind: "shake", intensity: 0.6, secondary: 0.5, color: "#FFFFFF" }, 450, 1080);
    expect(a).toEqual(b);
    expect(a.scale).toBeGreaterThan(1);
    expect(Math.hypot(a.dx, a.dy)).toBeGreaterThan(0);
  });
});
