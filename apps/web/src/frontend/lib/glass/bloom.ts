import type { ClickEffect } from "../click-effect";

/**
 * The burst that follows a button press: cherry blossoms that open as they drift out, or rings that spread
 * from the button's edge like a drop in water. One fixed canvas over the page draws every burst, and it is
 * removed from the page again once the last one has faded.
 */

export interface FlowerSeed {
  angle: number;
  dist: number;
  size: number;
  delay: number;
  rotation: number;
  spin: number;
  tone: number;
}

const FLOWER_LIFE = 1150;
const RING_LIFE = 900;
const RINGS = [0, 130, 260];
/** Pale blossom pinks: petal, petal edge, centre. */
const TONES = [
  ["#f6b8c6", "#ea93a8"],
  ["#f9cdd7", "#ee9fb2"],
  ["#f3a6b8", "#e1879d"],
] as const;
const CENTRE = "#f2c55c";

/** Where each flower goes. `rand` returns 0 to 1; pass a seeded one to test. */
export function flowerSeeds(count: number, rand: () => number = Math.random): FlowerSeed[] {
  return Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.7,
    dist: 34 + rand() * 46,
    size: 7 + rand() * 5,
    delay: rand() * 90,
    rotation: rand() * Math.PI * 2,
    spin: (rand() - 0.5) * 2.4,
    tone: Math.floor(rand() * TONES.length) % TONES.length,
  }));
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
function easeOutBack(t: number) {
  const c = 1.6;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}
const fade = (u: number, from: number) => (u <= from ? 1 : Math.max(0, 1 - (u - from) / (1 - from)));

type Burst =
  | { kind: "flowers"; start: number; x: number; y: number; seeds: FlowerSeed[] }
  | { kind: "ripples"; start: number; rect: DOMRect; radius: number; color: string };

let canvas: HTMLCanvasElement | null = null;
let frame = 0;
const bursts: Burst[] = [];

function surface(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "2147483000" });
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (!canvas.isConnected) document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** One notched petal pointing up from the flower's centre. */
function petal(ctx: CanvasRenderingContext2D, len: number, wid: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-wid, -len * 0.35, -wid * 0.95, -len * 0.92, -wid * 0.28, -len);
  ctx.lineTo(0, -len * 0.84);
  ctx.lineTo(wid * 0.28, -len);
  ctx.bezierCurveTo(wid * 0.95, -len * 0.92, wid, -len * 0.35, 0, 0);
  ctx.closePath();
}

function drawFlowers(ctx: CanvasRenderingContext2D, b: Extract<Burst, { kind: "flowers" }>, now: number): boolean {
  let alive = false;
  for (const s of b.seeds) {
    const u = (now - b.start - s.delay) / FLOWER_LIFE;
    if (u >= 1) continue;
    alive = true;
    if (u < 0) continue;
    const travel = easeOut(Math.min(u * 1.5, 1));
    const open = Math.max(0, easeOutBack(Math.min(u * 2.2, 1)));
    const x = b.x + Math.cos(s.angle) * s.dist * travel;
    const y = b.y + Math.sin(s.angle) * s.dist * travel + 18 * u * u;
    const [fill, edge] = TONES[s.tone]!;
    ctx.save();
    ctx.globalAlpha = fade(u, 0.55);
    ctx.translate(x, y);
    ctx.rotate(s.rotation + s.spin * u);
    ctx.scale(open, open);
    for (let i = 0; i < 5; i++) {
      petal(ctx, s.size, s.size * 0.55);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = edge;
      ctx.stroke();
      ctx.rotate((Math.PI * 2) / 5);
    }
    ctx.beginPath();
    ctx.arc(0, 0, s.size * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = CENTRE;
    ctx.fill();
    ctx.restore();
  }
  return alive;
}

function drawRipples(ctx: CanvasRenderingContext2D, b: Extract<Burst, { kind: "ripples" }>, now: number): boolean {
  let alive = false;
  for (const delay of RINGS) {
    const u = (now - b.start - delay) / RING_LIFE;
    if (u >= 1) continue;
    alive = true;
    if (u < 0) continue;
    const grow = 3 + easeOut(u) * 40;
    const { left, top, width, height } = b.rect;
    ctx.save();
    ctx.globalAlpha = (1 - u) ** 1.6 * 0.45;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.6 * (1 - u) + 0.4;
    ctx.beginPath();
    ctx.roundRect(left - grow, top - grow, width + grow * 2, height + grow * 2, b.radius + grow);
    ctx.stroke();
    ctx.restore();
  }
  return alive;
}

function tick(now: number) {
  frame = 0;
  const ctx = surface();
  if (!ctx || !canvas) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]!;
    const alive = b.kind === "flowers" ? drawFlowers(ctx, b, now) : drawRipples(ctx, b, now);
    if (!alive) bursts.splice(i, 1);
  }
  if (bursts.length) frame = requestAnimationFrame(tick);
  else canvas.remove();
}

/**
 * Plays the chosen effect for a press at (x, y) on a button with this rectangle, in viewport pixels.
 * Does nothing for "none" or when the person has asked their device for less motion.
 */
export function bloom(effect: ClickEffect, x: number, y: number, rect: DOMRect, radius = 12) {
  if (effect === "none" || typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const start = performance.now();
  if (effect === "flowers") bursts.push({ kind: "flowers", start, x, y, seeds: flowerSeeds(8) });
  else bursts.push({ kind: "ripples", start, rect, radius, color: getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#888" });
  if (!frame) frame = requestAnimationFrame(tick);
}
