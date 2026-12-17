import type { RulerUnit } from "@vash/engine";

/**
 * Tick maths for the rulers. Design units map to screen pixels the same way as the engine's viewport:
 * screen = design * zoom + pan (see `toScreen` in packages/engine/src/viewport.ts).
 */

const PX_PER_UNIT: Record<RulerUnit, number> = {
  px: 1,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
};

export interface RulerMajorTick {
  /** Position in active unit (always a clean multiple of step). */
  at: number;
  /** Position along the ruler, in screen px, in the same frame as `start`. */
  screen: number;
  label: string;
}

export interface RulerTicks {
  major: RulerMajorTick[];
  /** Screen px positions of minor ticks, excluding any that fall on a major tick. */
  minor: number[];
}

export interface RulerTicksInput {
  /** Start of the visible span along the axis, in screen px. */
  start: number;
  /** Length of the visible span, in screen px. */
  length: number;
  zoom: number;
  /** Pan along this axis, in screen px (panX or panY). */
  pan: number;
  minLabelPx?: number;
  unit?: RulerUnit;
}

const MANTISSAS = [1, 2, 5] as const;

/** The smallest step (1, 2 or 5 times a power of ten in active unit) whose labels are at least `minLabelPx` apart. */
export function rulerStep(zoom: number, minLabelPx: number, unit: RulerUnit = "px"): number {
  const pxScale = zoom * PX_PER_UNIT[unit];
  const minDecade = unit === "in" ? 0.01 : unit === "cm" || unit === "mm" ? 0.1 : 1;
  for (let decade = minDecade; ; decade *= 10) {
    for (const m of MANTISSAS) {
      const step = m * decade;
      if (step * pxScale >= minLabelPx) return step;
    }
  }
}

export function rulerTicks({ start, length, zoom, pan, minLabelPx = 60, unit = "px" }: RulerTicksInput): RulerTicks {
  const empty: RulerTicks = { major: [], minor: [] };
  if (![start, length, zoom, pan, minLabelPx].every(Number.isFinite) || zoom <= 0 || length <= 0) return empty;

  const pxPerUnit = PX_PER_UNIT[unit];
  const unitPxZoom = zoom * pxPerUnit;
  const step = rulerStep(zoom, minLabelPx, unit);
  // Minor ticks split a major step into 5, or into 2 when the major step mantissa starts with 2.
  const ratio = step === 2 ? 2 : 5;

  const a = (start - pan) / unitPxZoom;
  const b = (start + length - pan) / unitPxZoom;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  const fmt = (v: number) => {
    const clean = Math.round(v * 1000) / 1000;
    return Object.is(clean, -0) ? "0" : String(clean);
  };

  const major: RulerMajorTick[] = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) {
    const at = i * step;
    major.push({ at, screen: at * unitPxZoom + pan, label: fmt(at) });
  }

  // Minor index j is in units of step / ratio; skip the indices that land on a major tick.
  const minor: number[] = [];
  for (let j = Math.ceil((lo * ratio) / step); (j * step) / ratio <= hi; j++) {
    if (j % ratio === 0) continue;
    minor.push(((j * step) / ratio) * unitPxZoom + pan);
  }

  return { major, minor };
}
