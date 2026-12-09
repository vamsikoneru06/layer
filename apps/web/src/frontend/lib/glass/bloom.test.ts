import { describe, expect, it } from "vitest";
import { flowerSeeds } from "./bloom";

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe("flowerSeeds", () => {
  it("spreads the flowers around the press, each within reach of the button", () => {
    const seeds = flowerSeeds(8, seeded(7));
    expect(seeds).toHaveLength(8);
    for (const [i, s] of seeds.entries()) {
      // Each keeps to its own slice of the circle, give or take the jitter.
      expect(Math.abs(s.angle - (i / 8) * Math.PI * 2)).toBeLessThanOrEqual(0.35);
      expect(s.dist).toBeGreaterThanOrEqual(34);
      expect(s.dist).toBeLessThanOrEqual(80);
      expect(s.size).toBeGreaterThanOrEqual(7);
      expect(s.size).toBeLessThanOrEqual(12);
      expect([0, 1, 2]).toContain(s.tone);
    }
  });

  it("is the same for the same random numbers", () => {
    expect(flowerSeeds(5, seeded(3))).toEqual(flowerSeeds(5, seeded(3)));
  });
});
