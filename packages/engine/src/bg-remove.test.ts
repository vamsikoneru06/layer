import { describe, expect, it } from "vitest";
import { removeBackgroundFromImageData } from "./bg-remove";

describe("removeBackgroundFromImageData", () => {
  it("removes edge-connected background while preserving an interior highlight matching the backdrop", () => {
    // 10x10 white backdrop, dark 6x6 subject square at (2..7, 2..7) with a 2x2 white interior island at (4..5, 4..5).
    const w = 10, h = 10;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inSubject = x >= 2 && x <= 7 && y >= 2 && y <= 7;
        const inIsland = x >= 4 && x <= 5 && y >= 4 && y <= 5;
        const white = !inSubject || inIsland;
        src[i] = white ? 250 : 20;
        src[i + 1] = white ? 250 : 20;
        src[i + 2] = white ? 250 : 25;
        src[i + 3] = 255;
      }
    }

    const out = removeBackgroundFromImageData(src, w, h, { tolerance: 30, softness: 20 });
    // Corner (0,0) backdrop becomes transparent.
    expect(out[3]).toBe(0);
    // Dark subject ring (2,2) stays opaque.
    expect(out[(2 * w + 2) * 4 + 3]).toBe(255);
    // Interior white island (4,4) is unreachable from edges, so it stays opaque.
    expect(out[(4 * w + 4) * 4 + 3]).toBe(255);
  });
});
