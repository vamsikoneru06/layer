import { LIMITS, type Color, type ShapeNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import { outlineRings, ringsToPath } from "./boolean";
import { flattenPath } from "./outline";

export interface ParsedSvgShape {
  d: string;
  width: number;
  height: number;
}

const TOKEN = /([MLHVCSQTAZmlhvcsqtaz])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

/** Normalizes any SVG path `d` string OR `<svg>...<path d="..."/>...</svg>` snippet into unit-box SVG `d` (`0..1`). */
export function parseSvgSnippet(raw: string): ParsedSvgShape | null {
  const input = raw.trim();
  if (!input) return null;

  let pathStrings: string[] = [];
  if (input.includes("<")) {
    for (const m of input.matchAll(/\bd\s*=\s*["']([^"']+)["']/gi)) {
      if (m[1]) pathStrings.push(m[1]);
    }
    for (const m of input.matchAll(/<rect\b[^>]*>/gi)) {
      const tag = m[0];
      const numAttr = (k: string, def = 0) => {
        const res = new RegExp(`\\b${k}\\s*=\\s*["']([+-]?[\\d.]+)["']`, "i").exec(tag);
        return res ? Number(res[1]) : def;
      };
      const x = numAttr("x"), y = numAttr("y"), w = numAttr("width"), h = numAttr("height");
      if (w > 0 && h > 0) pathStrings.push(`M${x} ${y}H${x + w}V${y + h}H${x}Z`);
    }
    for (const m of input.matchAll(/<circle\b[^>]*>/gi)) {
      const tag = m[0];
      const numAttr = (k: string, def = 0) => {
        const res = new RegExp(`\\b${k}\\s*=\\s*["']([+-]?[\\d.]+)["']`, "i").exec(tag);
        return res ? Number(res[1]) : def;
      };
      const cx = numAttr("cx"), cy = numAttr("cy"), r = numAttr("r");
      if (r > 0) pathStrings.push(`M${cx} ${cy - r}A${r} ${r} 0 1 0 ${cx} ${cy + r}A${r} ${r} 0 1 0 ${cx} ${cy - r}Z`);
    }
    for (const m of input.matchAll(/<polygon\b[^>]*\bpoints\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
      const nums = m[1]!.trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      if (nums.length >= 6) {
        const pts: string[] = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push(`${i === 0 ? "M" : "L"}${nums[i]} ${nums[i + 1]}`);
        pathStrings.push(`${pts.join("")}Z`);
      }
    }
  } else {
    pathStrings = [input];
  }

  if (pathStrings.length === 0) return null;

  // Flatten every path into world polylines so relative commands, H/V/S/Q/A all normalize cleanly to unit box!
  const allRings: Array<Array<{ x: number; y: number }>> = [];
  for (const ps of pathStrings) {
    // Sanity check token structure before flattening
    const hasCmd = TOKEN.test(ps);
    TOKEN.lastIndex = 0;
    if (!hasCmd) continue;
    for (const r of flattenPath(ps, 2)) {
      if (r.length >= 2) allRings.push(r);
    }
  }
  if (allRings.length === 0) return null;
  const built = ringsToPath(allRings);
  if (!built || built.d.length > LIMITS.pathChars) return null;
  return { d: built.d, width: built.width, height: built.height };
}

/** Inserts parsed SVG path or `<svg>` snippet into the canvas scaled comfortably onto the artboard. */
export function insertSvgPath(core: EditorCore, raw: string, color: Color = "#1D1D1F"): boolean {
  const parsed = parseSvgSnippet(raw);
  if (!parsed) {
    core.setChrome({ notice: "Couldn't read a valid SVG path or `<svg>` snippet." });
    return false;
  }
  const { width: W, height: H } = core.doc.artboard;
  const maxDim = Math.min(W, H) * 0.45;
  const scale = maxDim / Math.max(1, parsed.width, parsed.height);
  const w = Math.max(16, Math.round(parsed.width * scale));
  const h = Math.max(16, Math.round(parsed.height * scale));
  const node: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: "Imported vector",
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: parsed.d },
    fill: { type: "solid", color },
    stroke: null,
  };
  return addOnTop(core, node);
}

/** Serializes any shape node's outline as standalone SVG `<svg>` markup ready for clipboard. */
export function shapeToSvgMarkup(node: ShapeNode): string {
  const w = Math.round(node.width);
  const h = Math.round(node.height);
  const f = (v: number) => String(Math.round(v * 1000) / 1000);
  if (node.geometry.kind === "path") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${node.geometry.d}" transform="scale(${w} ${h})" fill="${node.fill?.type === "solid" ? node.fill.color : "none"}"/></svg>`;
  }
  const rings = outlineRings(node.geometry, w, h).map((ring) => ring.map((p) => ({ x: p.x + w / 2, y: p.y + h / 2 })));
  const d = rings.map((r) => `M${r.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}Z`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${d}" fill="${node.fill?.type === "solid" ? node.fill.color : "none"}"/></svg>`;
}
