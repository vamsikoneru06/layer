import type { StrokeArrow, StrokeDash } from "@vash/schema";
import type { Point } from "./math";

/** Dash intervals (in strokeWidth units) shared between Canvas2D and SVG export. */
export function strokeDashArray(dash: StrokeDash | undefined, width: number): number[] {
  switch (dash) {
    case "dashed":
      return [3 * width, 2 * width];
    case "dotted":
      return [0, 2 * width];
    case "long-dash":
      return [6 * width, 2.5 * width];
    case "dash-dot":
      return [4 * width, 1.8 * width, 0.5 * width, 1.8 * width];
    case "morse":
      return [4 * width, 1.5 * width, 1 * width, 1.5 * width, 4 * width, 1.5 * width, 1 * width, 1.5 * width];
    default:
      return [];
  }
}

export interface PathEndpoint {
  point: Point;
  /** Outward direction unit angle in radians (points away from the path end). */
  angle: number;
}

const TOKEN = /([MLCQZmlcqz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

/**
 * Extracts the start point + outward angle and end point + outward angle for a unit-box path `d` scaled to `w × h`.
 * Returns null for closed paths (`Z`) or paths with fewer than 2 distinct vertices.
 */
export function pathEndpoints(d: string, w: number, h: number): { start: PathEndpoint; end: PathEndpoint } | null {
  if (/[zZ]\s*$/.test(d.trim())) return null;
  const tokens: Array<string | number> = [];
  for (const m of d.matchAll(TOKEN)) tokens.push(m[1] ?? Number(m[2]));
  const mapPt = (x: number, y: number): Point => ({ x: (x - 0.5) * w, y: (y - 0.5) * h });

  let i = 0;
  let cmd = "";
  let cur: Point = { x: -w / 2, y: -h / 2 };
  const samples: Point[] = [];
  let firstControl: Point | null = null;
  let lastControl: Point | null = null;

  const num = (): number | null => {
    const v = tokens[i];
    if (typeof v !== "number") return null;
    i++;
    return v;
  };

  while (i < tokens.length) {
    const t = tokens[i];
    if (typeof t === "string") {
      cmd = t;
      i++;
      continue;
    }
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const rd = (x: number, y: number): Point => (rel ? { x: cur.x + x * w, y: cur.y + y * h } : mapPt(x, y));

    if (upper === "M" || upper === "L") {
      const x = num();
      const y = num();
      if (x === null || y === null) break;
      const p = rd(x, y);
      if (samples.length === 1 && !firstControl) firstControl = p;
      lastControl = samples.length > 0 ? samples[samples.length - 1]! : null;
      cur = p;
      samples.push(p);
      if (upper === "M") cmd = rel ? "l" : "L";
    } else if (upper === "C") {
      const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break;
      const c1 = rd(x1, y1);
      const c2 = rd(x2, y2);
      const p = rd(x, y);
      if (samples.length === 1 && !firstControl) firstControl = c1;
      lastControl = c2;
      cur = p;
      samples.push(p);
    } else if (upper === "Q") {
      const x1 = num(), y1 = num(), x = num(), y = num();
      if (x1 === null || y1 === null || x === null || y === null) break;
      const c1 = rd(x1, y1);
      const p = rd(x, y);
      if (samples.length === 1 && !firstControl) firstControl = c1;
      lastControl = c1;
      cur = p;
      samples.push(p);
    } else {
      break;
    }
  }

  if (samples.length < 2) return null;
  const startPt = samples[0]!;
  const nextPt = firstControl ?? samples[1]!;
  const endPt = samples[samples.length - 1]!;
  const prevPt = lastControl ?? samples[samples.length - 2]!;
  if (Math.hypot(nextPt.x - startPt.x, nextPt.y - startPt.y) < 1e-6 && samples.length < 3) return null;

  return {
    start: {
      point: startPt,
      angle: Math.atan2(startPt.y - nextPt.y, startPt.x - nextPt.x),
    },
    end: {
      point: endPt,
      angle: Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x),
    },
  };
}

/** Paints an arrow/dot/diamond marker at `ep` pointing outward along `ep.angle`. */
export function drawArrowCanvas(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, kind: StrokeArrow, ep: PathEndpoint, strokeWidth: number, color: string): void {
  if (kind === "none" || strokeWidth <= 0) return;
  const size = Math.max(6, strokeWidth * 3.2);
  ctx.save();
  ctx.translate(ep.point.x, ep.point.y);
  ctx.rotate(ep.angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kind === "arrow") {
    ctx.beginPath();
    ctx.moveTo(-size * 0.9, -size * 0.55);
    ctx.lineTo(0, 0);
    ctx.lineTo(-size * 0.9, size * 0.55);
    ctx.stroke();
  } else if (kind === "triangle") {
    ctx.beginPath();
    ctx.moveTo(strokeWidth * 0.4, 0);
    ctx.lineTo(-size, -size * 0.55);
    ctx.lineTo(-size, size * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "dot") {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "diamond") {
    const r = size * 0.48;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(0, r * 0.72);
    ctx.lineTo(-r, 0);
    ctx.lineTo(0, -r * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** SVG markup for an arrow/dot/diamond marker in node-local coordinates. */
export function arrowSvg(kind: StrokeArrow, ep: PathEndpoint, strokeWidth: number, color: string): string {
  if (kind === "none" || strokeWidth <= 0) return "";
  const size = Math.max(6, strokeWidth * 3.2);
  const deg = (ep.angle * 180) / Math.PI;
  const f = (v: number) => String(Math.round(v * 1000) / 1000);
  const tf = `translate(${f(ep.point.x)} ${f(ep.point.y)}) rotate(${f(deg)})`;
  if (kind === "arrow") {
    return `<path d="M${f(-size * 0.9)} ${f(-size * 0.55)}L0 0L${f(-size * 0.9)} ${f(size * 0.55)}" transform="${tf}" fill="none" stroke="${color}" stroke-width="${f(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (kind === "triangle") {
    return `<polygon points="${f(strokeWidth * 0.4)},0 ${f(-size)},${f(-size * 0.55)} ${f(-size)},${f(size * 0.55)}" transform="${tf}" fill="${color}"/>`;
  }
  if (kind === "dot") {
    return `<circle cx="${f(ep.point.x)}" cy="${f(ep.point.y)}" r="${f(size * 0.38)}" fill="${color}"/>`;
  }
  const r = size * 0.48;
  return `<polygon points="${f(r)},0 0,${f(r * 0.72)} ${f(-r)},0 0,${f(-r * 0.72)}" transform="${tf}" fill="${color}"/>`;
}
