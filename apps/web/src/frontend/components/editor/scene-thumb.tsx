"use client";

import type { Editor } from "@vash/engine";
import type { Doc, Scene } from "@vash/schema";
import { useEffect, useRef } from "react";

const transitionMs = (t: Scene["enter"]) => (t.kind === "none" ? 0 : t.durationMs);

/**
 * The moment a scene's preview shows, in timeline milliseconds: the middle of the part that holds
 * still, after its enter transition and before its exit one. `start` is where the scene begins.
 */
export function thumbMoment(scene: Scene, start: number): number {
  const enter = transitionMs(scene.enter);
  const hold = Math.max(0, scene.durationMs - enter - transitionMs(scene.exit));
  // Never on the scene's last millisecond or past it, which would show the next scene.
  return Math.min(start + enter + hold / 2, start + scene.durationMs - 1);
}

/**
 * A small still of the timeline at `at` ms, sized to the artboard's aspect ratio. Redraws when the
 * document changes, and when `loaded` changes (photos and clips arriving after the first draw).
 */
export function SceneThumb({ editor, doc, at, height, loaded = 0 }: { editor: Editor; doc: Doc; at: number; height: number; loaded?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width: artW, height: artH } = doc.artboard;
  const cssWidth = Math.max(1, Math.round((height * artW) / artH));

  // One repaint per frame at most: a burst of edits schedules a single draw.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(cssWidth * dpr);
      const h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const k = h / artH;
      editor.renderFrame(ctx, at, [k, 0, 0, k, 0, 0], dpr);
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, doc, at, height, cssWidth, artH, loaded]);

  return <canvas ref={ref} aria-hidden style={{ width: cssWidth, height }} className="flex-none rounded-[5px] bg-black" />;
}
