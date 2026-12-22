import { LIMITS, type Doc, type NodeId, type TableNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

export type StructuredTableKind = "invoice" | "schedule" | "pricing" | "leaderboard";

const TABLE_PRESETS: Record<StructuredTableKind, { name: string; rows: string[][]; headerFill: string; align: "left" | "center" | "right" }> = {
  invoice: {
    name: "Invoice items",
    rows: [
      ["Item", "Qty", "Rate", "Total"],
      ["Brand identity design", "1", "850", "850"],
      ["Web layout system", "2", "450", "900"],
      ["Social asset pack", "1", "320", "320"],
      ["Subtotal", "", "", "2070"],
    ],
    headerFill: "#1D1D1F",
    align: "left",
  },
  schedule: {
    name: "Event schedule",
    rows: [
      ["Time", "Session", "Room"],
      ["09:30", "Opening keynote", "Main Hall"],
      ["11:00", "Design systems workshop", "Studio B"],
      ["14:00", "Live critique", "Gallery"],
    ],
    headerFill: "#0071E3",
    align: "left",
  },
  pricing: {
    name: "Pricing comparison",
    rows: [
      ["Feature", "Starter", "Pro"],
      ["Projects", "3", "Unlimited"],
      ["SVG & ZIP export", "Yes", "Yes"],
      ["Team seats", "1", "5"],
    ],
    headerFill: "#12A594",
    align: "center",
  },
  leaderboard: {
    name: "Leaderboard",
    rows: [
      ["Rank", "Team", "Score"],
      ["1", "North Studio", "98"],
      ["2", "Canvas Labs", "91"],
      ["3", "Grid Craft", "86"],
    ],
    headerFill: "#344054",
    align: "left",
  },
};

/** Inserts a ready-made editable structured Table layer (`invoice`, `schedule`, `pricing`, or `leaderboard`). */
export function insertStructuredTable(core: EditorCore, kind: StructuredTableKind): boolean {
  const preset = TABLE_PRESETS[kind];
  const { width: W, height: H } = core.doc.artboard;
  const node: TableNode = {
    id: newNodeId(),
    type: "table",
    name: preset.name,
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.min(680, Math.round(W * 0.76)),
    height: Math.min(420, preset.rows.length * 56),
    opacity: 1,
    visible: true,
    lock: "free",
    rows: preset.rows.map((r) => [...r]),
    headerRow: true,
    headerFill: preset.headerFill,
    headerTextColor: "#FFFFFF",
    cellFill: "#FFFFFF",
    altRowFill: "#F5F5F7",
    textColor: "#1D1D1F",
    borderColor: "#E5E5EA",
    borderWidth: 1,
    font: { family: "Inter", weight: 500, style: "normal" },
    fontSize: 16,
    align: preset.align,
  };
  return addOnTop(core, node);
}

/** Sorts a table's body rows by `colIndex` (numerically when both cells are numbers, otherwise A-Z/Z-A). */
export function planSortTableRows(doc: Doc, id: NodeId, colIndex: number, ascending: boolean, mode: EditMode): Plan {
  const node = doc.nodes[id];
  if (node?.type !== "table") return refuse("Select a table first.");
  if (node.rows.length < (node.headerRow ? 3 : 2)) return refuse("Need at least two body rows to sort.");
  const cols = node.rows[0]?.length ?? 0;
  if (colIndex < 0 || colIndex >= cols) return refuse("Column index out of range.");

  const head = node.headerRow ? [node.rows[0]!] : [];
  const body = (node.headerRow ? node.rows.slice(1) : [...node.rows]).map((r) => [...r]);
  body.sort((a, b) => {
    const va = (a[colIndex] ?? "").trim();
    const vb = (b[colIndex] ?? "").trim();
    const na = Number(va.replace(/[,%$₹]/g, ""));
    const nb = Number(vb.replace(/[,%$₹]/g, ""));
    const cmp = va !== "" && vb !== "" && Number.isFinite(na) && Number.isFinite(nb)
      ? na - nb
      : va.localeCompare(vb, undefined, { numeric: true, sensitivity: "base" });
    return ascending ? cmp : -cmp;
  });
  return checked(
    doc,
    { type: "update", id, patch: { rows: [...head, ...body] } },
    mode,
    [id],
    `Sorted column ${colIndex + 1} (${ascending ? "A-Z" : "Z-A"}).`,
  );
}

/** Transposes a table's rows and columns while clamping safely within schema limits. */
export function planTransposeTable(doc: Doc, id: NodeId, mode: EditMode): Plan {
  const node = doc.nodes[id];
  if (node?.type !== "table") return refuse("Select a table first.");
  const rCount = node.rows.length;
  const cCount = node.rows[0]?.length ?? 0;
  if (rCount < 1 || cCount < 1) return refuse("Table is empty.");
  if (cCount > LIMITS.tableRowsMax || rCount > LIMITS.tableColsMax) {
    return refuse(`Transposed table exceeds table size limits (${LIMITS.tableRowsMax}×${LIMITS.tableColsMax}).`);
  }
  const rows: string[][] = [];
  for (let c = 0; c < cCount; c++) {
    const row: string[] = [];
    for (let r = 0; r < rCount; r++) row.push(node.rows[r]?.[c] ?? "");
    rows.push(row);
  }
  return checked(doc, { type: "update", id, patch: { rows } }, mode, [id], "Transposed table rows and columns.");
}

/** Parses pipe-delimited Markdown table text (`| A | B |\n|---|---|\n| 1 | 2 |`) into uniform cells. */
export function parseMarkdownTable(markdown: string): string[][] | null {
  const lines = markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes("|"));
  if (lines.length < 2) return null;
  const splitRow = (line: string) =>
    line
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim().slice(0, LIMITS.tableCellChars));
  const parsed = lines.filter((l) => !/^\|?[\s:-]+(\|[\s:-]+)*\|?$/.test(l)).map(splitRow);
  if (parsed.length === 0) return null;
  const cols = Math.min(LIMITS.tableColsMax, Math.max(1, ...parsed.map((r) => r.length)));
  return parsed.slice(0, LIMITS.tableRowsMax).map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ""));
}

/** Replaces a selected table's data with parsed Markdown table rows (or inserts a new table). */
export function planImportMarkdownTable(doc: Doc, id: NodeId | null, markdown: string, mode: EditMode): Plan {
  const rows = parseMarkdownTable(markdown);
  if (!rows) return refuse("Paste a Markdown table with `| Col | Col |` rows.");
  const target = id ? doc.nodes[id] : undefined;
  if (target?.type === "table") {
    return checked(doc, { type: "update", id: target.id, patch: { rows } }, mode, [target.id], `Imported ${rows.length} rows.`);
  }
  const { width: W, height: H } = doc.artboard;
  const node: TableNode = {
    id: newNodeId(),
    type: "table",
    name: "Markdown table",
    transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.min(680, Math.round(W * 0.72)),
    height: Math.min(440, rows.length * 52),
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
    borderColor: "#E5E5EA",
    borderWidth: 1,
    font: { family: "Inter", weight: 500, style: "normal" },
    fontSize: 16,
    align: "left",
  };
  return checked(doc, { type: "insert", nodes: [node], parent: null, index: doc.root.length }, mode, [node.id], "Inserted Markdown table.");
}
