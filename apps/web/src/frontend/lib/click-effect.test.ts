import { describe, expect, it } from "vitest";
import { clickEffectFrom } from "./click-effect";

describe("clickEffectFrom", () => {
  it("keeps a known choice", () => {
    expect(clickEffectFrom("flowers")).toBe("flowers");
    expect(clickEffectFrom("none")).toBe("none");
    expect(clickEffectFrom("ripples")).toBe("ripples");
  });

  it("reads anything else as ripples", () => {
    for (const v of [null, undefined, "", "Flowers", "confetti", "<script>"]) expect(clickEffectFrom(v)).toBe("ripples");
  });
});
