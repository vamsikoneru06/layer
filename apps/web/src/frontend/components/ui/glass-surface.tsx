"use client";

import { useEffect, useRef } from "react";
import type { GlassVariant } from "@/frontend/lib/glass/renderer";
import { attachGlass } from "@/frontend/lib/glass/surface";

/**
 * The WebGL glass behind a button's label. Put it first inside an element with the `glass-btn` class; it
 * draws that element's glass and plays the click effect. Until it has drawn (or if WebGL isn't there),
 * the element shows its CSS glass instead.
 */
export function GlassSurface({ variant }: { variant: GlassVariant }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    return attachGlass(canvas, host, variant);
  }, [variant]);
  return <canvas ref={ref} aria-hidden className="glass-gl" />;
}
