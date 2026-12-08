/**
 * Refraction: the button bends what's behind it, through the same bevel the shader lights. A displacement
 * map, built from the bevel's slope, feeds an SVG filter that the button uses as its `backdrop-filter`.
 * Flat in the middle (the page shows through as it is) and pulling from further in toward the edge, where
 * the glass curves away; red, green and blue bend by slightly different amounts, so the edge splits colour
 * the way thick glass does. Only Chromium applies an SVG filter to the backdrop, so elsewhere the glass is
 * clear and lit but doesn't bend.
 */

const SVG = "http://www.w3.org/2000/svg";

/** How far the edge reaches for what it shows, in CSS pixels at the steepest point. */
export function refractionStrength(height: number): number {
  return Math.min(Math.max(height * 0.42, 12), 26);
}

function box(x: number, y: number, hx: number, hy: number, r: number): number {
  const dx = Math.abs(x) - hx + r;
  const dy = Math.abs(y) - hy + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

/**
 * RGBA pixels, one per CSS pixel: red is the sideways pull and green the vertical, 128 meaning none.
 * At the edge they point inward, so the bevel shows the page from nearer the middle, squeezed.
 */
export function displacementMap(width: number, height: number, radius: number): Uint8ClampedArray<ArrayBuffer> {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const hx = w / 2;
  const hy = h / 2;
  const r = Math.min(radius, hx, hy);
  const bw = Math.max(r * 0.9, 4);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i + 0.5 - hx;
      const y = j + 0.5 - hy;
      const d = box(x, y, hx, hy, r);
      const t = Math.min(Math.max(-d / bw, 0), 1);
      // The bevel's slope, as in the shader: height 1 - (1 - t)^3, steepest at the edge.
      const slope = (1 - t) * (1 - t);
      const gx = box(x + 0.5, y, hx, hy, r) - box(x - 0.5, y, hx, hy, r);
      const gy = box(x, y + 0.5, hx, hy, r) - box(x, y - 0.5, hx, hy, r);
      const len = Math.hypot(gx, gy) || 1;
      const o = (j * w + i) * 4;
      out[o] = Math.round(128 - (gx / len) * slope * 127);
      out[o + 1] = Math.round(128 - (gy / len) * slope * 127);
      out[o + 2] = 128;
      out[o + 3] = 255;
    }
  }
  return out;
}

const maps = new Map<string, string>();

/** The map as a PNG data URL, cached per size. */
function mapUrl(width: number, height: number, radius: number): string | null {
  const key = `${Math.round(width)}x${Math.round(height)}r${radius}`;
  const hit = maps.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(new ImageData(displacementMap(width, height, radius), canvas.width, canvas.height), 0, 0);
  const url = canvas.toDataURL("image/png");
  maps.set(key, url);
  return url;
}

/** Chromium is the only engine that runs an SVG filter on the backdrop; elsewhere it's ignored or blank. */
export function refractionSupported(): boolean {
  return typeof navigator !== "undefined" && "userAgentData" in navigator && typeof CSS !== "undefined" && CSS.supports("backdrop-filter", "url(#a)");
}

let defs: SVGDefsElement | null = null;
let count = 0;

function ensureDefs(): SVGDefsElement {
  if (defs?.isConnected) return defs;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.style.pointerEvents = "none";
  defs = document.createElementNS(SVG, "defs");
  svg.append(defs);
  document.body.append(svg);
  return defs;
}

function el(name: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** One channel of the backdrop, pulled through the map by `scale`. */
function channel(scale: number, keep: 0 | 1 | 2, result: string): SVGElement[] {
  const rows = [0, 1, 2].map((c) => (c === keep ? [0, 0, 0, 0, 0].map((_, i) => (i === c ? 1 : 0)) : [0, 0, 0, 0, 0]));
  const values = [...rows.flat(), 0, 0, 0, 1, 0].join(" ");
  return [
    el("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale, xChannelSelector: "R", yChannelSelector: "G", result: `${result}d` }),
    el("feColorMatrix", { in: `${result}d`, type: "matrix", values, result }),
  ];
}

/** A button's refraction: `apply` (re)builds it for a size, `remove` takes it away. */
export function createRefraction(host: HTMLElement) {
  const id = `vash-glass-${++count}`;
  let filter: SVGElement | null = null;

  return {
    apply(width: number, height: number, radius: number) {
      if (width < 1 || height < 1) return;
      const url = mapUrl(width, height, radius);
      if (!url) return;
      filter?.remove();
      const s = refractionStrength(height);
      filter = el("filter", {
        id,
        x: 0,
        y: 0,
        width,
        height,
        filterUnits: "userSpaceOnUse",
        "color-interpolation-filters": "sRGB",
      });
      filter.append(
        el("feImage", { href: url, x: 0, y: 0, width, height, preserveAspectRatio: "none", result: "map" }),
        ...channel(s, 0, "r"),
        ...channel(s * 0.92, 1, "g"),
        ...channel(s * 0.84, 2, "b"),
        el("feComposite", { in: "r", in2: "g", operator: "arithmetic", k2: 1, k3: 1, result: "rg" }),
        el("feComposite", { in: "rg", in2: "b", operator: "arithmetic", k2: 1, k3: 1, result: "rgb" }),
        el("feColorMatrix", { in: "rgb", type: "saturate", values: 1.25 }),
      );
      ensureDefs().append(filter);
      host.style.backdropFilter = `url(#${id})`;
    },
    remove() {
      filter?.remove();
      filter = null;
      host.style.backdropFilter = "";
    },
  };
}
