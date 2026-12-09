import { EXPORT_MAX_SIDE } from "@vash/engine";
import { describe, expect, it } from "vitest";
import { presentScale, slideForKey } from "./present";

describe("presentScale", () => {
  it("fills a matching screen at its pixel density", () => {
    expect(presentScale({ width: 1920, height: 1080 }, { width: 1920, height: 1080 }, 1)).toBe(1);
    expect(presentScale({ width: 1920, height: 1080 }, { width: 1440, height: 900 }, 2)).toBe(1.5);
  });

  it("fits the tighter side, so a tall page on a wide screen is limited by the height", () => {
    expect(presentScale({ width: 1080, height: 1920 }, { width: 1920, height: 1080 }, 1)).toBeCloseTo(1080 / 1920);
  });

  it("never asks for more than the export size limit", () => {
    const s = presentScale({ width: 2560, height: 1440 }, { width: 7680, height: 4320 }, 3);
    expect(2560 * s).toBeLessThanOrEqual(EXPORT_MAX_SIDE);
  });
});

describe("slideForKey", () => {
  it("moves forward and back, and stays within the slides", () => {
    expect(slideForKey("ArrowRight", 0, 3)).toBe(1);
    expect(slideForKey(" ", 2, 3)).toBe(2);
    expect(slideForKey("ArrowLeft", 0, 3)).toBe(0);
    expect(slideForKey("PageUp", 2, 3)).toBe(1);
  });

  it("jumps to the first and last slide", () => {
    expect(slideForKey("Home", 2, 3)).toBe(0);
    expect(slideForKey("End", 0, 3)).toBe(2);
  });

  it("ignores other keys", () => {
    expect(slideForKey("a", 1, 3)).toBeNull();
    expect(slideForKey("Escape", 1, 3)).toBeNull();
  });
});
