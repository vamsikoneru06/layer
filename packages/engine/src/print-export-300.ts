import type { Color, Doc, Node, NodeId, ShapeNode, TextNode } from "@vash/schema";
import { hexToRgb } from "./color-harmony";
import type { Command } from "./commands";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Computes physical print dimensions, resolution density, and readiness rating. */
export function computePrintDimensions(widthPx: number, heightPx: number, dpi = 300): {
  widthIn: number;
  heightIn: number;
  widthMm: number;
  heightMm: number;
  megapixels: number;
  qualityLabel: "Crisp Print (300+ DPI scale)" | "Draft Print" | "Screen Only";
} {
  const safeDpi = Math.max(72, Math.min(1200, dpi));
  const widthIn = r2(widthPx / safeDpi);
  const heightIn = r2(heightPx / safeDpi);
  const widthMm = Math.round(widthIn * 25.4 * 10) / 10;
  const heightMm = Math.round(heightIn * 25.4 * 10) / 10;
  const megapixels = r2((widthPx * heightPx) / 1_000_000);
  const qualityLabel = safeDpi >= 250 && Math.min(widthPx, heightPx) >= 600
    ? "Crisp Print (300+ DPI scale)"
    : safeDpi >= 150
      ? "Draft Print"
      : "Screen Only";
  return { widthIn, heightIn, widthMm, heightMm, megapixels, qualityLabel };
}

/** Estimates approximate CMYK Total Area Coverage (`0..400%`) from an sRGB hex color. */
export function estimateCmykTac(hex: Color): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const rn = rgb.r / 255;
  const gn = rgb.g / 255;
  const bn = rgb.b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.999) return 100;
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return Math.round((c + m + y + k) * 100);
}

/** Audits print bleed clearance and CMYK ink coverage across visible document fills. */
export function auditPrintBleedAndInk(doc: Doc, dpi = 300, bleedMm = 3): {
  bleedPx: number;
  maxInkTac: number;
  highInkCount: number;
  warnings: string[];
} {
  const bleedPx = Math.round((bleedMm / 25.4) * dpi);
  let maxInkTac = 0;
  let highInkCount = 0;
  const checkColor = (color: Color) => {
    const tac = estimateCmykTac(color);
    if (tac > maxInkTac) maxInkTac = tac;
    if (tac > 300) highInkCount++;
  };

  if (doc.artboard.background.type === "solid") checkColor(doc.artboard.background.color);
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n || !n.visible) continue;
    if (n.type === "shape" && n.fill?.type === "solid") checkColor(n.fill.color);
    if (n.type === "text") checkColor(n.color);
  }
  const warnings: string[] = [];
  if (highInkCount > 0) warnings.push(`${highInkCount} solid color(s) exceed 300% ink density.`);
  if (Math.min(doc.artboard.width, doc.artboard.height) < bleedPx * 4) warnings.push("Artboard too small for physical print bleed.");
  return { bleedPx, maxInkTac, highInkCount, warnings };
}

/** Builds a structured JSON developer handoff manifest for the current document. */
export function buildDevJsonManifest(doc: Doc): string {
  const fonts = new Set<string>();
  const colors = new Set<string>();
  const collectColor = (c?: Color | null) => {
    if (c && c.startsWith("#")) colors.add(c.toUpperCase());
  };

  if (doc.artboard.background.type === "solid") collectColor(doc.artboard.background.color);
  const layers = doc.root.map((id) => {
    const n = doc.nodes[id];
    if (!n) return null;
    if (n.type === "text") {
      fonts.add(n.font.family);
      collectColor(n.color);
    }
    if (n.type === "shape" && n.fill?.type === "solid") collectColor(n.fill.color);
    return {
      id: n.id,
      name: n.name,
      type: n.type,
      x: Math.round(n.transform.x),
      y: Math.round(n.transform.y),
      width: Math.round(n.width),
      height: Math.round(n.height),
      visible: n.visible,
    };
  }).filter(Boolean);

  return JSON.stringify(
    {
      title: doc.meta.title,
      artboard: { width: doc.artboard.width, height: doc.artboard.height },
      colors: [...colors],
      fonts: [...fonts],
      layers,
    },
    null,
    2,
  );
}

/** Builds a Tailwind v4 `@theme` CSS token block from colors & font families found in the document. */
export function buildTailwindTokensSnippet(doc: Doc): string {
  const colors: string[] = [];
  const fonts = new Set<string>();
  const addColor = (hex: Color) => {
    const up = hex.toUpperCase();
    if (!colors.includes(up)) colors.push(up);
  };
  if (doc.artboard.background.type === "solid") addColor(doc.artboard.background.color);
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "shape" && n.fill?.type === "solid") addColor(n.fill.color);
    if (n.type === "text") {
      addColor(n.color);
      fonts.add(n.font.family);
    }
  }
  const lines = ["@theme {"];
  colors.slice(0, 12).forEach((c, i) => lines.push(`  --color-brand-${i + 1}: ${c};`));
  [...fonts].slice(0, 4).forEach((f, i) => lines.push(`  --font-family-${i + 1}: "${f}", sans-serif;`));
  lines.push("}");
  return lines.join("\n");
}

/** Packages root shape path layers into a reusable `<svg>` `<symbol>` sprite sheet. */
export function buildSvgSpriteSheet(doc: Doc): string {
  const symbols: string[] = [];
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n || n.type !== "shape" || n.geometry.kind !== "path") continue;
    const slug = n.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || n.id;
    const fillAttr = n.fill?.type === "solid" ? n.fill.color : "none";
    symbols.push(`  <symbol id="icon-${slug}" viewBox="0 0 1 1"><path d="${n.geometry.d}" fill="${fillAttr}" /></symbol>`);
  }
  return [`<svg xmlns="http://www.w3.org/2000/svg" style="display:none">`, ...symbols, `</svg>`].join("\n");
}

/** Validates 12 digits and computes the 13th EAN-13 check digit. */
export function computeEan13CheckDigit(twelveDigits: string): string | null {
  const clean = twelveDigits.replace(/\D/g, "");
  if (clean.length !== 12) return null;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(clean[i]!) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${clean}${check}`;
}

/** Calculates print book spine thickness in millimeters from interior page count and paper stock. */
export function computeBookSpineMm(pages: number, gsm = 100, paperType: "uncoated" | "coated" = "uncoated"): number {
  const caliperFactor = paperType === "uncoated" ? 1.3 : 0.95;
  const sheets = Math.max(1, Math.ceil(pages / 2));
  const thickness = sheets * (gsm / 1000) * caliperFactor;
  return Math.round(thickness * 10) / 10;
}

/** Returns exact simplified integer aspect ratio string (e.g. `1920x1080` -> `16:9`). */
export function reduceAspectRatio(w: number, h: number): string {
  const iw = Math.max(1, Math.round(w));
  const ih = Math.max(1, Math.round(h));
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(iw, ih);
  return `${iw / d}:${ih / d}`;
}

/** Proportionally scales the artboard dimensions and every layer transform/geometry by `factor`. */
export function planFactorScaleDoc(doc: Doc, factor: number, mode: EditMode): Plan {
  if (!Number.isFinite(factor) || factor <= 0.1 || factor > 4) return refuse("Scale factor must be between 0.1x and 4x.");
  const nextW = Math.max(120, Math.min(4096, Math.round(doc.artboard.width * factor)));
  const nextH = Math.max(120, Math.min(4096, Math.round(doc.artboard.height * factor)));
  const cmds: Command[] = [{ type: "artboard", patch: { width: nextW, height: nextH } }];

  for (const node of Object.values(doc.nodes)) {
    const patch: Partial<Node> & Record<string, unknown> = {
      width: Math.max(4, Math.round(node.width * factor)),
      height: Math.max(4, Math.round(node.height * factor)),
      transform: {
        ...node.transform,
        x: r2(node.transform.x * factor),
        y: r2(node.transform.y * factor),
      },
    };
    if (node.type === "text") {
      patch.size = Math.max(8, Math.round((node as TextNode).size * factor));
    } else if (node.type === "shape") {
      const sh = node as ShapeNode;
      if (sh.geometry.kind === "rect") {
        patch.geometry = { kind: "rect", cornerRadius: Math.round(sh.geometry.cornerRadius * factor) };
      }
      if (sh.stroke) {
        patch.stroke = { ...sh.stroke, width: Math.max(0.5, r2(sh.stroke.width * factor)) };
      }
    }
    cmds.push({ type: "update", id: node.id, patch });
  }
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Scaled document by ${factor}x.`);
}

/** Deletes hidden root layers and empty unstyled text layers cleanly. */
export function planPruneEmptyAndHidden(doc: Doc, mode: EditMode): Plan {
  const toDelete: NodeId[] = [];
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n) continue;
    const emptyText = n.type === "text" && n.content.trim().length === 0;
    const invisible = !n.visible || n.opacity <= 0.01;
    if (emptyText || invisible) toDelete.push(id);
  }
  if (toDelete.length === 0) return refuse("No hidden or empty root layers found.");
  const cmds: Command[] = toDelete.map((id) => ({ type: "delete", id }));
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Removed ${toDelete.length} hidden/empty layers.`);
}

/** Computes a compact diff summary comparing two versions of a `Doc`. */
export function summarizeDocDiff(before: Doc, after: Doc): {
  added: number;
  removed: number;
  modified: number;
  artboardChanged: boolean;
} {
  const beforeIds = new Set(Object.keys(before.nodes));
  const afterIds = new Set(Object.keys(after.nodes));
  let added = 0;
  let removed = 0;
  let modified = 0;
  for (const id of afterIds) {
    if (!beforeIds.has(id)) added++;
    else if (JSON.stringify(before.nodes[id]) !== JSON.stringify(after.nodes[id])) modified++;
  }
  for (const id of beforeIds) {
    if (!afterIds.has(id)) removed++;
  }
  const artboardChanged = before.artboard.width !== after.artboard.width || before.artboard.height !== after.artboard.height;
  return { added, removed, modified, artboardChanged };
}
