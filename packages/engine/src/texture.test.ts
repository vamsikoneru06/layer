import { TEXTURE_KINDS } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { recordingContext } from "./recording-ctx";
import { paintTile, seeded, texturePattern, textureMarks, TILE_PX, wrapped, type Mark } from "./texture";

describe("seeded", () => {
  it("repeats the same sequence for the same seed, in 0..1", () => {
    const a = seeded(42);
    const b = seeded(42);
    const xs = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(xs).size).toBe(50);
  });
});

describe("textureMarks", () => {
  it("is the same on every call, so a texture never shimmers between redraws", () => {
    for (const kind of TEXTURE_KINDS) expect(textureMarks(kind)).toEqual(textureMarks(kind));
  });

  it("gives every kind marks anchored inside the tile, with visible alpha", () => {
    for (const kind of TEXTURE_KINDS) {
      const marks = textureMarks(kind);
      expect(marks.length).toBeGreaterThan(10);
      for (const m of marks) {
        expect(m.alpha).toBeGreaterThan(0);
        expect(m.alpha).toBeLessThanOrEqual(1);
        if (m.kind !== "band") expect(m.x).toBeGreaterThanOrEqual(0);
        expect(m.y).toBeGreaterThanOrEqual(0);
        expect(m.y).toBeLessThanOrEqual(TILE_PX);
      }
    }
  });

  it("lays halftone dots on a screen whose step divides the tile, larger in darker tones", () => {
    const dots = textureMarks("halftone").filter((m): m is Extract<Mark, { kind: "dot" }> => m.kind === "dot");
    expect(dots).toHaveLength((TILE_PX / 16) ** 2);
    const radii = dots.map((d) => d.r);
    expect(Math.max(...radii)).toBeGreaterThan(Math.min(...radii) * 2);
  });
});

describe("wrapped", () => {
  it("draws a mark inside the tile once", () => {
    expect(wrapped({ kind: "dot", x: 100, y: 100, r: 4, alpha: 1 })).toEqual([{ dx: 0, dy: 0 }]);
  });

  it("repeats a mark that crosses an edge one tile away, and a corner mark four times", () => {
    expect(wrapped({ kind: "dot", x: 2, y: 100, r: 4, alpha: 1 })).toEqual([{ dx: 0, dy: 0 }, { dx: TILE_PX, dy: 0 }]);
    expect(wrapped({ kind: "square", x: TILE_PX - 1, y: TILE_PX - 1, size: 2, alpha: 1 })).toHaveLength(4);
  });

  it("only wraps a band vertically", () => {
    expect(wrapped({ kind: "band", y: TILE_PX - 1, height: 3, alpha: 1 })).toEqual([{ dx: 0, dy: 0 }, { dx: 0, dy: -TILE_PX }]);
  });
});

describe("paintTile", () => {
  it("paints in the texture colour and resets the alpha", () => {
    const { ctx, calls } = recordingContext();
    paintTile(ctx, "scanlines", "#112233");
    expect(calls).toContainEqual({ op: "set:fillStyle", args: ["#112233"] });
    expect(calls.filter((c) => c.op === "fillRect").length).toBeGreaterThanOrEqual(TILE_PX / 8);
    expect(calls.at(-1)).toEqual({ op: "set:globalAlpha", args: [1] });
  });
});

describe("texturePattern", () => {
  it("is null where no canvas can be made, so rendering skips the texture", () => {
    const { ctx } = recordingContext();
    expect(texturePattern(ctx, { kind: "grain", color: "#000000", scale: 1 })).toBeNull();
  });
});
