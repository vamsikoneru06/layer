import type { Color, Doc, ShapeNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";

/**
 * ISO/IEC 15417 Code 128B module widths (each entry has 6 alternating bar/space widths, total 11 modules).
 * Indices 0..95 cover ASCII 32..127; 104 = Start B; 106 = Stop (13 modules: 7 alternating widths).
 */
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

export const BARCODE_MAX_CHARS = 48;

/** Encodes ASCII printable text into a Code 128B unit-box SVG path (`0..1` coordinates). */
export function barcodePath(text: string): string {
  const clean = text.slice(0, BARCODE_MAX_CHARS).replace(/[^\x20-\x7e]/g, " ");
  if (!clean) return "";
  const codes = [104]; // Start B
  let checksum = 104;
  for (let i = 0; i < clean.length; i++) {
    const val = clean.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  const runs: Array<{ x: number; w: number }> = [];
  let cursor = 0;
  for (const c of codes) {
    const pat = CODE128_PATTERNS[c] ?? CODE128_PATTERNS[0]!;
    for (let i = 0; i < pat.length; i++) {
      const w = Number(pat[i]!);
      if (i % 2 === 0) runs.push({ x: cursor, w });
      cursor += w;
    }
  }
  const f = (n: number) => Math.round(n * 10000) / 10000;
  return runs.map((r) => `M${f(r.x / cursor)} 0h${f(r.w / cursor)}v1h-${f(r.w / cursor)}Z`).join("");
}

export function createBarcode(doc: Doc, text: string, color: Color = "#1D1D1F", id = newNodeId()): ShapeNode {
  const { width: W, height: H } = doc.artboard;
  const w = Math.round(Math.min(W * 0.55, Math.max(220, text.length * 14)));
  const h = Math.round(Math.min(H * 0.2, 110));
  return {
    id,
    type: "shape",
    name: `Barcode: ${text.slice(0, 24)}`,
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: barcodePath(text) },
    fill: { type: "solid", color },
    stroke: null,
  };
}

export function insertBarcode(core: EditorCore, text: string, color: Color = "#1D1D1F"): boolean {
  const d = barcodePath(text);
  if (!d) return false;
  return addOnTop(core, createBarcode(core.doc, text, color));
}
