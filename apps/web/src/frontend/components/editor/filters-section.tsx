"use client";

import {
  autoEnhanceFromImageData,
  computeAutoLevelsFromRgba,
  computeAutoWhiteBalance,
  computeHistogram,
  EDITORIAL_DUOTONES,
  ENHANCER_PRESETS,
  extractPhotoPaletteFromRgba,
  FILTER_PRESETS,
  isNeutral,
  presetFilters,
  PRO_LOOK_PATCHES,
  SHADER_EFFECT_PRESETS,
  type EditorCore,
  type FilterValues,
  type ImageState,
} from "@vash/engine";
import { defaultFilters, SELECTIVE_RANGES, type FrameNode, type SelectiveRange } from "@vash/schema";
import { Eye, Palette, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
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

function sampleImageData(source: CanvasImageSource, width: number, height: number): { data: Uint8ClampedArray; w: number; h: number } | null {
  if (typeof document === "undefined" || width <= 0 || height <= 0) return null;
  const size = 256;
  const scale = Math.min(1, size / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

function histPolyline(bins: number[], w: number, h: number): string {
  return bins.map((v, i) => `${((i / Math.max(1, bins.length - 1)) * w).toFixed(1)},${(h - v * (h - 4) - 2).toFixed(1)}`).join(" ");
}

const SPLIT_START = { highlights: "#FFE8B3", shadows: "#1E3A5F", balance: 0 };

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
const DUOTONE_PRESETS: readonly { label: string; light: string; dark: string }[] = [
  { label: "Noir", light: "#F4F4F5", dark: "#18181B" },
  { label: "Cobalt", light: "#DBEAFE", dark: "#1E3A8A" },
  { label: "Coral", light: "#FED7AA", dark: "#9A3412" },
  { label: "Mint", light: "#D1FAE5", dark: "#064E3B" },
  { label: "Cyber", light: "#A5F3FC", dark: "#0F172A" },
  { label: "Amber", light: "#FEF08A", dark: "#78350F" },
];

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
  core,
  compareOriginal = false,
}: {
  node: FrameNode;
  disabled: boolean;
  update: Update;
  resetReason: string | null;
  onReset: () => void;
  image?: (assetId: string) => ImageState;
  core?: EditorCore;
  compareOriginal?: boolean;
}) {
  const [selRange, setSelRange] = useState<SelectiveRange>("reds");
  const [palette, setPalette] = useState<string[] | null>(null);
  const f = node.filters;
  const duotone = f.duotone ?? null;
  const splitTone = f.splitTone ?? null;
  const chroma = f.chromaKey ?? null;
  const loaded = node.content && image ? image(node.content.assetId) : null;
  const loadedObj = loaded && loaded !== "loading" && loaded !== "missing" ? loaded : null;
  const sampled = useMemo(
    () => (loadedObj ? sampleImageData(loadedObj.source, loadedObj.width, loadedObj.height) : null),
    [loadedObj],
  );
  const histogram = useMemo(() => (sampled ? computeHistogram(sampled.data) : null), [sampled]);
  const sel = f.selective?.[selRange] ?? { hue: 0, saturation: 0, lightness: 0 };
  const setSel = (patch: Partial<{ hue: number; saturation: number; lightness: number }>, final: boolean) => {
    const nextRange = { ...sel, ...patch };
    const nextSel = { ...(f.selective ?? {}), [selRange]: nextRange };
    update({ filters: { ...f, selective: nextSel, preset: null } }, final);
  };
  const chip = (selected: boolean) =>
    `h-8 rounded-lg px-2 text-[12px] font-medium disabled:opacity-45 ${selected ? "bg-text text-bg" : "bg-field text-text hover:bg-line"}`;

  const applyAutoEnhance = () => {
    if (!sampled) return;
    const patch = autoEnhanceFromImageData(sampled.data, sampled.w, sampled.h);
    if (patch) update({ filters: { ...defaultFilters(), ...patch, preset: null } });
  };

  const extractPalette = () => {
    if (!sampled) return;
    setPalette(extractPhotoPaletteFromRgba(sampled.data, 5));
  };

  return (
    <Section title="Filters and enhancers" id={FILTERS_SECTION_ID}>
      {!node.content && <p className="text-[12px] text-muted">Add a photo or clip to this frame to use enhancers and filters.</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || !sampled}
          onClick={applyAutoEnhance}
          className="glass-btn glass-secondary flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium disabled:opacity-45"
        >
          <GlassSurface variant="secondary" />
          <Wand2 aria-hidden className="size-3.5" />
          <span className="glass-label">Auto enhance</span>
        </button>
        {core && (
          <Button
            variant={compareOriginal ? "primary" : "secondary"}
            size="sm"
            disabled={!node.content}
            onClick={() => core.setChrome({ compareOriginal: !compareOriginal })}
            icon={<Eye aria-hidden className="size-3.5" />}
          >
            {compareOriginal ? "Showing original" : "Compare"}
          </Button>
        )}
      </div>
      {histogram && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-bg2 p-2">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>RGB Histogram</span>
            <button
              type="button"
              disabled={!sampled}
              onClick={extractPalette}
              className="flex items-center gap-1 font-medium text-text hover:underline disabled:opacity-45"
            >
              <Palette aria-hidden className="size-3" />
              Extract palette
            </button>
          </div>
          <svg viewBox="0 0 180 44" className="h-[44px] w-full rounded bg-field/60" aria-label="RGB luminance histogram">
            <polyline fill="none" stroke="#EF4444" strokeWidth="1.2" strokeOpacity="0.8" points={histPolyline(histogram.r, 180, 44)} />
            <polyline fill="none" stroke="#22C55E" strokeWidth="1.2" strokeOpacity="0.8" points={histPolyline(histogram.g, 180, 44)} />
            <polyline fill="none" stroke="#3B82F6" strokeWidth="1.2" strokeOpacity="0.8" points={histPolyline(histogram.b, 180, 44)} />
            <polyline fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.45" points={histPolyline(histogram.lum, 180, 44)} />
          </svg>
          {palette && palette.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-1">
              {palette.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={`Apply ${hex} to background`}
                  aria-label={`Apply ${hex} to design background`}
                  onClick={() => core?.dispatch({ type: "artboard", patch: { background: { type: "solid", color: hex } } })}
                  className="h-6 min-w-[20px] flex-1 rounded border border-line transition hover:scale-105"
                  style={{ backgroundColor: hex }}
                />
              ))}
              {sampled && (
                <>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const wb = computeAutoWhiteBalance(sampled.data);
                      update({ filters: { ...f, ...wb, preset: null } });
                    }}
                    className="h-6 rounded bg-field px-1.5 text-[10px] font-medium hover:bg-line"
                  >
                    Auto WB
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const levels = computeAutoLevelsFromRgba(sampled.data);
                      update({ filters: { ...f, levels, preset: null } });
                    }}
                    className="h-6 rounded bg-field px-1.5 text-[10px] font-medium hover:bg-line"
                  >
                    Auto levels
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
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
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        {SHADER_EFFECT_PRESETS.map((sp) => (
          <button
            key={sp.id}
            type="button"
            disabled={disabled}
            onClick={() => update({ filters: { ...defaultFilters(), ...sp.patch } })}
            className={chip(false)}
          >
            {sp.label}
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
            <div className="grid grid-cols-3 gap-1">
              {DUOTONE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => update({ filters: { ...f, duotone: { light: p.light, dark: p.dark }, preset: null } })}
                  className="flex h-7 items-center gap-1.5 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-45"
                >
                  <span aria-hidden className="size-3 rounded-sm border border-line" style={{ background: `linear-gradient(135deg, ${p.dark} 50%, ${p.light} 50%)` }} />
                  <span className="truncate">{p.label}</span>
                </button>
              ))}
            </div>
            <Row label="Light">
              <ColorField name="Light" value={duotone.light} disabled={disabled} onChange={(light, final) => update({ filters: { ...f, duotone: { ...duotone, light }, preset: null } }, final)} />
            </Row>
            <Row label="Dark">
              <ColorField name="Dark" value={duotone.dark} disabled={disabled} onChange={(dark, final) => update({ filters: { ...f, duotone: { ...duotone, dark }, preset: null } }, final)} />
            </Row>
          </>
        )}
        <Row label="Split tone">
          <Switch
            label="Split tone"
            checked={splitTone !== null}
            disabled={disabled}
            onChange={(on) => update({ filters: { ...f, splitTone: on ? SPLIT_START : null, preset: null } })}
          />
        </Row>
        {splitTone && (
          <>
            <Row label="Highlights">
              <ColorField name="Split highlights" value={splitTone.highlights} disabled={disabled} onChange={(highlights, final) => update({ filters: { ...f, splitTone: { ...splitTone, highlights }, preset: null } }, final)} />
            </Row>
            <Row label="Shadows">
              <ColorField name="Split shadows" value={splitTone.shadows} disabled={disabled} onChange={(shadows, final) => update({ filters: { ...f, splitTone: { ...splitTone, shadows }, preset: null } }, final)} />
            </Row>
            <Slider label="Balance" value={splitTone.balance} min={-1} max={1} disabled={disabled} onChange={(balance, final) => update({ filters: { ...f, splitTone: { ...splitTone, balance }, preset: null } }, final)} />
          </>
        )}
        <Slider label="Chromatic" value={f.chromatic ?? 0} min={0} max={1} disabled={disabled} onChange={(chromatic, final) => update({ filters: { ...f, chromatic, preset: null } }, final)} />
        <Slider
          label="Posterize"
          value={f.posterize ?? 0}
          min={0}
          max={16}
          step={1}
          disabled={disabled}
          readout={(v) => (v < 2 ? "Off" : `${Math.round(v)} levels`)}
          onChange={(v, final) => update({ filters: { ...f, posterize: v < 2 ? 0 : Math.round(v), preset: null } }, final)}
        />
        <Slider label="Sepia" value={f.sepia ?? 0} min={0} max={1} disabled={disabled} onChange={(sepia, final) => update({ filters: { ...f, sepia, preset: null } }, final)} />
        <Row label="Ink threshold">
          <Switch
            label="Ink threshold"
            checked={f.threshold !== undefined && f.threshold !== null}
            disabled={disabled}
            onChange={(on) => update({ filters: { ...f, threshold: on ? 0.5 : null, preset: null } })}
          />
        </Row>
        {f.threshold !== undefined && f.threshold !== null && (
          <Slider label="Cutoff" value={f.threshold} min={0} max={1} disabled={disabled} onChange={(threshold, final) => update({ filters: { ...f, threshold, preset: null } }, final)} />
        )}
        <Row label="Invert colours">
          <Switch label="Invert colours" checked={Boolean(f.invert)} disabled={disabled} onChange={(invert) => update({ filters: { ...f, invert, preset: null } })} />
        </Row>
        <Slider
          label="Hue rotate"
          value={f.hueRotate ?? 0}
          min={-180}
          max={180}
          step={1}
          readout={(v) => `${Math.round(v)}°`}
          disabled={disabled}
          onChange={(hueRotate, final) => update({ filters: { ...f, hueRotate, preset: null } }, final)}
        />
        <Slider
          label="Risograph"
          value={f.halftone ?? 0}
          min={0}
          max={40}
          step={2}
          readout={(v) => (v < 4 ? "Off" : `${Math.round(v)} px`)}
          disabled={disabled}
          onChange={(v, final) => update({ filters: { ...f, halftone: v < 4 ? 0 : v, preset: null } }, final)}
        />
        <Slider label="Vibrance" value={f.vibrance ?? 0} min={-1} max={1} disabled={disabled} onChange={(vibrance, final) => update({ filters: { ...f, vibrance, preset: null } }, final)} />
        <Slider label="Matte lift" value={f.matteLift ?? 0} min={0} max={1} disabled={disabled} onChange={(matteLift, final) => update({ filters: { ...f, matteLift, preset: null } }, final)} />
        <Slider label="Radial focus" value={f.radialFocus ?? 0} min={0} max={1} disabled={disabled} onChange={(radialFocus, final) => update({ filters: { ...f, radialFocus, preset: null } }, final)} />
        <Row label="Tint wash">
          <Switch label="Tint wash" checked={Boolean(f.tintWash)} disabled={disabled} onChange={(on) => update({ filters: { ...f, tintWash: on ? "#FDE68A" : null, preset: null } })} />
        </Row>
        {f.tintWash && (
          <Row label="Wash colour">
            <ColorField name="Tint wash colour" value={f.tintWash} disabled={disabled} onChange={(tintWash, final) => update({ filters: { ...f, tintWash, preset: null } }, final)} />
          </Row>
        )}
        <Slider label="Glitch RGB" value={f.glitch ?? 0} min={0} max={1} disabled={disabled} onChange={(glitch, final) => update({ filters: { ...f, glitch, preset: null } }, final)} />
        <Slider label="Soft edge" value={f.edgeFade ?? 0} min={0} max={1} disabled={disabled} onChange={(edgeFade, final) => update({ filters: { ...f, edgeFade, preset: null } }, final)} />
        {f.vignette > 0 && (
          <Row label="Vignette tint">
            <ColorField name="Vignette colour" value={f.vignetteColor ?? "#000000"} disabled={disabled} onChange={(vignetteColor, final) => update({ filters: { ...f, vignetteColor }, preset: null }, final)} />
          </Row>
        )}
        <Row label="Levels curve">
          <Switch
            label="Levels curve"
            checked={Boolean(f.levels)}
            disabled={disabled}
            onChange={(on) => update({ filters: { ...f, levels: on ? { black: 0.05, gamma: 1.05, white: 0.95 } : null, preset: null } })}
          />
        </Row>
        {f.levels && (
          <>
            <Slider label="Black point" value={f.levels.black} min={0} max={0.85} disabled={disabled} onChange={(black, final) => update({ filters: { ...f, levels: { ...f.levels!, black }, preset: null } }, final)} />
            <Slider label="Gamma" value={f.levels.gamma} min={0.25} max={2.5} step={0.05} readout={(v) => v.toFixed(2)} disabled={disabled} onChange={(gamma, final) => update({ filters: { ...f, levels: { ...f.levels!, gamma }, preset: null } }, final)} />
            <Slider label="White point" value={f.levels.white} min={0.15} max={1} disabled={disabled} onChange={(white, final) => update({ filters: { ...f, levels: { ...f.levels!, white }, preset: null } }, final)} />
          </>
        )}
        <Row label="Tilt-shift">
          <Switch
            label="Tilt-shift"
            checked={Boolean(f.tiltShift)}
            disabled={disabled}
            onChange={(on) => update({ filters: { ...f, tiltShift: on ? { y: 0.5, band: 0.25, blur: 0.5 } : null, preset: null } })}
          />
        </Row>
        {f.tiltShift && (
          <>
            <Slider label="Focus Y" value={f.tiltShift.y} min={0} max={1} disabled={disabled} onChange={(y, final) => update({ filters: { ...f, tiltShift: { ...f.tiltShift!, y }, preset: null } }, final)} />
            <Slider label="Blur amount" value={f.tiltShift.blur} min={0} max={1} disabled={disabled} onChange={(blur, final) => update({ filters: { ...f, tiltShift: { ...f.tiltShift!, blur }, preset: null } }, final)} />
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
              {sampled && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-bg2 px-2 py-1 text-[11px] text-muted">
                  <span>Click swatch sampler to pick corner screen colour:</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const r = sampled.data[0] ?? 0, g = sampled.data[1] ?? 255, b = sampled.data[2] ?? 0;
                      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
                      update({ filters: { ...f, chromaKey: { ...chroma, color: hex }, preset: null } });
                    }}
                    className="rounded-md bg-field px-2 py-1 font-medium text-text hover:bg-line"
                  >
                    Sample edge
                  </button>
                </div>
              )}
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
        <div className="flex flex-col gap-2 border-t border-line pt-2.5">
          <span className="text-[12px] font-medium text-muted">Pro Looks & Duotone Ink</span>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.entries(PRO_LOOK_PATCHES).map(([lookId, patch]) => (
              <button
                key={lookId}
                type="button"
                disabled={disabled}
                onClick={() => update({ filters: { ...defaultFilters(), ...patch, preset: null } })}
                className="h-7 rounded-md bg-field px-2 text-left text-[11px] font-medium capitalize text-text hover:bg-line disabled:opacity-45"
              >
                {lookId.replace(/-/g, " ")}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {EDITORIAL_DUOTONES.map((dt) => (
              <button
                key={dt.id}
                type="button"
                disabled={disabled}
                onClick={() => update({ filters: { ...f, duotone: { light: dt.light, dark: dt.dark }, preset: null } })}
                className="flex h-7 items-center gap-1.5 rounded-md bg-field px-2 text-left text-[11px] font-medium text-text hover:bg-line disabled:opacity-45"
              >
                <span className="flex size-3 flex-none overflow-hidden rounded-sm">
                  <span className="w-1/2" style={{ backgroundColor: dt.dark }} />
                  <span className="w-1/2" style={{ backgroundColor: dt.light }} />
                </span>
                <span className="truncate">{dt.label}</span>
              </button>
            ))}
          </div>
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
