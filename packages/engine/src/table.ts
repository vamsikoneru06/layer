import type { Doc, TableNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import { fontString, type Ctx, type RenderOptions } from "./render";

export function createTable(doc: Doc, options: { rows?: number; cols?: number; id?: string } = {}): TableNode {
  const rowCount = Math.max(1, Math.min(20, Math.round(options.rows ?? 4)));
  const colCount = Math.max(1, Math.min(12, Math.round(options.cols ?? 3)));
  const { width: W, height: H } = doc.artboard;
  const w = Math.round(Math.min(W * 0.72, Math.max(320, colCount * 150)));
  const h = Math.round(Math.min(H * 0.65, Math.max(160, rowCount * 54)));
  const rows: string[][] = Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: colCount }, (_, c) => (r === 0 ? `Column ${c + 1}` : `Cell ${r}.${c + 1}`)),
  );
  return {
    id: options.id ?? newNodeId(),
    type: "table",
    name: "Table",
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    rows,
    headerRow: true,
    headerFill: "#1D1D1F",
    headerTextColor: "#FFFFFF",
    cellFill: "#FFFFFF",
    altRowFill: "#F5F5F7",
    textColor: "#1D1D1F",
    borderColor: "#D1D1D6",
    borderWidth: 1,
    font: { family: "Inter", weight: 500, style: "normal" },
    fontSize: 18,
    align: "left",
  };
}

export const insertTable = (core: EditorCore, options?: { rows?: number; cols?: number }): boolean =>
  addOnTop(core, createTable(core.doc, options));

/** Draws an editable TableNode centred on (0, 0) in `n.width × n.height`. */
export function drawTable(ctx: Ctx, n: TableNode, o: RenderOptions): void {
  const rowCount = n.rows.length;
  const colCount = n.rows[0]?.length ?? 0;
  if (rowCount === 0 || colCount === 0) return;

  const left = -n.width / 2;
  const top = -n.height / 2;
  const colW = n.width / colCount;
  const rowH = n.height / rowCount;
  const pad = Math.min(colW * 0.14, Math.max(6, n.fontSize * 0.55));

  for (let r = 0; r < rowCount; r++) {
    const isHeader = n.headerRow && r === 0;
    const fill = isHeader ? n.headerFill : n.altRowFill && r % 2 === 1 ? n.altRowFill : n.cellFill;
    ctx.fillStyle = fill;
    ctx.fillRect(left, top + r * rowH, n.width, rowH);
  }

  if (n.borderWidth > 0) {
    ctx.strokeStyle = n.borderColor;
    ctx.lineWidth = n.borderWidth;
    ctx.beginPath();
    for (let r = 0; r <= rowCount; r++) {
      const y = top + r * rowH;
      ctx.moveTo(left, y);
      ctx.lineTo(left + n.width, y);
    }
    for (let c = 0; c <= colCount; c++) {
      const x = left + c * colW;
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + n.height);
    }
    ctx.stroke();
  }

  ctx.textBaseline = "middle";
  ctx.textAlign = n.align;
  for (let r = 0; r < rowCount; r++) {
    const isHeader = n.headerRow && r === 0;
    const font = isHeader ? { ...n.font, weight: Math.max(600, n.font.weight) } : n.font;
    const size = Math.min(n.fontSize, Math.max(8, rowH * 0.55));
    ctx.font = fontString({ font } as Parameters<typeof fontString>[0], size);
    ctx.fillStyle = isHeader ? n.headerTextColor : n.textColor;
    const cy = top + (r + 0.5) * rowH;

    for (let c = 0; c < colCount; c++) {
      const text = n.rows[r]?.[c] ?? "";
      if (!text) continue;
      const cellLeft = left + c * colW;
      const maxW = Math.max(4, colW - pad * 2);
      const tx = n.align === "center" ? cellLeft + colW / 2 : n.align === "right" ? cellLeft + colW - pad : cellLeft + pad;
      let shown = text;
      if (o.measure(shown, font, size) > maxW) {
        while (shown.length > 1 && o.measure(`${shown}…`, font, size) > maxW) shown = shown.slice(0, -1);
        shown = `${shown}…`;
      }
      ctx.fillText(shown, tx, cy);
    }
  }
}
