"use client";

import type { Viewport } from "@vash/engine";
import { useEffect, useRef, type RefObject } from "react";

const SIZE = 40;
const DELAY_MS = 180;
const REFRESH_MS = 1000;

/**
 * A heavily blurred copy of the design behind it on the pasteboard, so the floating panels pick up its
 * colours. It copies a tiny version of the scene canvas (about 40 px wide, so cheap) and the browser blurs
 * and scales it.
 */
export function ArtboardGlow({
  scene,
  viewport,
  size,
  version,
}: {
  scene: RefObject<HTMLCanvasElement | null>;
  viewport: Viewport;
  size: { width: number; height: number };
  /** Changes whenever the design does (the document object). */
  version: unknown;
}) {
  const glow = useRef<HTMLCanvasElement>(null);
  const w = size.width * viewport.zoom;
  const h = size.height * viewport.zoom;

  // The latest draw, so the timers below always copy with the current viewport.
  const draw = useRef(() => {});
  useEffect(() => {
    draw.current = () => {
      const from = scene.current;
      const to = glow.current;
      const ctx = to?.getContext("2d");
      if (!from || !to || !ctx || !from.clientWidth || document.hidden) return;
      const dpr = from.width / from.clientWidth;
      to.width = SIZE;
      to.height = Math.max(1, Math.round((SIZE * size.height) / size.width));
      ctx.drawImage(from, viewport.panX * dpr, viewport.panY * dpr, w * dpr, h * dpr, 0, 0, to.width, to.height);
    };
  });

  // Soon after each change, and once a second for what changes without one (photos loading, video frames).
  useEffect(() => {
    const t = window.setTimeout(() => draw.current(), DELAY_MS);
    return () => window.clearTimeout(t);
  }, [version, viewport.panX, viewport.panY, w, h]);
  useEffect(() => {
    const t = window.setInterval(() => draw.current(), REFRESH_MS);
    return () => window.clearInterval(t);
  }, []);

  return (
    <canvas
      ref={glow}
      aria-hidden
      className="pointer-events-none absolute opacity-55 blur-[72px] saturate-150 dark:opacity-35"
      style={{ left: viewport.panX - w * 0.06, top: viewport.panY - h * 0.06, width: w * 1.12, height: h * 1.12 }}
    />
  );
}
