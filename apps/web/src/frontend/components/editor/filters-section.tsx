"use client";

import { autoEnhanceFromImageData, ENHANCER_PRESETS, FILTER_PRESETS, isNeutral, presetFilters, type FilterValues, type ImageState } from "@vash/engine";
import { defaultFilters, SELECTIVE_RANGES, type FrameNode, type SelectiveRange } from "@vash/schema";
import { Sparkles, Wand2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ColorField, Row, Section, Slider, Switch } from "./fields";

type Update = (patch: Record<string, unknown>, final?: boolean) => void;

const SLIDERS: readonly { key: keyof FilterValues; label: string; signed: boolean }[] = [
  { key: "brightness", label: "Brightness", signed: true },
  { key: "contrast", label: "Contrast", signed: true },
  { key: "saturation", label: "Saturation", signed: true },
  { key: "warmth", label: "Warmth", signed: true },
  { key: "tint", label: "Tint", signed: true },
  { key: "highlights", label: "Highlights", signed: true },
  { key: "shadows", label: "Shadows", signed: true },
  { key: "vignette", label: "Vignette", signed: false },
  { key: "grain", label: "Grain", signed: false },
  { key: "blur", label: "Blur", signed: false },
  { key: "sharpen", label: "Sharpen", signed: false },
];

/** The Filters section's id, which the selection toolbar scrolls to. */
export const FILTERS_SECTION_ID = "editor-filters";

/** Auto enhance looks at a small copy of the photo and suggests adjustments for it. */
function sampleImageAutoEnhance(source: CanvasImageSource, width: number, height: number): Partial<FilterValues> | null {
  if (typeof document === "undefined" || width <= 0 || height <= 0) return null;
  const size = 256;
  const scale = Math.min(1, size / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  return autoEnhanceFromImageData(img.data, w, h);
}

const RANGE_META: Record<SelectiveRange, { label: string; swatch: string }> = {
  reds: { label: "Reds", swatch: "#EF4444" },
  yellows: { label: "Yellows", swatch: "#EAB308" },
  greens: { label: "Greens", swatch: "#22C55E" },
  cyans: { label: "Cyans", swatch: "#06B6D4" },
  blues: { label: "Blues", swatch: "#3B82F6" },
  magentas: { label: "Magentas", swatch: "#EC4899" },
};

/** The colours a duotone starts with when the switch turns on. */
const DUOTONE_START = { light: "#F5E6C8", dark: "#2B2D42" };

/**
 * `resetReason` is why "Reset adjustments" is off (null when it can run); `onReset` runs it.
 * `image` reads the loaded photo, for Auto enhance; without it that button is off.
 */
export function FiltersSection({
  node,
  disabled,
  update,
  resetReason,
  onReset,
  image,
}: {
  node: FrameNode;
  disabled: boolean;
  update: Update;
  resetReason: string | null;
  onReset: () => void;
  image?: (assetId: string) => ImageState;
}) {
  const [selRange, setSelRange] = useState<SelectiveRange>("reds");
  const f = node.filters;
  const duotone = f.duotone ?? null;
  const chroma = f.chromaKey ?? null;
  const sel = f.selective?.[selRange] ?? { hue: 0, saturation: 0, lightness: 0 };
  const setSel = (patch: Partial<{ hue: number; saturation: number; lightness: number }>, final: boolean) => {
    const nextRange = { ...sel, ...patch };
    const nextSel = { ...(f.selective ?? {}), [selRange]: nextRange };
    update({ filters: { ...f, selective: nextSel, preset: null } }, final);
  };
  const chip = (selected: boolean) =>
    `h-8 rounded-lg px-2 text-[12px] font-medium disabled:opacity-45 ${selected ? "bg-text text-bg" : "bg-field text-text hover:bg-line"}`;

  const applyAutoEnhance = () => {
    if (!node.content || !image) return;
    const loaded = image(node.content.assetId);
    if (loaded === "loading" || loaded === "missing") return;
    const patch = sampleImageAutoEnhance(loaded.source, loaded.width, loaded.height);
    if (patch) update({ filters: { ...defaultFilters(), ...patch, preset: null } });
  };

  return (
    <Section title="Filters and enhancers" id={FILTERS_SECTION_ID}>
      {!node.content && <p className="text-[12px] text-muted">Add a photo or clip to this frame to use enhancers and filters.</p>}
      <button
        type="button"
        disabled={disabled || !node.content || !image}
        onClick={applyAutoEnhance}
        className="glass-btn glass-secondary flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium disabled:opacity-45"
      >
        <GlassSurface variant="secondary" />
        <Wand2 aria-hidden className="size-3.5" />
        <span className="glass-label">Auto enhance</span>
      </button>
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
          <Sparkles aria-hidden className="size-3" />
          Enhancers
        </span>
        <div role="group" aria-label="Enhancer presets" className="grid grid-cols-2 gap-1.5">
          {ENHANCER_PRESETS.map((e) => {
            const active = f.preset === e.filters.preset && SLIDERS.every(({ key }) => Math.abs(f[key] - (e.filters[key] ?? 0)) < 1e-4);
            return (
              <button
                key={e.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => update({ filters: { ...defaultFilters(), ...e.filters } })}
                className={chip(active) + " flex items-center justify-start text-left"}
              >
                <span className="truncate">{e.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div role="group" aria-label="Filter presets" className="grid grid-cols-4 gap-1.5">
        <button type="button" aria-pressed={f.preset === null && isNeutral(f)} disabled={disabled} onClick={() => update({ filters: defaultFilters() })} className={chip(f.preset === null && isNeutral(f))}>
          None
        </button>
        {FILTER_PRESETS.map((p) => (
          <button key={p.key} type="button" aria-pressed={f.preset === p.key} disabled={disabled} onClick={() => update({ filters: presetFilters(p.key) })} className={chip(f.preset === p.key)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2.5 pt-1">
        {SLIDERS.map(({ key, label, signed }) => (
          <Slider
            key={key}
            label={label}
            value={f[key]}
            min={signed ? -1 : 0}
            max={1}
            disabled={disabled}
            // Adjusting by hand leaves the preset; its values stay as the starting point.
            onChange={(v, final) => update({ filters: { ...f, [key]: v, preset: null } }, final)}
          />
        ))}
        <Slider
          label="Pixelate"
          value={f.pixelate ?? 0}
          min={0}
          max={100}
          step={1}
          disabled={disabled}
          valueText={(v) => (v === 0 ? "Off" : String(Math.round(v)))}
          readout={(v) => String(Math.round(v))}
          onChange={(pixelate, final) => update({ filters: { ...f, pixelate, preset: null } }, final)}
        />
        <Row label="Duotone">
          <Switch
            label="Duotone"
            checked={duotone !== null}
            disabled={disabled}
            onChange={(on) => update({ filters: { ...f, duotone: on ? DUOTONE_START : null, preset: null } })}
          />
        </Row>
        {duotone && (
          <>
            <Row label="Light">
              <ColorField name="Light" value={duotone.light} disabled={disabled} onChange={(light, final) => update({ filters: { ...f, duotone: { ...duotone, light }, preset: null } }, final)} />
            </Row>
            <Row label="Dark">
              <ColorField name="Dark" value={duotone.dark} disabled={disabled} onChange={(dark, final) => update({ filters: { ...f, duotone: { ...duotone, dark }, preset: null } }, final)} />
            </Row>
          </>
        )}
        <div className="flex flex-col gap-2 border-t border-line pt-2.5">
          <span className="text-[12px] font-medium text-muted">Selective colour</span>
          <div role="group" aria-label="Colour range" className="grid grid-cols-6 gap-1">
            {SELECTIVE_RANGES.map((r) => {
              const meta = RANGE_META[r];
              const active = selRange === r;
              const entry = f.selective?.[r];
              const tweaked = Boolean(entry && (entry.hue !== 0 || entry.saturation !== 0 || entry.lightness !== 0));
              return (
                <button
                  key={r}
                  type="button"
                  title={meta.label}
                  aria-label={meta.label}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => setSelRange(r)}
                  className={`relative flex h-7 items-center justify-center rounded-md border transition ${active ? "border-text ring-2 ring-text/30" : "border-line"}`}
                >
                  <span className="size-3.5 rounded-full" style={{ backgroundColor: meta.swatch }} />
                  {tweaked && <span aria-hidden className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-text" />}
                </button>
              );
            })}
          </div>
          <Slider label={`${RANGE_META[selRange].label} hue`} value={sel.hue} min={-1} max={1} disabled={disabled} onChange={(hue, final) => setSel({ hue }, final)} />
          <Slider label="Saturation" value={sel.saturation} min={-1} max={1} disabled={disabled} onChange={(saturation, final) => setSel({ saturation }, final)} />
          <Slider label="Lightness" value={sel.lightness} min={-1} max={1} disabled={disabled} onChange={(lightness, final) => setSel({ lightness }, final)} />
        </div>
        <div className="flex flex-col gap-2 border-t border-line pt-2.5">
          <Row label="Chroma key">
            <Switch
              label="Chroma key"
              checked={chroma !== null}
              disabled={disabled}
              onChange={(on) => update({ filters: { ...f, chromaKey: on ? { color: "#00FF00", tolerance: 0.35, softness: 0.15 } : null, preset: null } })}
            />
          </Row>
          {chroma && (
            <>
              <Row label="Key colour">
                <ColorField name="Chroma key colour" value={chroma.color} disabled={disabled} onChange={(color, final) => update({ filters: { ...f, chromaKey: { ...chroma, color }, preset: null } }, final)} />
              </Row>
              <Slider
                label="Tolerance"
                value={Math.round(chroma.tolerance * 100)}
                min={0}
                max={100}
                step={1}
                readout={(v) => `${Math.round(v)}%`}
                disabled={disabled}
                onChange={(v, final) => update({ filters: { ...f, chromaKey: { ...chroma, tolerance: v / 100 }, preset: null } }, final)}
              />
              <Slider
                label="Softness"
                value={Math.round(chroma.softness * 100)}
                min={0}
                max={100}
                step={1}
                readout={(v) => `${Math.round(v)}%`}
                disabled={disabled}
                onChange={(v, final) => update({ filters: { ...f, chromaKey: { ...chroma, softness: v / 100 }, preset: null } }, final)}
              />
            </>
          )}
        </div>
        <div className="flex flex-col items-start gap-1.5">
          <Button variant="secondary" size="sm" disabled={resetReason !== null} onClick={onReset}>
            Reset adjustments
          </Button>
          {resetReason && <p className="text-[12px] text-muted">{resetReason}</p>}
        </div>
      </div>
    </Section>
  );
}
