import type { FxKind, LayerFx } from "@vash/schema";
import type { Ctx } from "./render";

export interface FxPresetMeta {
  kind: FxKind;
  label: string;
  category: "Lighting" | "Lens" | "Stylize" | "Film" | "Particles";
  description: string;
  secondaryLabel: string;
  defaultIntensity: number;
  defaultSecondary: number;
  defaultColor: string;
}

export const FX_PRESETS: readonly FxPresetMeta[] = [
  { kind: "glow", label: "Glow", category: "Lighting", description: "Soft bloom around the brightest parts", secondaryLabel: "Threshold", defaultIntensity: 0.65, defaultSecondary: 0.35, defaultColor: "#FFFFFF" },
  { kind: "halation", label: "Halation", category: "Film", description: "Warm film-style glow around bright edges", secondaryLabel: "Scatter", defaultIntensity: 0.6, defaultSecondary: 0.5, defaultColor: "#FF5A2A" },
  { kind: "streak", label: "Light streak", category: "Lighting", description: "Flare streaks across the highlights", secondaryLabel: "Angle", defaultIntensity: 0.65, defaultSecondary: 0.15, defaultColor: "#D8E8FF" },
  { kind: "rays", label: "Light rays", category: "Lighting", description: "Beams of light spreading from bright areas", secondaryLabel: "Spread", defaultIntensity: 0.55, defaultSecondary: 0.5, defaultColor: "#FFF2D6" },
  { kind: "prism", label: "Prism", category: "Lens", description: "Red, green and blue fringes near the edges", secondaryLabel: "Angle", defaultIntensity: 0.55, defaultSecondary: 0.25, defaultColor: "#FF4D8D" },
  { kind: "shake", label: "Camera shake", category: "Lens", description: "Handheld wobble and drift", secondaryLabel: "Speed", defaultIntensity: 0.45, defaultSecondary: 0.5, defaultColor: "#FFFFFF" },
  { kind: "kaleido", label: "Kaleidoscope", category: "Stylize", description: "Mirrored slices around the centre", secondaryLabel: "Segments", defaultIntensity: 0.75, defaultSecondary: 0.5, defaultColor: "#FFFFFF" },
  { kind: "glitch", label: "Glitch", category: "Stylize", description: "Torn slices and a colour split, like a broken signal", secondaryLabel: "Rate", defaultIntensity: 0.55, defaultSecondary: 0.5, defaultColor: "#00F0FF" },
  { kind: "scanlines", label: "Scanlines", category: "Stylize", description: "Lines like an old TV screen", secondaryLabel: "Density", defaultIntensity: 0.55, defaultSecondary: 0.5, defaultColor: "#7CFFB2" },
  { kind: "film", label: "Old film", category: "Film", description: "Grain, dust and scratches", secondaryLabel: "Grain", defaultIntensity: 0.5, defaultSecondary: 0.55, defaultColor: "#E8D8B8" },
  { kind: "duotone", label: "Duotone", category: "Stylize", description: "Two tones: dark ink and one colour", secondaryLabel: "Contrast", defaultIntensity: 0.7, defaultSecondary: 0.5, defaultColor: "#38BDF8" },
  { kind: "mosaic", label: "Mosaic", category: "Stylize", description: "Large square pixels", secondaryLabel: "Block size", defaultIntensity: 0.45, defaultSecondary: 0.5, defaultColor: "#FFFFFF" },
  { kind: "halftone", label: "Halftone", category: "Stylize", description: "Printed dots, bigger where the picture is darker", secondaryLabel: "Dot size", defaultIntensity: 0.85, defaultSecondary: 0.35, defaultColor: "#F4EFE6" },
  { kind: "leak", label: "Light leak", category: "Lighting", description: "Warm light drifting in from the edges, like an old camera", secondaryLabel: "Drift", defaultIntensity: 0.6, defaultSecondary: 0.5, defaultColor: "#FF8A3D" },
  { kind: "vhs", label: "VHS tape", category: "Film", description: "Soft picture, colour bleed and a rolling tracking line", secondaryLabel: "Tracking", defaultIntensity: 0.6, defaultSecondary: 0.5, defaultColor: "#FF3B6B" },
  { kind: "vignette", label: "Vignette", category: "Lens", description: "Darker corners that draw the eye to the centre", secondaryLabel: "Size", defaultIntensity: 0.6, defaultSecondary: 0.5, defaultColor: "#000000" },
  { kind: "zoomblur", label: "Zoom blur", category: "Lens", description: "Streaks rushing out from the centre, like a fast push in", secondaryLabel: "Pulse", defaultIntensity: 0.45, defaultSecondary: 0, defaultColor: "#FFFFFF" },
  { kind: "neon", label: "Neon edge", category: "Lighting", description: "A glowing coloured outline around the shape", secondaryLabel: "Tint", defaultIntensity: 0.6, defaultSecondary: 0.2, defaultColor: "#3DF5FF" },
  { kind: "snow", label: "Snow", category: "Particles", description: "Soft flakes drifting down", secondaryLabel: "Flake size", defaultIntensity: 0.55, defaultSecondary: 0.5, defaultColor: "#FFFFFF" },
  { kind: "rain", label: "Rain", category: "Particles", description: "Falling streaks and a slightly darker sky", secondaryLabel: "Wind", defaultIntensity: 0.55, defaultSecondary: 0.35, defaultColor: "#CFE0FF" },
  { kind: "confetti", label: "Confetti", category: "Particles", description: "Colourful pieces tumbling down", secondaryLabel: "Piece size", defaultIntensity: 0.55, defaultSecondary: 0.5, defaultColor: "#FF4D8D" },
  { kind: "chromakey", label: "Color key", category: "Stylize", description: "Make a solid background colour transparent", secondaryLabel: "Softness", defaultIntensity: 0.4, defaultSecondary: 0.25, defaultColor: "#00FF00" },
  { kind: "pixelate", label: "Pixelate", category: "Stylize", description: "Crisp square pixel grid", secondaryLabel: "Contrast", defaultIntensity: 0.5, defaultSecondary: 0.3, defaultColor: "#FFFFFF" },
  { kind: "sepia", label: "Warm sepia", category: "Film", description: "Classic warm monochrome film tone", secondaryLabel: "Contrast", defaultIntensity: 0.85, defaultSecondary: 0.35, defaultColor: "#D9B382" },
  { kind: "invert", label: "Negative", category: "Stylize", description: "Invert colours like film negative", secondaryLabel: "Blend", defaultIntensity: 1, defaultSecondary: 0, defaultColor: "#FFFFFF" },
  { kind: "posterize", label: "Posterize", category: "Stylize", description: "Reduce colours into bold graphic bands", secondaryLabel: "Bands", defaultIntensity: 0.65, defaultSecondary: 0.45, defaultColor: "#FFFFFF" },
  { kind: "letterbox", label: "Cinema bars", category: "Lens", description: "Widescreen black bars top and bottom", secondaryLabel: "Fade", defaultIntensity: 0.55, defaultSecondary: 1, defaultColor: "#000000" },
  { kind: "rgb-split", label: "RGB split", category: "Lens", description: "Animated red and cyan channel drift", secondaryLabel: "Speed", defaultIntensity: 0.5, defaultSecondary: 0.5, defaultColor: "#00F0FF" },
  { kind: "vignette-pulse", label: "Pulse vignette", category: "Lighting", description: "Rhythmic breathing edge vignette", secondaryLabel: "Rate", defaultIntensity: 0.6, defaultSecondary: 0.45, defaultColor: "#000000" },
] as const;

export function fxPresetMeta(kind: FxKind): FxPresetMeta | undefined {
  return FX_PRESETS.find((p) => p.kind === kind);
}

/** Deterministic PRNG (Mulberry32) seeded per quantized frame time so exports match previews. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic motion offset for camera-shake / gate-weave FX (`s-shake`, subtle weave in `s-film`). */
export function fxShakeOffset(
  fx: LayerFx | null | undefined,
  tMs: number,
  width = 1080,
): { dx: number; dy: number; scale: number; rotationDeg: number } {
  if (!fx || fx.intensity <= 0) return { dx: 0, dy: 0, scale: 1, rotationDeg: 0 };
  const t = Math.max(0, tMs) / 1000;
  if (fx.kind === "shake") {
    const freq = 3 + fx.secondary * 12;
    const amp = fx.intensity * width * 0.032;
    const dx = (Math.sin(t * freq * 1.7 + 0.3) * 0.65 + Math.sin(t * freq * 3.1 + 1.9) * 0.35) * amp;
    const dy = (Math.cos(t * freq * 1.3 + 1.1) * 0.65 + Math.cos(t * freq * 2.9 + 0.7) * 0.35) * amp;
    const rot = Math.sin(t * freq * 1.1 + 2.4) * fx.intensity * 2.8;
    const scale = 1 + fx.intensity * 0.06; // subtle zoom cushion so edges do not clip
    return { dx, dy, scale, rotationDeg: rot };
  }
  if (fx.kind === "film") {
    const amp = fx.intensity * 2.5;
    const dx = Math.sin(t * 24.1) * amp * 0.4;
    const dy = Math.cos(t * 17.3) * amp * 0.7;
    return { dx, dy, scale: 1 + fx.intensity * 0.01, rotationDeg: 0 };
  }
  return { dx: 0, dy: 0, scale: 1, rotationDeg: 0 };
}

type ScratchCanvas = HTMLCanvasElement | OffscreenCanvas;

function makeScratch(width: number, height: number): { canvas: ScratchCanvas; ctx: Ctx } | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) return { canvas, ctx };
  }
  return null;
}

function setFilter(ctx: Ctx, value: string): void {
  if ("filter" in ctx) (ctx as CanvasRenderingContext2D).filter = value;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  if (!Number.isFinite(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawShiftedChannel(
  target: Ctx,
  src: ScratchCanvas,
  w: number,
  h: number,
  dx: number,
  dy: number,
  tint: string,
): void {
  const tmp = makeScratch(w, h);
  if (!tmp) return;
  tmp.ctx.clearRect(0, 0, w, h);
  tmp.ctx.drawImage(src, dx, dy, w, h);
  tmp.ctx.globalCompositeOperation = "multiply";
  tmp.ctx.fillStyle = tint;
  tmp.ctx.fillRect(0, 0, w, h);
  tmp.ctx.globalCompositeOperation = "source-over";
  target.drawImage(tmp.canvas, 0, 0, w, h);
}

/**
 * Draws `src`, then particles from `paint` on top, kept inside the layer's own shape.
 * `count` grows with the layer's area so a small sticker doesn't get a blizzard.
 */
function withParticles(ctx: Ctx, src: ScratchCanvas, w: number, h: number, paint: (p: Ctx, rand: () => number, count: number, unit: number) => void, intensity: number): void {
  const tmp = makeScratch(w, h);
  ctx.drawImage(src, 0, 0, w, h);
  if (!tmp) return;
  const unit = Math.min(w, h) / 720;
  const area = Math.max(0.12, Math.min(1, (w * h) / (1080 * 1920)));
  const count = Math.round((30 + intensity * 190) * area);
  // The same seed every frame: each particle keeps its own path, so previews and exports match.
  paint(tmp.ctx, mulberry32(0x5eed), count, unit);
  tmp.ctx.globalCompositeOperation = "destination-in";
  tmp.ctx.drawImage(src, 0, 0, w, h);
  ctx.drawImage(tmp.canvas, 0, 0, w, h);
}

const CONFETTI_COLOURS = ["#FDE047", "#60A5FA", "#4ADE80", "#FB923C", "#F9A8D4", "#FFFFFF"];

/**
 * Applies an optical or stylize effect onto `ctx` using
 * `src` (pre-rendered at pixel dimensions `width` x `height`). Assumes `ctx` is already
 * in pixel space (0..width, 0..height) or scaled to accept `(0, 0, width, height)`.
 */
export function applyCanvasFx(
  ctx: Ctx,
  src: ScratchCanvas,
  width: number,
  height: number,
  fx: LayerFx,
  tMs: number,
): void {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const intensity = Math.max(0, Math.min(1, fx.intensity));
  const secondary = Math.max(0, Math.min(1, fx.secondary));

  if (fx.kind === "none" || intensity <= 0) {
    ctx.drawImage(src, 0, 0, w, h);
    return;
  }

  switch (fx.kind) {
    case "glow": {
      ctx.drawImage(src, 0, 0, w, h);
      const blur = Math.max(2, Math.round((8 + intensity * 38) * (Math.min(w, h) / 720)));
      const brightness = 1 + (1 - secondary) * 0.9;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.25 + intensity * 0.65;
      setFilter(ctx, `blur(${blur}px) brightness(${brightness.toFixed(2)}) contrast(${(1.1 + secondary * 0.7).toFixed(2)})`);
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, `blur(${Math.max(1, Math.round(blur * 0.35))}px) brightness(${brightness.toFixed(2)})`);
      ctx.globalAlpha = intensity * 0.45;
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, "none");
      if (fx.color && fx.color.toUpperCase() !== "#FFFFFF") {
        ctx.globalAlpha = intensity * 0.16;
        ctx.fillStyle = fx.color;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      return;
    }

    case "halation": {
      ctx.drawImage(src, 0, 0, w, h);
      const hal = makeScratch(w, h);
      if (!hal) return;
      const radius = Math.max(3, Math.round((10 + secondary * 32) * (Math.min(w, h) / 720)));
      hal.ctx.save();
      setFilter(hal.ctx, `blur(${radius}px) contrast(1.45) brightness(1.15)`);
      hal.ctx.drawImage(src, 0, 0, w, h);
      setFilter(hal.ctx, "none");
      hal.ctx.globalCompositeOperation = "multiply";
      hal.ctx.fillStyle = fx.color || "#FF5A2A";
      hal.ctx.fillRect(0, 0, w, h);
      hal.ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.28 + intensity * 0.62;
      ctx.drawImage(hal.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "streak": {
      ctx.drawImage(src, 0, 0, w, h);
      const tmp = makeScratch(w, h);
      if (!tmp) return;
      const angle = (secondary - 0.5) * Math.PI * 0.6;
      const streakW = Math.max(6, Math.round(w * (0.04 + intensity * 0.18)));
      tmp.ctx.save();
      tmp.ctx.translate(w / 2, h / 2);
      tmp.ctx.rotate(angle);
      tmp.ctx.scale(1 + intensity * 1.8, 0.28);
      setFilter(tmp.ctx, `blur(${Math.max(2, Math.round(streakW * 0.08))}px) contrast(1.8) brightness(1.15)`);
      tmp.ctx.drawImage(src, -w / 2, -h / 2, w, h);
      setFilter(tmp.ctx, "none");
      tmp.ctx.globalCompositeOperation = "multiply";
      tmp.ctx.fillStyle = fx.color || "#D8E8FF";
      tmp.ctx.fillRect(-w, -h, w * 2, h * 2);
      tmp.ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.22 + intensity * 0.58;
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "rays": {
      ctx.drawImage(src, 0, 0, w, h);
      const passes = 6;
      const spread = 0.03 + secondary * 0.12;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 1; i <= passes; i++) {
        const s = 1 + (i / passes) * spread * (0.5 + intensity);
        ctx.globalAlpha = (intensity * 0.26) / i;
        const dw = w * s;
        const dh = h * s;
        ctx.drawImage(src, (w - dw) / 2, (h - dh) * 0.32, dw, dh);
      }
      ctx.restore();
      return;
    }

    case "prism": {
      const shift = Math.max(1, (2 + intensity * 24) * (Math.min(w, h) / 720));
      const ang = secondary * Math.PI * 2;
      const dx = Math.cos(ang) * shift;
      const dy = Math.sin(ang) * shift;
      const out = makeScratch(w, h);
      if (!out) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      out.ctx.globalCompositeOperation = "lighter";
      drawShiftedChannel(out.ctx, src, w, h, dx, dy, "#FF2A2A");
      drawShiftedChannel(out.ctx, src, w, h, 0, 0, "#2AFF2A");
      drawShiftedChannel(out.ctx, src, w, h, -dx, -dy, "#2A6BFF");
      ctx.drawImage(out.canvas, 0, 0, w, h);
      return;
    }

    case "glitch": {
      const rateMs = Math.max(40, Math.round(220 - secondary * 165));
      const tick = Math.floor(Math.max(0, tMs) / rateMs) + 1;
      const rand = mulberry32(tick * 2654435761);
      ctx.drawImage(src, 0, 0, w, h);
      const shift = Math.max(2, intensity * w * 0.06);
      const slices = 4 + Math.round(intensity * 14);
      ctx.save();
      for (let i = 0; i < slices; i++) {
        const sy = Math.floor(rand() * h);
        const sh = Math.max(3, Math.floor((0.015 + rand() * 0.07) * h));
        const ox = (rand() - 0.5) * 2 * shift;
        ctx.drawImage(src, 0, sy, w, Math.min(sh, h - sy), ox, sy, w, Math.min(sh, h - sy));
      }
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.25 + intensity * 0.35;
      const rgbShift = (rand() - 0.3) * shift * 0.55;
      drawShiftedChannel(ctx, src, w, h, rgbShift, 0, fx.color || "#00F0FF");
      ctx.restore();
      return;
    }

    case "scanlines": {
      ctx.drawImage(src, 0, 0, w, h);
      const step = Math.max(2, Math.round(10 - secondary * 7));
      const lineAlpha = 0.15 + intensity * 0.55;
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${lineAlpha.toFixed(3)})`;
      for (let y = 0; y < h; y += step) {
        ctx.fillRect(0, y, w, Math.max(1, Math.floor(step * 0.45)));
      }
      if (fx.color && fx.color.toUpperCase() !== "#FFFFFF") {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = intensity * 0.14;
        ctx.fillStyle = fx.color;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
      return;
    }

    case "kaleido": {
      const segments = Math.max(4, Math.min(16, (2 + Math.round(secondary * 6)) * 2));
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.hypot(cx, cy);
      const angleStep = (Math.PI * 2) / segments;
      const spin = (tMs / 1000) * 0.15 * intensity;
      ctx.save();
      for (let i = 0; i < segments; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(i * angleStep + spin);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, -angleStep / 2 - 0.01, angleStep / 2 + 0.01);
        ctx.closePath();
        ctx.clip();
        if (i % 2 === 1) ctx.scale(1, -1);
        ctx.drawImage(src, -cx, -cy, w, h);
        ctx.restore();
      }
      ctx.restore();
      if (intensity < 0.99) {
        ctx.save();
        ctx.globalAlpha = 1 - intensity;
        ctx.drawImage(src, 0, 0, w, h);
        ctx.restore();
      }
      return;
    }

    case "film": {
      ctx.drawImage(src, 0, 0, w, h);
      const tick = Math.floor(Math.max(0, tMs) / 42) + 7;
      const rand = mulberry32(tick * 1597334677);
      const [tr, tg, tb] = hexToRgb(fx.color || "#E8D8B8");
      ctx.save();
      // Warm archival wash
      ctx.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${(intensity * 0.16).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      // Grain + specks
      const specks = Math.round((80 + secondary * 260) * intensity);
      for (let i = 0; i < specks; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 0.7 + rand() * 1.9;
        ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${(0.14 * intensity).toFixed(2)})` : `rgba(18,16,12,${(0.22 * intensity).toFixed(2)})`;
        ctx.fillRect(x, y, r, r);
      }
      // Vertical hairline scratches
      const scratches = 1 + Math.round(intensity * 3);
      ctx.strokeStyle = `rgba(255,248,230,${(0.22 * intensity).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, w * 0.0014);
      for (let i = 0; i < scratches; i++) {
        if (rand() < 0.55) continue;
        const sx = rand() * w;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + (rand() - 0.5) * 6, h);
        ctx.stroke();
      }
      // Vignette
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.hypot(w, h) * 0.56);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${(0.55 * intensity).toFixed(2)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return;
    }

    case "duotone": {
      const tmp = makeScratch(w, h);
      if (!tmp) return;
      const contrast = 1 + secondary * 0.9;
      tmp.ctx.save();
      setFilter(tmp.ctx, `grayscale(1) contrast(${contrast.toFixed(2)})`);
      tmp.ctx.drawImage(src, 0, 0, w, h);
      setFilter(tmp.ctx, "none");
      // Highlight tint
      tmp.ctx.globalCompositeOperation = "multiply";
      tmp.ctx.fillStyle = fx.color || "#38BDF8";
      tmp.ctx.fillRect(0, 0, w, h);
      // Deep shadow lift
      tmp.ctx.globalCompositeOperation = "lighten";
      tmp.ctx.fillStyle = "#101420";
      tmp.ctx.fillRect(0, 0, w, h);
      // Preserve source alpha for transparent layers
      tmp.ctx.globalCompositeOperation = "destination-in";
      tmp.ctx.drawImage(src, 0, 0, w, h);
      tmp.ctx.restore();

      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = intensity;
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "mosaic": {
      const block = Math.max(3, Math.round(4 + (intensity * 0.7 + secondary * 0.3) * 44));
      const sw = Math.max(2, Math.round(w / block));
      const sh = Math.max(2, Math.round(h / block));
      const small = makeScratch(sw, sh);
      if (!small) return;
      small.ctx.imageSmoothingEnabled = true;
      small.ctx.drawImage(src, 0, 0, sw, sh);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small.canvas, 0, 0, sw, sh, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "halftone": {
      const cell = Math.max(4, Math.round((6 + secondary * 22) * (Math.min(w, h) / 720)));
      const cols = Math.max(1, Math.ceil(w / cell));
      const rows = Math.max(1, Math.ceil(h / cell));
      const small = makeScratch(cols, rows);
      const tmp = makeScratch(w, h);
      if (!small || !tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      small.ctx.drawImage(src, 0, 0, cols, rows);
      const px = small.ctx.getImageData(0, 0, cols, rows).data;
      tmp.ctx.fillStyle = fx.color || "#F4EFE6";
      tmp.ctx.fillRect(0, 0, w, h);
      // Each dot is printed in the picture's own colour, larger where it is darker.
      const maxR = cell * 0.62;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const lum = (px[i]! * 0.299 + px[i + 1]! * 0.587 + px[i + 2]! * 0.114) / 255;
          const r = maxR * Math.sqrt(0.08 + 0.92 * (1 - lum));
          if (r < 0.4 || lum > 0.97 || px[i + 3]! < 24) continue;
          tmp.ctx.fillStyle = `rgb(${Math.round(px[i]! * 0.85)}, ${Math.round(px[i + 1]! * 0.85)}, ${Math.round(px[i + 2]! * 0.85)})`;
          tmp.ctx.beginPath();
          tmp.ctx.arc(x * cell + cell / 2, y * cell + cell / 2, r, 0, Math.PI * 2);
          tmp.ctx.fill();
        }
      }
      tmp.ctx.globalCompositeOperation = "destination-in";
      tmp.ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = intensity;
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "leak": {
      const tmp = makeScratch(w, h);
      if (!tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      const t = (Math.max(0, tMs) / 1000) * (0.1 + secondary * 0.5);
      const [r, g, b] = hexToRgb(fx.color || "#FF8A3D");
      const big = Math.max(w, h);
      const blobs: Array<[number, number, number]> = [
        [0.08 + Math.sin(t * 1.3) * 0.1, 0.2 + Math.cos(t * 0.9) * 0.2, 0.75],
        [0.95 + Math.cos(t * 0.7) * 0.08, 0.75 + Math.sin(t * 1.1) * 0.15, 0.6],
      ];
      for (const [bx, by, br] of blobs) {
        const cx = bx * w;
        const cy = by * h;
        const grad = tmp.ctx.createRadialGradient(cx, cy, 0, cx, cy, big * br);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.9)`);
        grad.addColorStop(0.45, `rgba(${r}, ${Math.min(255, g + 60)}, ${Math.min(255, b + 40)}, 0.35)`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        tmp.ctx.fillStyle = grad;
        tmp.ctx.fillRect(0, 0, w, h);
      }
      tmp.ctx.globalCompositeOperation = "destination-in";
      tmp.ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = intensity;
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "vhs": {
      const unit = Math.min(w, h) / 720;
      ctx.save();
      setFilter(ctx, `blur(${(intensity * 1.6 * unit).toFixed(2)}px) saturate(${(1 + intensity * 0.4).toFixed(2)})`);
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, "none");
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.18 + intensity * 0.3;
      drawShiftedChannel(ctx, src, w, h, (3 + intensity * 9) * unit, 0, fx.color || "#FF3B6B");
      ctx.restore();
      // A band that rolls down the picture, shifting the rows inside it.
      const period = 4000 - secondary * 2800;
      const bandY = ((Math.max(0, tMs) % period) / period) * (h * 1.2) - h * 0.1;
      const bandH = Math.max(4, h * (0.03 + intensity * 0.05));
      const top = Math.max(0, Math.floor(bandY));
      const bottom = Math.min(h, Math.ceil(bandY + bandH));
      if (bottom > top) {
        ctx.drawImage(src, 0, top, w, bottom - top, (6 + intensity * 18) * unit, top, w, bottom - top);
        ctx.save();
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.05 + intensity * 0.12).toFixed(3)})`;
        ctx.fillRect(0, top, w, bottom - top);
        ctx.restore();
      }
      return;
    }

    case "vignette": {
      const tmp = makeScratch(w, h);
      if (!tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      const [r, g, b] = hexToRgb(fx.color || "#000000");
      const outer = Math.hypot(w, h) / 2;
      const inner = outer * (0.15 + secondary * 0.55);
      const grad = tmp.ctx.createRadialGradient(w / 2, h / 2, inner, w / 2, h / 2, outer);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${(0.35 + intensity * 0.6).toFixed(3)})`);
      tmp.ctx.fillStyle = grad;
      tmp.ctx.fillRect(0, 0, w, h);
      tmp.ctx.globalCompositeOperation = "destination-in";
      tmp.ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      return;
    }

    case "zoomblur": {
      const t = Math.max(0, tMs) / 1000;
      const pulse = 1 - secondary + secondary * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2));
      const amount = (0.02 + intensity * 0.16) * pulse;
      const steps = 8;
      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      for (let k = 1; k <= steps; k++) {
        const s = 1 + (amount * k) / steps;
        ctx.globalAlpha = (1 - k / (steps + 1)) * 0.3;
        ctx.drawImage(src, (w - w * s) / 2, (h - h * s) / 2, w * s, h * s);
      }
      ctx.restore();
      return;
    }

    case "neon": {
      const c = fx.color || "#3DF5FF";
      const r = (3 + intensity * 18) * (Math.min(w, h) / 720) + 2;
      ctx.save();
      setFilter(ctx, `drop-shadow(0 0 ${r.toFixed(1)}px ${c}) drop-shadow(0 0 ${(r * 2.2).toFixed(1)}px ${c})`);
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, "none");
      ctx.restore();
      if (secondary > 0) {
        const tmp = makeScratch(w, h);
        if (tmp) {
          tmp.ctx.fillStyle = c;
          tmp.ctx.fillRect(0, 0, w, h);
          tmp.ctx.globalCompositeOperation = "destination-in";
          tmp.ctx.drawImage(src, 0, 0, w, h);
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = secondary * 0.6;
          ctx.drawImage(tmp.canvas, 0, 0, w, h);
          ctx.restore();
        }
      }
      return;
    }

    case "snow": {
      const t = Math.max(0, tMs) / 1000;
      const [r, g, b] = hexToRgb(fx.color || "#FFFFFF");
      withParticles(ctx, src, w, h, (p, rand, count, unit) => {
        for (let i = 0; i < count; i++) {
          const x0 = rand();
          const y0 = rand();
          const speed = 0.05 + rand() * 0.08;
          const size = (2 + rand() * 4.5) * unit * (0.5 + secondary);
          const sway = rand() * Math.PI * 2;
          const alpha = 0.55 + rand() * 0.4;
          const y = ((y0 + t * speed) % 1.05) * h - size;
          const x = x0 * w + Math.sin(t * 1.3 + sway) * 14 * unit;
          p.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
          p.beginPath();
          p.arc(x, y, size, 0, Math.PI * 2);
          p.fill();
        }
      }, intensity);
      return;
    }

    case "rain": {
      const t = Math.max(0, tMs) / 1000;
      const [r, g, b] = hexToRgb(fx.color || "#CFE0FF");
      const slant = (secondary - 0.2) * 0.6;
      withParticles(ctx, src, w, h, (p, rand, count, unit) => {
        p.fillStyle = `rgba(8, 16, 32, ${(0.06 + intensity * 0.14).toFixed(3)})`;
        p.fillRect(0, 0, w, h);
        p.lineCap = "round";
        for (let i = 0; i < count * 1.5; i++) {
          const x0 = rand();
          const y0 = rand();
          const speed = 0.9 + rand() * 0.7;
          const len = (22 + rand() * 30) * unit;
          const alpha = 0.3 + rand() * 0.35;
          const y = ((y0 + t * speed) % 1.1) * h - len;
          const x = ((x0 + slant * ((y0 + t * speed) % 1.1)) % 1.2) * w;
          p.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
          p.lineWidth = Math.max(1, 2.2 * unit);
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x + slant * len, y + len);
          p.stroke();
        }
      }, intensity);
      return;
    }

    case "confetti": {
      const t = Math.max(0, tMs) / 1000;
      const colours = [fx.color || "#FF4D8D", ...CONFETTI_COLOURS];
      withParticles(ctx, src, w, h, (p, rand, count, unit) => {
        for (let i = 0; i < count; i++) {
          const x0 = rand();
          const y0 = rand();
          const speed = 0.12 + rand() * 0.12;
          const size = (6 + rand() * 7) * unit * (0.5 + secondary);
          const spin = (rand() - 0.5) * 8;
          const phase = rand() * Math.PI * 2;
          const colour = colours[Math.floor(rand() * colours.length)]!;
          const y = ((y0 + t * speed) % 1.05) * h - size;
          const x = x0 * w + Math.sin(t * 2 + phase) * 18 * unit;
          p.save();
          p.translate(x, y);
          p.rotate(phase + t * spin);
          // Tumbling: the piece looks thinner as it turns edge-on.
          p.scale(1, Math.abs(Math.cos(t * 3 + phase)) * 0.8 + 0.2);
          p.fillStyle = colour;
          p.fillRect(-size / 2, -size / 4, size, size / 2);
          p.restore();
        }
      }, intensity);
      return;
    }

    case "chromakey": {
      const tmp = makeScratch(w, h);
      if (!tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      tmp.ctx.drawImage(src, 0, 0, w, h);
      if ("getImageData" in tmp.ctx && typeof tmp.ctx.getImageData === "function") {
        const img = tmp.ctx.getImageData(0, 0, w, h);
        const data = img.data;
        const [kr, kg, kb] = hexToRgb(fx.color || "#00FF00");
        const tol = 24 + intensity * 190;
        const feather = Math.max(8, secondary * 90);
        for (let i = 0; i < data.length; i += 4) {
          const dr = data[i]! - kr;
          const dg = data[i + 1]! - kg;
          const db = data[i + 2]! - kb;
          const dist = Math.hypot(dr, dg, db);
          if (dist < tol) data[i + 3] = 0;
          else if (dist < tol + feather) data[i + 3] = Math.round(data[i + 3]! * ((dist - tol) / feather));
        }
        tmp.ctx.putImageData(img, 0, 0);
      }
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      return;
    }

    case "pixelate": {
      const block = Math.max(2, Math.round(3 + intensity * 38));
      const sw = Math.max(2, Math.round(w / block));
      const sh = Math.max(2, Math.round(h / block));
      const small = makeScratch(sw, sh);
      if (!small) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      setFilter(small.ctx, `contrast(${(1 + secondary * 0.6).toFixed(2)})`);
      small.ctx.drawImage(src, 0, 0, sw, sh);
      setFilter(small.ctx, "none");
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small.canvas, 0, 0, sw, sh, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "sepia": {
      ctx.save();
      setFilter(ctx, `sepia(${intensity.toFixed(2)}) contrast(${(1 + secondary * 0.45).toFixed(2)})`);
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, "none");
      ctx.restore();
      return;
    }

    case "invert": {
      ctx.save();
      setFilter(ctx, `invert(${intensity.toFixed(2)})`);
      ctx.drawImage(src, 0, 0, w, h);
      setFilter(ctx, "none");
      ctx.restore();
      return;
    }

    case "posterize": {
      const tmp = makeScratch(w, h);
      if (!tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      tmp.ctx.drawImage(src, 0, 0, w, h);
      if ("getImageData" in tmp.ctx && typeof tmp.ctx.getImageData === "function") {
        const img = tmp.ctx.getImageData(0, 0, w, h);
        const data = img.data;
        const levels = Math.max(2, Math.round(2 + (1 - secondary) * 8));
        const step = 255 / (levels - 1);
        for (let i = 0; i < data.length; i += 4) {
          data[i] = Math.round(Math.round(data[i]! / step) * step);
          data[i + 1] = Math.round(Math.round(data[i + 1]! / step) * step);
          data[i + 2] = Math.round(Math.round(data[i + 2]! / step) * step);
        }
        tmp.ctx.putImageData(img, 0, 0);
      }
      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = intensity;
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      ctx.restore();
      return;
    }

    case "letterbox": {
      ctx.drawImage(src, 0, 0, w, h);
      const barH = Math.round(h * (0.04 + intensity * 0.14));
      const [r, g, b] = hexToRgb(fx.color || "#000000");
      ctx.save();
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.5 + secondary * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
      ctx.restore();
      return;
    }

    case "rgb-split": {
      const t = (Math.max(0, tMs) / 1000) * (1 + secondary * 4);
      const shift = Math.sin(t * 2.5) * (4 + intensity * 18) * (Math.min(w, h) / 720);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35 + intensity * 0.35;
      drawShiftedChannel(ctx, src, w, h, shift, 0, "#FF2E63");
      drawShiftedChannel(ctx, src, w, h, -shift, 0, fx.color || "#00F0FF");
      ctx.restore();
      return;
    }

    case "vignette-pulse": {
      const t = (Math.max(0, tMs) / 1000) * (0.8 + secondary * 2.5);
      const wave = 0.55 + 0.45 * Math.sin(t * Math.PI * 2);
      const tmp = makeScratch(w, h);
      if (!tmp) {
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
      const [r, g, b] = hexToRgb(fx.color || "#000000");
      const outer = Math.hypot(w, h) / 2;
      const inner = outer * (0.2 + (1 - wave) * 0.25);
      const grad = tmp.ctx.createRadialGradient(w / 2, h / 2, inner, w / 2, h / 2, outer);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${((0.3 + intensity * 0.65) * wave).toFixed(3)})`);
      tmp.ctx.fillStyle = grad;
      tmp.ctx.fillRect(0, 0, w, h);
      tmp.ctx.globalCompositeOperation = "destination-in";
      tmp.ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      ctx.drawImage(tmp.canvas, 0, 0, w, h);
      return;
    }

    case "shake":
    default:
      ctx.drawImage(src, 0, 0, w, h);
      return;
  }
}
