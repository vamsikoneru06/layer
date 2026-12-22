import { describe, expect, it } from "vitest";
import { wheelToSideways } from "./wheel-scroll";

const strip = { scrollLeft: 50, scrollWidth: 400, clientWidth: 200 };

describe("wheelToSideways", () => {
  it("turns a vertical wheel turn into a sideways scroll", () => {
    expect(wheelToSideways(strip, 0, 40)).toBe(40);
    expect(wheelToSideways(strip, 0, -40)).toBe(-40);
  });

  it("leaves trackpad sideways swipes alone", () => {
    expect(wheelToSideways(strip, 30, 10)).toBe(0);
  });

  it("does nothing when the strip fits", () => {
    expect(wheelToSideways({ scrollLeft: 0, scrollWidth: 200, clientWidth: 200 }, 0, 40)).toBe(0);
  });

  it("lets the page scroll once the strip is at its end", () => {
    expect(wheelToSideways({ ...strip, scrollLeft: 0 }, 0, -40)).toBe(0);
    expect(wheelToSideways({ ...strip, scrollLeft: 200 }, 0, 40)).toBe(0);
  });
});
