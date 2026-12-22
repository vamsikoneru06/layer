import type { Fill } from "@vash/schema";

/** A colour as the picker edits it: hue 0–360, saturation, value and alpha 0–1. */
export type Hsv = { h: number; s: number; v: number; a: number };

const HEX = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i;

/** `#RRGGBB` or `#RRGGBBAA` (the `#` optional) as channels 0–255 and alpha 0–1; null if malformed. */
export function parseHex(text: string): { r: number; g: number; b: number; a: number } | null {
  const m = HEX.exec(text.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
}

/** HSV for a hex code. Greys and black have no hue of their own, so they keep `hue` (the picker's current one). */
export function toHsv(hex: string, hue = 0): Hsv | null {
  const c = parseHex(hex);
  if (!c) return null;
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = hue;
  if (d > 0) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max, a: c.a };
}

const byte = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0").toUpperCase();

/** The hex code the document stores: alpha is written only when the colour isn't fully opaque. */
export function hsvToHex({ h, s, v, a }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${byte(f(5))}${byte(f(3))}${byte(f(1))}${a < 1 ? byte(a) : ""}`;
}

/** CSS for a fill, matching how the canvas draws it (0° points up, 90° right). A pattern previews as its two colours. */
export function fillCss(fill: Fill): string {
  if (fill.type === "solid") return fill.color;
  // A photo has no single colour for CSS, so its preview is a neutral grey.
  if (fill.type === "image") return "#E5E5EA";
  if (fill.type === "pattern") {
    const s = Math.round(12 * fill.scale);
    const c = fill.color;
    const b = fill.background;
    switch (fill.pattern) {
      case "dots":
      case "polka":
        return `radial-gradient(${c} 22%, transparent 24%) 0 0 / ${s}px ${s}px, ${b}`;
      case "checks":
        return `repeating-conic-gradient(${c} 0 25%, ${b} 0 50%) 0 0 / ${s}px ${s}px`;
      case "grid":
      case "bricks":
      case "crosshatch":
        return `linear-gradient(${c} 1px, transparent 1px) 0 0 / ${s}px ${s}px, linear-gradient(90deg, ${c} 1px, ${b} 1px) 0 0 / ${s}px ${s}px`;
      case "diagonal":
        return `repeating-linear-gradient(-45deg, ${c} 0 2px, ${b} 2px ${s}px)`;
      default:
        return `repeating-linear-gradient(${fill.angle + 90}deg, ${c} 0 ${s / 2}px, ${b} ${s / 2}px ${s}px)`;
    }
  }
  const stops = fill.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(", ");
  if (fill.type === "radial") return `radial-gradient(circle, ${stops})`;
  if (fill.type === "conic") return `conic-gradient(from ${fill.angle}deg, ${stops})`;
  return `linear-gradient(${fill.angle}deg, ${stops})`;
}

type Linear = Extract<Fill, { type: "linear" }>;

/** Fill types the fill picker switches between (a photo is set with the Image choice). */
export type FillKind = "solid" | "linear" | "radial" | "conic" | "pattern";

/** The colour a fill keeps when it changes type: a solid's colour, a gradient's first stop, a pattern's ink, or white for a photo. */
function mainColor(fill: Fill): string {
  if (fill.type === "solid") return fill.color;
  if (fill.type === "pattern") return fill.color;
  if (fill.type === "image") return "#FFFFFF";
  return fill.stops[0]!.color;
}

/** Switches a fill's type, keeping its colours where it can. A photo becomes white (a photo is set with the Image choice). */
export function convertFill(fill: Fill, type: FillKind): Fill {
  if (fill.type === type) return fill;
  if (type === "solid") return { type: "solid", color: mainColor(fill) };
  const from = mainColor(fill);
  const to = from.slice(0, 7).toUpperCase() === "#FFFFFF" ? "#1D1D1F" : "#FFFFFF";
  if (type === "pattern") return { type: "pattern", pattern: "stripes", color: from, background: to, scale: 1, angle: 45 };
  const stops = fill.type === "linear" || fill.type === "radial" || fill.type === "conic" ? fill.stops : [{ offset: 0, color: from }, { offset: 1, color: to }];
  const angle = fill.type === "linear" || fill.type === "conic" ? fill.angle : type === "conic" ? 0 : 90;
  if (type === "radial") return { type: "radial", stops };
  if (type === "conic") return { type: "conic", angle, stops };
  return { type: "linear", angle, stops };
}

/** Stops in offset order, which is how both the canvas and CSS lay them out. */
export const sortStops = (stops: Linear["stops"]) => [...stops].sort((a, b) => a.offset - b.offset);

/** A new stop in the middle of the widest gap, in the colour on its left. */
export function addStop(stops: Linear["stops"]): Linear["stops"] {
  const sorted = sortStops(stops);
  let at = 0;
  for (let i = 1; i < sorted.length - 1; i++) if (sorted[i + 1]!.offset - sorted[i]!.offset > sorted[at + 1]!.offset - sorted[at]!.offset) at = i;
  const offset = Math.round(((sorted[at]!.offset + sorted[at + 1]!.offset) / 2) * 100) / 100;
  return sortStops([...sorted, { offset, color: sorted[at]!.color }]);
}

/** Curated multi-stop gradient presets (non-purple, editorial & monochrome calibrated). */
export const GRADIENT_PRESETS: readonly { name: string; stops: Linear["stops"] }[] = [
  { name: "Studio noir", stops: [{ offset: 0, color: "#1D1D1F" }, { offset: 1, color: "#6E6E73" }] },
  { name: "Ocean teal", stops: [{ offset: 0, color: "#0B4F6C" }, { offset: 0.55, color: "#12A594" }, { offset: 1, color: "#9CECFB" }] },
  { name: "Warm amber", stops: [{ offset: 0, color: "#D97706" }, { offset: 0.5, color: "#F59E0B" }, { offset: 1, color: "#FDE68A" }] },
  { name: "Sunset coral", stops: [{ offset: 0, color: "#C2410C" }, { offset: 0.5, color: "#F97316" }, { offset: 1, color: "#FED7AA" }] },
  { name: "Sage mint", stops: [{ offset: 0, color: "#065F46" }, { offset: 1, color: "#A7F3D0" }] },
  { name: "Cobalt steel", stops: [{ offset: 0, color: "#1E3A8A" }, { offset: 0.5, color: "#0071E3" }, { offset: 1, color: "#93C5FD" }] },
  { name: "Espresso cream", stops: [{ offset: 0, color: "#3E2723" }, { offset: 0.6, color: "#A1887F" }, { offset: 1, color: "#EFEBE9" }] },
  { name: "Paper silver", stops: [{ offset: 0, color: "#F5F5F7" }, { offset: 1, color: "#D1D1D6" }] },
];

/** Mirrors stop offsets around 0.5 so start and end colours trade places cleanly. */
export function reverseStops(stops: Linear["stops"]): Linear["stops"] {
  return sortStops(stops.map((s) => ({ offset: Math.round((1 - s.offset) * 100) / 100, color: s.color })));
}
