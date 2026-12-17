import type { Doc, Fill, Node, Shadow } from "@vash/schema";
import { isNeutral } from "./filters";
import { fromTransform } from "./math";
import { arrowSvg, pathEndpoints, strokeDashArray } from "./path-endpoints";
import { layoutText, type Measure } from "./text";

/** A layer drawn as a picture, for what SVG can't express exactly. `pad` is the room round the layer's box. */
export interface Raster {
  href: string;
  pad: number;
}

export interface SvgOptions {
  measure: Measure;
  /** An embeddable address (a data URL) for a photo or sticker, or null when it isn't available. */
  href: (assetId: string) => string | null;
  /** The layer as a picture, or null when it can't be drawn (then it is left out). */
  raster: (nodeId: string) => Raster | null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => String(Math.round(v * 1000) / 1000);

/** Whether a layer needs to be a picture in SVG: charts, tables, curved text, photos with filters or brush strokes, die-cuts, 3D extrude and angle gradients. */
export function needsRaster(node: Node): boolean {
  if (node.type === "chart" || node.type === "table" || node.type === "sticker") return true;
  if (node.type === "text") return Boolean(node.curve) || Boolean(node.extrude?.depth) || node.fill?.type === "conic";
  if (node.type === "frame") return !isNeutral(node.filters) || Boolean(node.erase?.length) || Boolean(node.retouch?.length) || Boolean(node.dieCut?.width);
  if (node.type === "shape") return node.fill?.type === "conic" || Boolean(node.texture) || Boolean(node.extrude?.depth);
  return false;
}

/** The design as an SVG document, the size of its artboard. Only the scene being edited, for a video. */
export function buildSvg(doc: Doc, o: SvgOptions): string {
  const defs: string[] = [];
  let next = 0;
  const uid = (p: string) => `${p}${++next}`;
  const { width: W, height: H } = doc.artboard;

  const paint = (fill: Fill, w: number, h: number): string => {
    switch (fill.type) {
      case "solid":
        return fill.color;
      case "image":
        return "#FFFFFF";
      case "linear": {
        const a = ((fill.angle - 90) * Math.PI) / 180;
        const dx = (Math.cos(a) * w) / 2;
        const dy = (Math.sin(a) * h) / 2;
        const id = uid("g");
        defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(-dx)}" y1="${n(-dy)}" x2="${n(dx)}" y2="${n(dy)}">${stops(fill.stops)}</linearGradient>`);
        return `url(#${id})`;
      }
      case "radial": {
        const id = uid("g");
        defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${n(Math.hypot(w, h) / 2)}">${stops(fill.stops)}</radialGradient>`);
        return `url(#${id})`;
      }
      case "conic":
        // SVG has no angle gradient; layers that use one are drawn as pictures, and the background takes its first colour.
        return fill.stops[0]!.color;
      case "pattern": {
        const id = uid("p");
        const s = 24 * fill.scale;
        defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${n(s)}" height="${n(s)}" patternTransform="rotate(${n(fill.angle)})">${patternTile(fill, s)}</pattern>`);
        return `url(#${id})`;
      }
    }
  };

  const effects = (node: Node): string => {
    const parts: string[] = [];
    const drop = (sh: Shadow) => `<feDropShadow dx="${n(sh.offsetX)}" dy="${n(sh.offsetY)}" stdDeviation="${n(sh.blur / 2)}" flood-color="${sh.color}"/>`;
    if (node.glow && node.glow.blur > 0) parts.push(drop({ color: node.glow.color, blur: node.glow.blur, offsetX: 0, offsetY: 0 }));
    if (node.shadow) parts.push(drop(node.shadow));
    if (parts.length === 0) return "";
    const id = uid("f");
    defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%">${parts.join("")}</filter>`);
    return ` filter="url(#${id})"`;
  };

  const outline = (shape: { kind: string; cornerRadius?: number; corners?: readonly [number, number, number, number]; sides?: number; d?: string }, w: number, h: number, attrs: string): string => {
    switch (shape.kind) {
      case "rect": {
        if (shape.corners) {
          const [tl, tr, br, bl] = shape.corners.map((v) => Math.min(v, w / 2, h / 2)) as [number, number, number, number];
          const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
          const d = `M${n(x0 + tl)} ${n(y0)}H${n(x1 - tr)}A${n(tr)} ${n(tr)} 0 0 1 ${n(x1)} ${n(y0 + tr)}V${n(y1 - br)}A${n(br)} ${n(br)} 0 0 1 ${n(x1 - br)} ${n(y1)}H${n(x0 + bl)}A${n(bl)} ${n(bl)} 0 0 1 ${n(x0)} ${n(y1 - bl)}V${n(y0 + tl)}A${n(tl)} ${n(tl)} 0 0 1 ${n(x0 + tl)} ${n(y0)}Z`;
          return `<path d="${d}"${attrs}/>`;
        }
        return `<rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(shape.cornerRadius ?? 0, w / 2, h / 2))}"${attrs}/>`;
      }
      case "ellipse":
        return `<ellipse cx="0" cy="0" rx="${n(w / 2)}" ry="${n(h / 2)}"${attrs}/>`;
      case "polygon": {
        const pts = Array.from({ length: shape.sides ?? 3 }, (_, i) => {
          const t = -Math.PI / 2 + (i * 2 * Math.PI) / (shape.sides ?? 3);
          return `${n((w / 2) * Math.cos(t))},${n((h / 2) * Math.sin(t))}`;
        });
        return `<polygon points="${pts.join(" ")}"${attrs}/>`;
      }
      default:
        // Path data is in a unit box; the stroke keeps its own width however the box is stretched.
        return `<path d="${esc(shape.d ?? "")}" transform="translate(${n(-w / 2)} ${n(-h / 2)}) scale(${n(w)} ${n(h)})" vector-effect="non-scaling-stroke"${attrs}/>`;
    }
  };

  const body = (node: Node): string => {
    const w = node.width;
    const h = node.height;
    if (needsRaster(node)) {
      const r = o.raster(node.id);
      return r ? `<image href="${esc(r.href)}" x="${n(-w / 2 - r.pad)}" y="${n(-h / 2 - r.pad)}" width="${n(w + r.pad * 2)}" height="${n(h + r.pad * 2)}" preserveAspectRatio="none"/>` : "";
    }
    switch (node.type) {
      case "shape": {
        const fill = node.fill ? ` fill="${paint(node.fill, w, h)}"` : ` fill="none"`;
        const st = node.stroke && node.stroke.width > 0 ? node.stroke : null;
        const dashArr = st ? strokeDashArray(st.dash, st.width) : [];
        const dash = dashArr.length > 0 ? ` stroke-dasharray="${dashArr.map(n).join(" ")}"${st?.dashOffset ? ` stroke-dashoffset="${n(st.dashOffset)}"` : ""}${st?.dash === "dotted" ? ' stroke-linecap="round"' : ""}` : "";
        const cap = st?.cap === "round" ? ` stroke-linecap="round"` : "";
        const join = st?.join && st.join !== "miter" ? ` stroke-linejoin="${st.join}"` : st?.cap === "round" ? ` stroke-linejoin="round"` : "";
        const stroke = st ? ` stroke="${st.color}" stroke-width="${n(st.width)}"${dash}${cap}${join}` : "";
        let markers = "";
        if (st && node.geometry.kind === "path" && ((st.startArrow && st.startArrow !== "none") || (st.endArrow && st.endArrow !== "none"))) {
          const eps = pathEndpoints(node.geometry.d, w, h);
          if (eps) {
            if (st.startArrow && st.startArrow !== "none") markers += arrowSvg(st.startArrow, eps.start, st.width, st.color);
            if (st.endArrow && st.endArrow !== "none") markers += arrowSvg(st.endArrow, eps.end, st.width, st.color);
          }
        }
        return outline(node.geometry, w, h, fill + stroke) + markers;
      }
      case "frame": {
        if (!node.content && !node.border?.width) return "";
        let photo = "";
        if (node.content) {
          const asset = doc.assets[node.content.assetId];
          const href = o.href(node.content.assetId);
          if (href && asset && "width" in asset) {
            const clip = uid("c");
            defs.push(`<clipPath id="${clip}">${outline(node.shape, w, h, "")}</clipPath>`);
            const scale = Math.max(w / asset.width, h / asset.height) * node.content.scale;
            const dw = asset.width * scale;
            const dh = asset.height * scale;
            photo = `<g clip-path="url(#${clip})"><image href="${esc(href)}" x="${n(node.content.offsetX - dw / 2)}" y="${n(node.content.offsetY - dh / 2)}" width="${n(dw)}" height="${n(dh)}" preserveAspectRatio="none"/></g>`;
          }
        }
        const border = node.border && node.border.width > 0 ? outline(node.shape, w, h, ` fill="none" stroke="${node.border.color}" stroke-width="${n(node.border.width)}" stroke-linejoin="round"`) : "";
        return `${photo}${border}`;
      }
      case "text": {
        const layout = layoutText(node, o.measure);
        const size = layout.size;
        const left = -w / 2;
        const top = -h / 2;
        const fill = node.fill ? paint(node.fill, w, h) : node.color;
        const highlight = node.highlight
          ? layout.lines
              .filter((l) => l.text !== "")
              .map((l) => {
                const pad = node.highlight!.padding ?? 0.15 * size;
                const rad = node.highlight!.radius ?? 0.2 * size;
                const lw = l.width + l.wordSpacing * (l.text.split(" ").length - 1);
                return `<rect x="${n(left + l.x - pad)}" y="${n(top + l.y + layout.lineHeight / 2 - size / 2 - pad)}" width="${n(lw + 2 * pad)}" height="${n(size + 2 * pad)}" rx="${n(rad)}" fill="${node.highlight!.color}"/>`;
              })
              .join("")
          : "";
        const decoration =
          node.decoration && node.decoration !== "none"
            ? layout.lines
                .filter((l) => l.text.trim() !== "")
                .map((l) => {
                  const dy = node.decoration === "underline" ? size * 0.44 : 0;
                  const lw = l.width + l.wordSpacing * (l.text.split(" ").length - 1);
                  const y = top + l.y + layout.lineHeight / 2 + dy;
                  return `<line x1="${n(left + l.x)}" y1="${n(y)}" x2="${n(left + l.x + lw)}" y2="${n(y)}" stroke="${fill}" stroke-width="${n(Math.max(1, size * 0.075))}"/>`;
                })
                .join("")
            : "";
        const outlineAttrs = node.outline && node.outline.width > 0 ? ` stroke="${node.outline.color}" stroke-width="${n(node.outline.width * 2)}" stroke-linejoin="round" paint-order="stroke"` : "";
        const font = ` font-family="${esc(node.font.family)}, system-ui, sans-serif" font-size="${n(size)}" font-weight="${node.font.weight}" font-style="${node.font.style}"${node.smallCaps ? ' font-variant="small-caps"' : ""}`;
        const spans = layout.lines
          .map((l) => {
            const y = n(top + l.y + layout.lineHeight / 2);
            const marker = l.marker ? `<tspan x="${n(left)}" y="${y}">${esc(l.marker)}</tspan>` : "";
            const ws = l.wordSpacing ? ` word-spacing="${n(l.wordSpacing)}"` : "";
            return `${marker}<tspan x="${n(left + l.x)}" y="${y}"${ws}>${esc(l.text)}</tspan>`;
          })
          .join("");
        const ls = node.letterSpacing ? ` letter-spacing="${n(node.letterSpacing)}"` : "";
        return `${highlight}<text${font} fill="${fill}" dominant-baseline="central" xml:space="preserve"${ls}${outlineAttrs}>${spans}</text>${decoration}`;
      }
      default:
        return "";
    }
  };

  const layer = (id: string): string => {
    const node = doc.nodes[id];
    if (!node || !node.visible) return "";
    const t = node.transform;
    const blend = node.blend && node.blend !== "normal" ? ` style="mix-blend-mode:${node.blend}"` : "";
    const opacity = node.opacity < 1 ? ` opacity="${n(node.opacity)}"` : "";
    const hasSkew = (t.skewX ?? 0) !== 0 || (t.skewY ?? 0) !== 0;
    const transform = hasSkew
      ? ` transform="matrix(${fromTransform(t).map(n).join(" ")})"`
      : ` transform="translate(${n(t.x)} ${n(t.y)})${t.rotation ? ` rotate(${n(t.rotation)})` : ""}${t.scaleX !== 1 || t.scaleY !== 1 ? ` scale(${n(t.scaleX)} ${n(t.scaleY)})` : ""}"`;
    let inner: string;
    if (node.type === "group") {
      if (node.mask && node.children.length > 1) {
        const id = uid("m");
        defs.push(`<mask id="${id}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">${layer(node.children[0]!)}</mask>`);
        inner = `<g mask="url(#${id})">${node.children.slice(1).map(layer).join("")}</g>`;
      } else {
        inner = node.children.map(layer).join("");
      }
    } else {
      inner = body(node);
    }
    return `<g${transform}${opacity}${blend}${effects(node)}>${inner}</g>`;
  };

  const bg = doc.artboard.background;
  const background =
    bg.type === "image"
      ? (() => {
          const href = o.href(bg.assetId);
          const asset = doc.assets[bg.assetId];
          if (!href || !asset || !("width" in asset)) return `<rect width="${W}" height="${H}" fill="#FFFFFF"/>`;
          const s = Math.max(W / asset.width, H / asset.height);
          return `<image href="${esc(href)}" x="${n((W - asset.width * s) / 2)}" y="${n((H - asset.height * s) / 2)}" width="${n(asset.width * s)}" height="${n(asset.height * s)}" preserveAspectRatio="none"/>`;
        })()
      : `<g transform="translate(${n(W / 2)} ${n(H / 2)})"><rect x="${n(-W / 2)}" y="${n(-H / 2)}" width="${W}" height="${H}" fill="${paint(bg, W, H)}"/></g>`;
  const layers = doc.root.map(layer).join("");
  const clip = `<clipPath id="artboard"><rect width="${W}" height="${H}"/></clipPath>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${clip}${defs.join("")}</defs><g clip-path="url(#artboard)">${background}${layers}</g></svg>`;
}

function stops(list: ReadonlyArray<{ offset: number; color: string }>): string {
  return list.map((s) => `<stop offset="${n(s.offset)}" stop-color="${s.color}"/>`).join("");
}

function patternTile(fill: Extract<Fill, { type: "pattern" }>, s: number): string {
  const bg = `<rect width="${n(s)}" height="${n(s)}" fill="${fill.background}"/>`;
  const c = fill.color;
  switch (fill.pattern) {
    case "stripes":
      return `${bg}<rect width="${n(s / 2)}" height="${n(s)}" fill="${c}"/>`;
    case "dots":
      return `${bg}<circle cx="${n(s / 2)}" cy="${n(s / 2)}" r="${n(s * 0.22)}" fill="${c}"/>`;
    case "checks":
      return `${bg}<rect width="${n(s / 2)}" height="${n(s / 2)}" fill="${c}"/><rect x="${n(s / 2)}" y="${n(s / 2)}" width="${n(s / 2)}" height="${n(s / 2)}" fill="${c}"/>`;
    case "grid":
      return `${bg}<rect width="${n(s)}" height="${n(s * 0.08)}" fill="${c}"/><rect width="${n(s * 0.08)}" height="${n(s)}" fill="${c}"/>`;
    case "waves": {
      const pts = Array.from({ length: 33 }, (_, i) => `${n((i / 32) * s)},${n(s / 2 + Math.sin((i / 32) * Math.PI * 2) * s * 0.2)}`);
      return `${bg}<polyline points="${pts.join(" ")}" fill="none" stroke="${c}" stroke-width="${n(s * 0.12)}"/>`;
    }
    case "chevron":
      return `${bg}<polyline points="0,${n(s * 0.72)} ${n(s / 2)},${n(s * 0.28)} ${n(s)},${n(s * 0.72)}" fill="none" stroke="${c}" stroke-width="${n(s * 0.12)}"/>`;
    case "crosshatch":
      return `${bg}<path d="M0 0L${n(s)} ${n(s)}M${n(s)} 0L0 ${n(s)}" stroke="${c}" stroke-width="${n(Math.max(1, s * 0.08))}"/>`;
    case "polka":
      return `${bg}<circle cx="${n(s * 0.25)}" cy="${n(s * 0.25)}" r="${n(s * 0.14)}" fill="${c}"/><circle cx="${n(s * 0.75)}" cy="${n(s * 0.75)}" r="${n(s * 0.14)}" fill="${c}"/>`;
    case "bricks":
      return `${bg}<path d="M0 ${n(s / 2)}H${n(s)}M0 ${n(s)}H${n(s)}M${n(s / 2)} 0V${n(s / 2)}M${n(s)} ${n(s / 2)}V${n(s)}" stroke="${c}" stroke-width="${n(Math.max(1, s * 0.08))}"/>`;
    case "diagonal":
      return `${bg}<line x1="${n(-s * 0.2)}" y1="${n(s * 1.2)}" x2="${n(s * 1.2)}" y2="${n(-s * 0.2)}" stroke="${c}" stroke-width="${n(Math.max(1, s * 0.18))}"/>`;
  }
}

