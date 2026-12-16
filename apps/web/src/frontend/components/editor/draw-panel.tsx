"use client";

import { BRUSH_LOOKS, type BrushKind, type DrawSettings, type Editor, type MirrorMode } from "@vash/engine";
import { Eraser, Highlighter, PenLine, Brush } from "lucide-react";
import { ColorField, Row, Segmented, SelectField, Slider, Switch } from "./fields";

type DrawChoice = BrushKind | "eraser";

const CHOICES = [
  { value: "pen", label: "Pen", icon: <PenLine aria-hidden /> },
  { value: "marker", label: "Marker", icon: <Brush aria-hidden /> },
  { value: "highlighter", label: "Highlighter", icon: <Highlighter aria-hidden /> },
  { value: "eraser", label: "Erase / Fix", icon: <Eraser aria-hidden /> },
] as const;

const MIRRORS: readonly { value: MirrorMode; label: string }[] = [
  { value: "none", label: "Off" },
  { value: "horizontal", label: "Left / Right" },
  { value: "vertical", label: "Top / Bottom" },
  { value: "quad", label: "4-way mirror" },
  { value: "mandala", label: "Radial mandala" },
];

const px = (v: number) => `${Math.round(v)} px`;

type EraseTarget = "eraser" | "photo-erase" | "photo-blur" | "photo-pixelate" | "photo-restore";
const TARGETS = [
  { value: "eraser", label: "Lines" },
  { value: "photo-erase", label: "Erase" },
  { value: "photo-blur", label: "Blur" },
  { value: "photo-pixelate", label: "Pixel" },
  { value: "photo-restore", label: "Restore" },
] as const;

const HINTS: Record<DrawSettings["mode"], string> = {
  brush: "Drag on the canvas to draw. Each stroke is its own layer.",
  eraser: "Drag across strokes and lines to erase them.",
  "photo-erase": "Drag over a photo to paint parts of it away.",
  "photo-blur": "Drag over a photo to blur parts of it.",
  "photo-pixelate": "Drag over a photo to pixelate parts of it.",
  "photo-restore": "Drag over a photo to bring back erased, blurred or pixelated parts.",
};

/**
 * The draw tool's options, shown over the canvas while it is on: which brush, its colour, width and smoothing, or
 * the eraser/retouch brush size. Each stroke is a layer of its own; the eraser cuts strokes and lines where it passes.
 */
export function DrawPanel({ editor }: { editor: Editor }) {
  const settings = editor.draw();
  const set = (next: Partial<DrawSettings>) => editor.setDraw({ ...settings, ...next });
  const choice: DrawChoice = settings.mode === "brush" ? settings.brush.kind : "eraser";

  const pick = (next: DrawChoice) => {
    if (next === "eraser") return set({ mode: settings.mode === "brush" ? "eraser" : settings.mode });
    // A new brush starts at its usual width; going back to the same one keeps the width you set.
    const width = next === settings.brush.kind ? settings.brush.width : BRUSH_LOOKS[next].width;
    set({ mode: "brush", brush: { ...settings.brush, kind: next, width } });
  };

  return (
    <div role="group" aria-label="Draw options" className="glass-panel flex w-[280px] flex-col gap-3 rounded-[16px] p-3 text-[13px]">
      <Segmented<DrawChoice> name="Brush" value={choice} options={[...CHOICES]} onChange={pick} />
      {settings.mode !== "brush" && <Segmented<EraseTarget> name="Retouch mode" value={settings.mode} options={[...TARGETS]} onChange={(mode) => set({ mode })} />}
      {settings.mode !== "brush" ? (
        <Slider label="Brush size" value={settings.eraserSize} min={4} max={120} step={1} readout={px} valueText={px} onChange={(eraserSize) => set({ eraserSize })} />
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
          <Row label="Snap to shape">
            <Switch label="Recognise shapes" checked={Boolean(settings.snapToShape)} onChange={(snapToShape) => set({ snapToShape })} />
          </Row>
          <Row label="Symmetry">
            <SelectField name="Drawing symmetry" value={settings.mirror ?? "none"} onChange={(mirror) => set({ mirror: mirror as MirrorMode })}>
              {MIRRORS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </SelectField>
          </Row>
        </>
      )}
      <p className="text-[12px] text-muted">{HINTS[settings.mode]} Press Esc or V when done.</p>
    </div>
  );
}

/** The pen tool's colour and line width, and how to use it. */
export function PenPanel({ editor }: { editor: Editor }) {
  const settings = editor.draw();
  const set = (brush: Partial<DrawSettings["brush"]>) => editor.setDraw({ ...settings, brush: { ...settings.brush, ...brush } });
  return (
    <div role="group" aria-label="Pen options" className="glass-panel flex w-[260px] flex-col gap-3 rounded-[16px] p-3 text-[13px]">
      <ColorField name="Line colour" value={settings.brush.color} onChange={(color) => set({ color })} />
      <Slider label="Line width" value={settings.brush.width} min={1} max={80} step={1} readout={px} valueText={px} onChange={(width) => set({ width })} />
      <p className="text-[12px] text-muted">
        Click to add corners, or drag to pull a curve. Click the first point to close the shape. Press Enter or Esc to finish. Double-click any line later to move its points.
      </p>
    </div>
  );
}
