"use client";

import { FONT_FAMILIES, LIMITS, type TableNode } from "@vash/schema";
import { csvToTableRows, exportTableMarkdown, parseMarkdownTable, planTableOperation, runPlan, type EditorCore } from "@vash/engine";
import { AlignCenter, AlignLeft, AlignRight, ArrowDownUp, Check, Plus, Repeat, Sigma, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { ColorField, NumberField, Row, Section, Segmented, SelectField, Switch } from "./fields";

type Update = (patch: Record<string, unknown>, final?: boolean) => void;

const INPUT =
  "h-7 w-full min-w-0 rounded-md bg-field px-2 text-[12px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text disabled:cursor-not-allowed disabled:opacity-45";

function CellInput({ value, name, disabled, onCommit }: { value: string; name: string; disabled: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      // eslint-disable-next-line no-control-regex
      const next = draft.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, LIMITS.tableCellChars);
      if (next !== value) onCommit(next);
    }
    setDraft(null);
  };
  return (
    <input
      type="text"
      aria-label={name}
      maxLength={LIMITS.tableCellChars}
      disabled={disabled}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={INPUT}
    />
  );
}

/** Editable table cells, row/column controls, header toggle and table styling. */
export function TableSection({ node, core, disabled, update }: { node: TableNode; core?: EditorCore; disabled: boolean; update: Update }) {
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const rowCount = node.rows.length;
  const colCount = node.rows[0]?.length ?? 1;

  const importCsv = () => {
    const md = csvText.includes("|") ? parseMarkdownTable(csvText) : null;
    const parsed = md ?? csvToTableRows(csvText);
    if (parsed.length === 0) return;
    update({ rows: parsed });
    setCsvOpen(false);
    setCsvText("");
  };

  const sortCol = (ascending: boolean) => {
    if (rowCount < (node.headerRow ? 3 : 2)) return;
    const head = node.headerRow ? [node.rows[0]!] : [];
    const body = (node.headerRow ? node.rows.slice(1) : [...node.rows]).map((r) => [...r]);
    body.sort((a, b) => {
      const va = (a[0] ?? "").trim(), vb = (b[0] ?? "").trim();
      const na = Number(va.replace(/[,%$₹]/g, "")), nb = Number(vb.replace(/[,%$₹]/g, ""));
      const cmp = va !== "" && vb !== "" && Number.isFinite(na) && Number.isFinite(nb)
        ? na - nb
        : va.localeCompare(vb, undefined, { numeric: true, sensitivity: "base" });
      return ascending ? cmp : -cmp;
    });
    update({ rows: [...head, ...body] });
  };

  const transpose = () => {
    if (rowCount > LIMITS.tableColsMax || colCount > LIMITS.tableRowsMax) return;
    const next = Array.from({ length: colCount }, (_, c) => Array.from({ length: rowCount }, (_, r) => node.rows[r]?.[c] ?? ""));
    update({ rows: next });
  };

  const setCell = (r: number, c: number, val: string) => {
    update({ rows: node.rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row)) });
  };
  const addRow = () => {
    if (rowCount >= LIMITS.tableRowsMax) return;
    const nextRow = Array.from({ length: colCount }, (_, c) => `Cell ${rowCount}.${c + 1}`);
    update({ rows: [...node.rows, nextRow] });
  };
  const removeRow = () => {
    if (rowCount <= 1) return;
    update({ rows: node.rows.slice(0, -1) });
  };
  const addCol = () => {
    if (colCount >= LIMITS.tableColsMax) return;
    update({ rows: node.rows.map((row, r) => [...row, r === 0 ? `Column ${colCount + 1}` : `Cell ${r}.${colCount + 1}`]) });
  };
  const removeCol = () => {
    if (colCount <= 1) return;
    update({ rows: node.rows.map((row) => row.slice(0, -1)) });
  };

  return (
    <Section title="Table">
      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" size="sm" disabled={disabled || rowCount >= LIMITS.tableRowsMax} onClick={addRow} icon={<Plus aria-hidden className="size-3" />}>
          Row
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || rowCount <= 1} onClick={removeRow} icon={<Trash2 aria-hidden className="size-3" />}>
          Row
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || colCount >= LIMITS.tableColsMax} onClick={addCol} icon={<Plus aria-hidden className="size-3" />}>
          Col
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || colCount <= 1} onClick={removeCol} icon={<Trash2 aria-hidden className="size-3" />}>
          Col
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={() => setCsvOpen((v) => !v)} icon={<Upload aria-hidden className="size-3" />}>
          CSV / MD
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || rowCount < 2} onClick={() => sortCol(true)} icon={<ArrowDownUp aria-hidden className="size-3" />} title="Sort rows A to Z by first column">
          Sort A-Z
        </Button>
        <Button variant="secondary" size="sm" disabled={disabled || colCount > LIMITS.tableRowsMax || rowCount > LIMITS.tableColsMax} onClick={transpose} icon={<Repeat aria-hidden className="size-3" />} title="Transpose rows and columns">
          Transpose
        </Button>
      </div>
      {csvOpen && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-bg2 p-2">
          <textarea
            rows={4}
            aria-label="Table CSV or Markdown data"
            placeholder={"Name,Role,Score\nAsha,Lead,98\nOr paste | Col | Col | Markdown"}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-md bg-field p-2 text-[12px] outline-none focus-visible:outline-2 focus-visible:outline-text"
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => setCsvOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={csvToTableRows(csvText).length === 0} onClick={importCsv}>
              Load table
            </Button>
          </div>
        </div>
      )}

      <div className="flex max-h-[220px] flex-col gap-1 overflow-auto rounded-lg bg-bg2 p-1.5">
        {node.rows.map((row, r) => (
          <div key={r} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${colCount}, minmax(56px, 1fr))` }}>
            {row.map((cell, c) => (
              <CellInput key={`${r}-${c}`} value={cell} name={`Row ${r + 1} column ${c + 1}`} disabled={disabled} onCommit={(v) => setCell(r, c, v)} />
            ))}
          </div>
        ))}
      </div>

      <Row label="Header row">
        <Switch label="Header row" checked={node.headerRow} disabled={disabled} onChange={(headerRow) => update({ headerRow })} />
      </Row>
      <Segmented
        name="Cell alignment"
        value={node.align}
        disabled={disabled}
        options={[
          { value: "left", label: "Left", icon: <AlignLeft aria-hidden /> },
          { value: "center", label: "Centre", icon: <AlignCenter aria-hidden /> },
          { value: "right", label: "Right", icon: <AlignRight aria-hidden /> },
        ]}
        onChange={(align) => update({ align })}
      />
      <SelectField name="Table font" searchable value={node.font.family} disabled={disabled} onChange={(family) => update({ font: { ...node.font, family } })}>
        {FONT_FAMILIES.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Aa" name="Table font size" value={node.fontSize} min={8} max={200} disabled={disabled} onCommit={(fontSize) => update({ fontSize })} />
        <NumberField label="Line" name="Border width" value={node.borderWidth} min={0} max={20} digits={1} disabled={disabled} onCommit={(borderWidth) => update({ borderWidth })} />
      </div>
      {node.headerRow && (
        <>
          <Row label="Header fill">
            <ColorField name="Header fill" value={node.headerFill} disabled={disabled} onChange={(headerFill, final) => update({ headerFill }, final)} />
          </Row>
          <Row label="Header text">
            <ColorField name="Header text" value={node.headerTextColor} disabled={disabled} onChange={(headerTextColor, final) => update({ headerTextColor }, final)} />
          </Row>
        </>
      )}
      <Row label="Cell fill">
        <ColorField name="Cell fill" value={node.cellFill} disabled={disabled} onChange={(cellFill, final) => update({ cellFill }, final)} />
      </Row>
      <Row label="Striped rows">
        <Switch label="Alternating row fill" checked={node.altRowFill !== null} disabled={disabled} onChange={(on) => update({ altRowFill: on ? "#F5F5F7" : null })} />
      </Row>
      {node.altRowFill !== null && (
        <Row label="Stripe colour">
          <ColorField name="Stripe colour" value={node.altRowFill} disabled={disabled} onChange={(altRowFill, final) => update({ altRowFill }, final)} />
        </Row>
      )}
      <Row label="Text colour">
        <ColorField name="Table text colour" value={node.textColor} disabled={disabled} onChange={(textColor, final) => update({ textColor }, final)} />
      </Row>
      <Row label="Border">
        <ColorField name="Table border colour" value={node.borderColor} disabled={disabled} onChange={(borderColor, final) => update({ borderColor }, final)} />
      </Row>
      <div className="flex flex-wrap gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || node.rows.length >= LIMITS.tableRowsMax}
          icon={<Sigma aria-hidden className="size-3.5" />}
          onClick={() => {
            const start = node.headerRow ? 1 : 0;
            const cols = node.rows[0]?.length ?? 0;
            if (cols === 0 || node.rows.length <= start) return;
            const row = Array.from({ length: cols }, (_, c) => {
              if (c === 0) return "Total";
              let sum = 0;
              let num = 0;
              for (let r = start; r < node.rows.length; r++) {
                const raw = (node.rows[r]?.[c] ?? "").replace(/[$,%\s]/g, "");
                const v = Number(raw);
                if (raw !== "" && Number.isFinite(v)) { sum += v; num++; }
              }
              return num > 0 ? String(Math.round(sum * 100) / 100) : "-";
            });
            update({ rows: [...node.rows, row] });
          }}
        >
          Sum row
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Check aria-hidden className="size-3.5" />}
          onClick={() => {
            const md = exportTableMarkdown(node);
            void navigator.clipboard?.writeText(md).catch(() => {});
          }}
        >
          Copy Markdown
        </Button>
        {core && (
          <>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planTableOperation(core.doc, node.id, { kind: "zebra" }, core.mode))}>
              Zebra theme
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planTableOperation(core.doc, node.id, { kind: "sort", colIdx: 0 }, core.mode))}>
              Sort col 1
            </Button>
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planTableOperation(core.doc, node.id, { kind: "strip-empty" }, core.mode))}>
              Clean empty
            </Button>
          </>
        )}
      </div>
    </Section>
  );
}
