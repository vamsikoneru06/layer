"use client";

import { LIMITS, PATTERN_KINDS, type Fill, type PatternKind } from "@vash/schema";
import { Plus, RotateCw, X } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { addStop, convertFill, fillCss, GRADIENT_PRESETS, reverseStops, sortStops } from "@/frontend/lib/color";
import { ColorField, NumberField, Row, SelectField, Slider } from "./fields";

const TYPES: readonly { value: Fill["type"]; label: string }[] = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
  { value: "conic", label: "Angle" },
  { value: "pattern", label: "Pattern" },
];

const PATTERN_NAMES: Record<PatternKind, string> = {
  stripes: "Stripes",
  dots: "Dots",
  checks: "Checks",
  grid: "Grid",
  waves: "Waves",
  chevron: "Chevron",
  crosshatch: "Crosshatch",
  polka: "Polka dots",
  bricks: "Bricks",
  diagonal: "Diagonal",
};

/** Offered only where a photo can be set (the artboard background). */
const IMAGE_TYPE = { value: "image", label: "Image" } as const;

/**
 * Edits a fill: one colour, a linear, radial or angle gradient (2 to 8 stops), a pattern, or a photo. Colour drags stream
 * `final: false` previews like ColorField; every other change is final. Choosing Image calls `onPickImage`,
 * which picks and sets the photo; a photo is removed with "Remove image", which returns to a white solid.
 */
export function FillField({ name, value, onChange, disabled, onPickImage }: {
  name: string;
  value: Fill;
  onChange: (fill: Fill, final: boolean) => void;
  disabled?: boolean;
  onPickImage?: () => void;
}) {
  const options = onPickImage ? [...TYPES, IMAGE_TYPE] : TYPES;
  return (
    <div className="flex flex-col gap-2">
      <SelectField
        name={`${name} type`}
        value={value.type}
        disabled={disabled}
        onChange={(type) => {
          if (type === "image") onPickImage?.();
          else onChange(convertFill(value, type as Exclude<Fill["type"], "image">), true);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      {value.type === "solid" && (
        <ColorField name={name} value={value.color} disabled={disabled} onChange={(color, final) => onChange({ type: "solid", color }, final)} />
      )}
      {(value.type === "linear" || value.type === "radial" || value.type === "conic") && <Gradient name={name} fill={value} disabled={disabled} onChange={onChange} />}
      {value.type === "pattern" && <Pattern name={name} fill={value} disabled={disabled} onChange={onChange} />}
      {value.type === "image" && (
        <div className="flex flex-col gap-2">
          <div aria-hidden className="h-6 rounded-lg shadow-[inset_0_0_0_.5px_var(--line)]" style={{ background: fillCss(value) }} />
          <p className="text-[12px] text-muted">The photo covers the design. Remove it to go back to a solid colour.</p>
          <Button variant="secondary" size="sm" disabled={disabled} onClick={() => onChange(convertFill(value, "solid"), true)} className="self-start">
            Remove image
          </Button>
        </div>
      )}
    </div>
  );
}

type GradientFill = Extract<Fill, { type: "linear" | "radial" | "conic" }>;

function Pattern({ name, fill, onChange, disabled }: { name: string; fill: Extract<Fill, { type: "pattern" }>; onChange: (fill: Fill, final: boolean) => void; disabled?: boolean }) {
  const set = (patch: Partial<typeof fill>, final = true) => onChange({ ...fill, ...patch }, final);
  return (
    <>
      <div aria-hidden className="h-6 rounded-lg shadow-[inset_0_0_0_.5px_var(--line)]" style={{ background: fillCss(fill) }} />
      <Row label="Pattern">
        <SelectField name={`${name} pattern`} value={fill.pattern} disabled={disabled} onChange={(pattern) => set({ pattern: pattern as PatternKind })}>
          {PATTERN_KINDS.map((k) => (
            <option key={k} value={k}>
              {PATTERN_NAMES[k]}
            </option>
          ))}
        </SelectField>
      </Row>
      <Row label="Ink">
        <ColorField name={`${name} pattern colour`} value={fill.color} disabled={disabled} onChange={(color, final) => set({ color }, final)} />
      </Row>
      <Row label="Paper">
        <ColorField name={`${name} pattern background`} value={fill.background} disabled={disabled} onChange={(background, final) => set({ background }, final)} />
      </Row>
      <Slider label="Size" value={fill.scale} min={LIMITS.patternScaleMin} max={LIMITS.patternScaleMax} step={0.05} disabled={disabled} onChange={(scale, final) => set({ scale }, final)} />
      <Row label="Angle">
        <div className="w-[96px]">
          <NumberField label={<RotateCw aria-hidden className="size-3" />} name={`${name} pattern angle`} value={fill.angle} min={-360} max={360} suffix="°" disabled={disabled} onCommit={(angle) => set({ angle })} />
        </div>
      </Row>
    </>
  );
}

function Gradient({ name, fill, onChange, disabled }: { name: string; fill: GradientFill; onChange: (fill: Fill, final: boolean) => void; disabled?: boolean }) {
  const set = (patch: { angle?: number; stops?: GradientFill["stops"] }, final = true) => onChange({ ...fill, ...patch } as Fill, final);
  const setStop = (i: number, patch: Partial<(typeof fill.stops)[number]>, final = true) =>
    set({ stops: fill.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, final);

  return (
    <>
      <div aria-hidden className="h-6 rounded-lg shadow-[inset_0_0_0_.5px_var(--line)]" style={{ background: fillCss(fill.type === "linear" ? { ...fill, angle: 90 } : fill) }} />
      {fill.type !== "radial" && (
        <Row label={fill.type === "conic" ? "Start" : "Angle"}>
          <div className="w-[96px]">
            <NumberField label={<RotateCw aria-hidden className="size-3" />} name={`${name} gradient angle`} value={fill.angle} min={-360} max={360} suffix="°" disabled={disabled} onCommit={(angle) => set({ angle })} />
          </div>
        </Row>
      )}
      <ol className="flex flex-col gap-1.5" aria-label={`${name} gradient stops`}>
        {fill.stops.map((stop, i) => (
          <li key={i} className="grid grid-cols-[1fr_72px_24px] items-center gap-1.5">
            <ColorField name={`${name} stop ${i + 1}`} value={stop.color} disabled={disabled} onChange={(color, final) => setStop(i, { color }, final)} />
            <NumberField
              label="%"
              name={`${name} stop ${i + 1} position`}
              value={Math.round(stop.offset * 100)}
              min={0}
              max={100}
              disabled={disabled}
              onCommit={(pct) => set({ stops: sortStops(fill.stops.map((s, j) => (j === i ? { ...s, offset: pct / 100 } : s))) })}
            />
            <button
              type="button"
              aria-label={`Remove ${name.toLowerCase()} stop ${i + 1}`}
              disabled={disabled || fill.stops.length <= 2}
              onClick={() => set({ stops: fill.stops.filter((_, j) => j !== i) })}
              className="grid size-6 place-items-center rounded-md text-muted transition hover:bg-field hover:text-text active:scale-90 disabled:opacity-30"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {fill.stops.length < LIMITS.gradientStops && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => set({ stops: addStop(fill.stops) })}
            className="flex items-center gap-1 text-[13px] font-medium hover:underline disabled:opacity-45"
          >
            <Plus aria-hidden className="size-3.5" />
            Add stop
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => set({ stops: reverseStops(fill.stops) })}
          className="text-[12px] text-muted hover:text-text hover:underline disabled:opacity-45"
        >
          Reverse stops
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`${name} gradient presets`}>
        {GRADIENT_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            disabled={disabled}
            title={preset.name}
            aria-label={`Apply ${preset.name} gradient`}
            onClick={() => set({ stops: preset.stops.map((s) => ({ ...s })) })}
            className="h-5 rounded-md border border-line transition hover:scale-105 disabled:opacity-45"
            style={{ background: `linear-gradient(90deg, ${preset.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(", ")})` }}
          />
        ))}
      </div>
    </>
  );
}
