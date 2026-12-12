import { describe, expect, it } from "vitest";
import { fitViewport, pinchViewport, toScreen, toWorld, zoomAt, ZOOM_MAX } from "./viewport";

describe("viewport", () => {
  it("maps between artboard and screen space", () => {
    const v = { zoom: 0.5, panX: 100, panY: 40 };
    expect(toScreen(v, { x: 200, y: 100 })).toEqual({ x: 200, y: 90 });
    expect(toWorld(v, { x: 200, y: 90 })).toEqual({ x: 200, y: 100 });
  });

  it("fits and centres the artboard with padding", () => {
    // 1080×1920 story in an 800×600 view with 40 px padding: height limits, zoom = 520 / 1920.
    const v = fitViewport({ width: 800, height: 600 }, { width: 1080, height: 1920 }, 40);
    expect(v.zoom).toBeCloseTo(520 / 1920);
    expect(v.panY).toBeCloseTo(40);
    expect(v.panX).toBeCloseTo((800 - 1080 * v.zoom) / 2);
  });

  it("zooms about a screen point, keeping that point fixed, within limits", () => {
    const v = { zoom: 1, panX: 0, panY: 0 };
    const z = zoomAt(v, { x: 100, y: 100 }, 2);
    expect(z.zoom).toBe(2);
    expect(toWorld(z, { x: 100, y: 100 })).toEqual({ x: 100, y: 100 });
    expect(zoomAt(v, { x: 0, y: 0 }, 1000).zoom).toBe(8);
    expect(zoomAt(v, { x: 0, y: 0 }, 0.0001).zoom).toBe(0.05);
  });
});

describe("pinchViewport", () => {
  const start = { zoom: 1, panX: 0, panY: 0 };

  it("zooms by how far the fingers spread, keeping the point between them still", () => {
    const v = pinchViewport(start, { x: 90, y: 100 }, { x: 110, y: 100 }, { x: 80, y: 100 }, { x: 120, y: 100 });
    expect(v.zoom).toBeCloseTo(2);
    // The artboard point under the fingers (100, 100) is still under them.
    expect(toScreen(v, { x: 100, y: 100 })).toEqual({ x: 100, y: 100 });
  });

  it("pans with the fingers when they move together", () => {
    const v = pinchViewport(start, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 30, y: 40 }, { x: 80, y: 40 });
    expect(v).toEqual({ zoom: 1, panX: 30, panY: 40 });
  });

  it("stays within the zoom limits", () => {
    const v = pinchViewport(start, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 1000, y: 0 });
    expect(v.zoom).toBe(ZOOM_MAX);
  });
});
