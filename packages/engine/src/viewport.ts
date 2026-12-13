import type { Point } from "./math";

/** screen = artboard × zoom + pan, in CSS pixels relative to the canvas element. */
export interface Viewport {
  zoom: number;
  panX: number;
  panY: number;
}

export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 8;

export const toScreen = (v: Viewport, p: Point): Point => ({ x: p.x * v.zoom + v.panX, y: p.y * v.zoom + v.panY });
export const toWorld = (v: Viewport, p: Point): Point => ({ x: (p.x - v.panX) / v.zoom, y: (p.y - v.panY) / v.zoom });

/** The zoom that shows the whole artboard inside the view with `padding` on every side, centred. */
export function fitViewport(view: { width: number; height: number }, artboard: { width: number; height: number }, padding = 48): Viewport {
  const zoom = clampZoom(Math.min((view.width - padding * 2) / artboard.width, (view.height - padding * 2) / artboard.height));
  return { zoom, panX: (view.width - artboard.width * zoom) / 2, panY: (view.height - artboard.height * zoom) / 2 };
}

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** Change zoom to `zoom` while keeping the artboard point under `screen` where it is. */
export function zoomAt(v: Viewport, screen: Point, zoom: number): Viewport {
  const next = clampZoom(zoom);
  const anchor = toWorld(v, screen);
  return { zoom: next, panX: screen.x - anchor.x * next, panY: screen.y - anchor.y * next };
}

/**
 * Two fingers moved from `a0`, `b0` to `a1`, `b1`: zoom by how far they spread or pinched, about the point
 * between them, and pan as that point moved. `start` is the view when the fingers went down, so the artboard
 * point that was under the fingers stays under them.
 */
export function pinchViewport(start: Viewport, a0: Point, b0: Point, a1: Point, b1: Point): Viewport {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
  const m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
  const zoomed = zoomAt(start, m0, start.zoom * (d1 / d0));
  return { zoom: zoomed.zoom, panX: zoomed.panX + m1.x - m0.x, panY: zoomed.panY + m1.y - m0.y };
}
