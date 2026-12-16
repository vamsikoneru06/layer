"use client";

import { BRUSH_LOOKS, type BrushKind, type DrawSettings, type Editor } from "@vash/engine";
import { Eraser, Highlighter, PenLine, Brush } from "lucide-react";
import { ColorField, Segmented, Slider } from "./fields";

type DrawChoice = BrushKind | "eraser";

const CHOICES = [
  { value: "pen", label: "Pen", icon: <PenLine aria-hidden /> },
  { value: "marker", label: "Marker", icon: <Brush aria-hidden /> },
  { value: "highlighter", label: "Highlighter", icon: <Highlighter aria-hidden /> },
  { value: "eraser", label: "Eraser", icon: <Eraser aria-hidden /> },
] as const;

const px = (v: number) => `${Math.round(v)} px`;

/**
 * The draw tool's options, shown over the canvas while it is on: which brush, its colour, width and smoothing, or
 * the eraser's size. Each stroke is a layer of its own; the eraser cuts strokes and lines where it passes.
 */
export function DrawPanel({ editor }: { editor: Editor }) {
  const settings = editor.draw();
  const set = (next: Partial<DrawSettings>) => editor.setDraw({ ...settings, ...next });
  const choice: DrawChoice = settings.mode === "eraser" ? "eraser" : settings.brush.kind;

  const pick = (next: DrawChoice) => {
    if (next === "eraser") return set({ mode: "eraser" });
    // A new brush starts at its usual width; going back to the same one keeps the width you set.
    const width = next === settings.brush.kind ? settings.brush.width : BRUSH_LOOKS[next].width;
    set({ mode: "brush", brush: { ...settings.brush, kind: next, width } });
  };

  return (
    <div role="group" aria-label="Draw options" className="glass-panel flex w-[260px] flex-col gap-3 rounded-[16px] p-3 text-[13px]">
      <Segmented<DrawChoice> name="Brush" value={choice} options={[...CHOICES]} onChange={pick} />
      {settings.mode === "eraser" ? (
        <Slider label="Eraser size" value={settings.eraserSize} min={4} max={120} step={1} readout={px} valueText={px} onChange={(eraserSize) => set({ eraserSize })} />
      ) : (
        <>
          <ColorField name="Brush colour" value={settings.brush.color} onChange={(color) => set({ brush: { ...settings.brush, color } })} />
          <Slider
            label="Width"
            value={settings.brush.width}
            min={1}
            max={80}
            step={1}
            readout={px}
            valueText={px}
            onChange={(width) => set({ brush: { ...settings.brush, width } })}
          />
          <Slider label="Smoothing" value={settings.brush.smoothing} min={0} max={1} step={0.05} onChange={(smoothing) => set({ brush: { ...settings.brush, smoothing } })} />
        </>
      )}
      <p className="text-[12px] text-muted">{settings.mode === "eraser" ? "Drag across strokes and lines to erase them." : "Drag on the canvas to draw. Each stroke is its own layer."} Press Esc or V when done.</p>
    </div>
  );
}
