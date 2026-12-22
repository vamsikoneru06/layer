import type { ChartNode } from "@vash/schema";
import type { Ctx } from "./render";

/** Slice of the inner hole of a donut, as a fraction of its radius. */
export const DONUT_HOLE = 0.58;

/** A value as a short number: whole numbers as they are, others to two decimals without trailing zeros. */
export function formatValue(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(2).replace(/\.?0+$/, "");
}

/** The colour of the i-th value; the list repeats when there are more values than colours. */
export const chartColor = (n: ChartNode, i: number): string => n.colors[i % n.colors.length] ?? "#1D1D1F";

/** Text size for a chart box: a fixed share of its shorter side, so it scales with the chart. */
export const chartTextSize = (w: number, h: number): number => Math.max(8, Math.min(64, Math.min(w, h) * 0.055));

/** `text` cut with an ellipsis to fit `max` px. */
function fit(ctx: Ctx, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 0 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return t.length > 0 ? `${t}…` : "";
}

/** The value range a bar or line chart spans. It always includes zero, so bars grow from a baseline. */
export function valueRange(values: readonly number[]): { min: number; max: number } {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  return min === max ? { min, max: min + 1 } : { min, max };
}

/** Each slice's start and end angle, in radians from the top, clockwise. Negative values count as zero. */
export function sliceAngles(values: readonly number[]): Array<{ start: number; end: number }> {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  let at = 0;
  return values.map((v) => {
    const share = total > 0 ? Math.max(0, v) / total : 0;
    const slice = { start: at, end: at + share * Math.PI * 2 };
    at = slice.end;
    return slice;
  });
}

/** Draws a chart node centred on the origin, in its own w×h box. */
export function drawChart(ctx: Ctx, n: ChartNode): void {
  const w = n.width;
  const h = n.height;
  const size = chartTextSize(w, h);
  const pad = Math.min(w, h) * 0.04;
  ctx.save();
  ctx.font = `${n.font.style} ${n.font.weight} ${size}px "${n.font.family}", system-ui, sans-serif`;
  ctx.fillStyle = n.textColor;
  ctx.textBaseline = "middle";
  if (n.chart === "pie" || n.chart === "donut") drawPie(ctx, n, w, h, size, pad);
  else drawAxisChart(ctx, n, w, h, size, pad);
  ctx.restore();
}

function drawAxisChart(ctx: Ctx, n: ChartNode, w: number, h: number, size: number, pad: number): void {
  const values = n.data.map((d) => d.value);
  const { min, max } = valueRange(values);
  const left = -w / 2 + pad;
  const right = w / 2 - pad;
  const top = -h / 2 + pad + (n.values ? size * 1.4 : 0);
  const bottom = h / 2 - pad - (n.labels ? size * 1.6 : 0);
  const plotH = Math.max(1, bottom - top);
  const y = (v: number) => bottom - ((v - min) / (max - min)) * plotH;
  const slot = (right - left) / n.data.length;
  const centre = (i: number) => left + slot * (i + 0.5);
  const zero = y(0);

  // Baseline.
  ctx.strokeStyle = n.textColor;
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(left, zero);
  ctx.lineTo(right, zero);
  ctx.save();
  ctx.globalAlpha *= 0.3;
  ctx.stroke();
  ctx.restore();

  if (n.chart === "bar") {
    const barW = slot * 0.62;
    n.data.forEach((d, i) => {
      const top = Math.min(y(d.value), zero);
      const height = Math.abs(y(d.value) - zero);
      ctx.fillStyle = chartColor(n, i);
      ctx.beginPath();
      ctx.roundRect(centre(i) - barW / 2, top, barW, Math.max(height, 0.5), Math.min(barW * 0.12, height / 2));
      ctx.fill();
    });
  } else {
    const lineW = Math.max(2, size * 0.18);
    const pts = n.data.map((d, i) => ({ x: centre(i), y: y(d.value) }));
    // A soft area under the line.
    ctx.save();
    ctx.globalAlpha *= 0.12;
    ctx.fillStyle = chartColor(n, 0);
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, zero);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(pts.at(-1)!.x, zero);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = chartColor(n, 0);
    ctx.lineWidth = lineW;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    pts.forEach((p, i) => {
      ctx.fillStyle = chartColor(n, i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, lineW * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.fillStyle = n.textColor;
  ctx.textAlign = "center";
  n.data.forEach((d, i) => {
    if (n.values) {
      const vy = d.value >= 0 ? y(d.value) - size * 0.8 : y(d.value) + size * 0.8;
      ctx.fillText(fit(ctx, formatValue(d.value), slot), centre(i), vy);
    }
    if (n.labels) ctx.fillText(fit(ctx, d.label, slot * 0.96), centre(i), bottom + size * 0.9);
  });
}

function drawPie(ctx: Ctx, n: ChartNode, w: number, h: number, size: number, pad: number): void {
  const text = (i: number) => [n.labels ? n.data[i]!.label : "", n.values ? formatValue(n.data[i]!.value) : ""].filter(Boolean).join(" ");
  const room = n.labels || n.values ? Math.min(w * 0.3, Math.max(...n.data.map((_, i) => ctx.measureText(text(i)).width)) + size) : 0;
  const r = Math.max(4, Math.min(w / 2 - pad - room, h / 2 - pad - (room > 0 ? size : 0)));
  const slices = sliceAngles(n.data.map((d) => d.value));
  const total = slices.at(-1)!.end;
  if (total === 0) {
    ctx.fillStyle = n.textColor;
    ctx.save();
    ctx.globalAlpha *= 0.15;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Canvas angles start at 3 o'clock; ours start at 12.
  const at = (a: number) => a - Math.PI / 2;
  slices.forEach((s, i) => {
    if (s.end === s.start) return;
    ctx.fillStyle = chartColor(n, i);
    ctx.beginPath();
    if (n.chart === "donut") {
      ctx.arc(0, 0, r, at(s.start), at(s.end));
      ctx.arc(0, 0, r * DONUT_HOLE, at(s.end), at(s.start), true);
    } else {
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, at(s.start), at(s.end));
    }
    ctx.closePath();
    ctx.fill();
  });
  if (room === 0) return;
  ctx.fillStyle = n.textColor;
  slices.forEach((s, i) => {
    if (s.end === s.start) return;
    const mid = at((s.start + s.end) / 2);
    const x = Math.cos(mid) * (r + size * 0.5);
    const y = Math.sin(mid) * (r + size * 0.6);
    ctx.textAlign = x >= 0 ? "left" : "right";
    ctx.fillText(fit(ctx, text(i), room), x, y);
  });
}
