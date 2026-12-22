import { LIMITS } from "@vash/schema";

const cleanCell = (s: string, max: number) =>
  Array.from(s, (ch) => {
    const code = ch.charCodeAt(0);
    return code < 0x20 || code === 0x7f ? " " : ch;
  })
    .join("")
    .trim()
    .slice(0, max);

/** RFC 4180-compatible CSV/TSV parser supporting quoted commas, newlines, and escaped double quotes. */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const text = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === "," || ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Converts CSV rows (`label,value`) into chart series entries, skipping header rows when column 2 is non-numeric. */
export function csvToChartData(input: string): Array<{ label: string; value: number }> {
  const rows = parseCsv(input);
  const out: Array<{ label: string; value: number }> = [];
  rows.forEach((r, idx) => {
    const rawNum = (r[1] ?? r[0] ?? "0").replace(/[$,%\s]/g, "");
    const num = Number(rawNum);
    if (idx === 0 && !Number.isFinite(num)) return;
    if (!Number.isFinite(num)) return;
    const label = cleanCell(r[0] ?? `Item ${out.length + 1}`, LIMITS.chartLabelChars) || `Item ${out.length + 1}`;
    const clamped = Math.max(-LIMITS.chartValueMax, Math.min(LIMITS.chartValueMax, num));
    out.push({ label, value: clamped });
  });
  return out.slice(0, LIMITS.chartValues);
}

/** Converts CSV text into normalised rectangular table rows obeying schema limits. */
export function csvToTableRows(input: string): string[][] {
  const rows = parseCsv(input).slice(0, LIMITS.tableRowsMax);
  if (rows.length === 0) return [];
  const cols = Math.max(1, Math.min(LIMITS.tableColsMax, ...rows.map((r) => r.length)));
  return rows.map((r) => Array.from({ length: cols }, (_, c) => cleanCell(r[c] ?? "", LIMITS.tableCellChars)));
}
