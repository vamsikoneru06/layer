"use client";

import { CHART_KINDS, LIMITS, type ChartKind, type ChartNode, type NodeId } from "@vash/schema";
import { CHART_PALETTES, csvToChartData, exportChartAsCsv, planNormalizeChartPercent, planReleaseMask, runPlan, type EditorCore } from "@vash/engine";
import { Plus, Upload, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { ColorField, NumberField, Row, Section, SelectField, Switch } from "./fields";

type Update = (patch: Record<string, unknown>, final?: boolean) => void;

const KIND_NAMES: Record<ChartKind, string> = { bar: "Bars", line: "Line", pie: "Pie", donut: "Donut" };

const INPUT = "h-8 w-full min-w-0 rounded-lg bg-field px-2.5 text-[13px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-text disabled:cursor-not-allowed disabled:opacity-45";

/** A row label typed in place, saved when the field loses focus or Enter is pressed. */
function LabelInput({ value, name, disabled, onCommit }: { value: string; name: string; disabled: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      // eslint-disable-next-line no-control-regex
      const next = draft.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, LIMITS.chartLabelChars);
      if (next !== value) onCommit(next);
    }
    setDraft(null);
  };
  return (
    <input
      type="text"
      aria-label={name}
      maxLength={LIMITS.chartLabelChars}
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

/** A chart's type, its rows of labels and values, its colours and what it shows. Every row is edited in place. */
export function ChartSection({ node, core, disabled, update }: { node: ChartNode; core?: EditorCore; disabled: boolean; update: Update }) {
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const pie = node.chart === "pie" || node.chart === "donut";
  const setRow = (i: number, patch: Partial<ChartNode["data"][number]>) => update({ data: node.data.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const importCsv = () => {
    const parsed = csvToChartData(csvText);
    if (parsed.length === 0) return;
    update({ data: pie ? parsed.map((d) => ({ ...d, value: Math.max(0, d.value) })) : parsed });
    setCsvOpen(false);
    setCsvText("");
  };
  return (
    <Section title="Chart">
      <Row label="Type">
        <div className="w-[140px]">
          <SelectField
            name="Chart type"
            value={node.chart}
            disabled={disabled}
            onChange={(chart) => update({ chart, ...(chart === "pie" || chart === "donut" ? { data: node.data.map((d) => ({ ...d, value: Math.max(0, d.value) })) } : {}) })}
          >
            {CHART_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_NAMES[k]}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      <ol className="flex flex-col gap-1.5" aria-label="Chart data">
        {node.data.map((d, i) => (
          <li key={i} className="grid grid-cols-[1fr_84px_24px] items-center gap-1.5">
            <LabelInput value={d.label} name={`Row ${i + 1} label`} disabled={disabled} onCommit={(label) => setRow(i, { label })} />
            <NumberField
              label="#"
              name={`Row ${i + 1} value`}
              value={d.value}
              min={pie ? 0 : -LIMITS.chartValueMax}
              max={LIMITS.chartValueMax}
              digits={2}
              disabled={disabled}
              onCommit={(value) => setRow(i, { value })}
            />
            <button
              type="button"
              aria-label={`Remove row ${i + 1}`}
              disabled={disabled || node.data.length <= 1}
              onClick={() => update({ data: node.data.filter((_, j) => j !== i) })}
              className="grid size-6 place-items-center rounded-md text-muted transition hover:bg-field hover:text-text active:scale-90 disabled:opacity-30"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>
      {node.data.length < LIMITS.chartValues && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => update({ data: [...node.data, { label: `Item ${node.data.length + 1}`, value: node.data[node.data.length - 1]?.value ?? 1 }] })}
            className="flex items-center gap-1 self-start text-[13px] font-medium hover:underline disabled:opacity-45"
          >
            <Plus aria-hidden className="size-3.5" />
            Add row
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setCsvOpen((v) => !v)}
            className="flex items-center gap-1 text-[12px] text-muted hover:text-text disabled:opacity-45"
          >
            <Upload aria-hidden className="size-3" />
            Import CSV
          </button>
        </div>
      )}
      {csvOpen && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-bg2 p-2">
          <textarea
            rows={4}
            aria-label="Chart CSV data"
            placeholder={"Label,Value\nJan,42\nFeb,68"}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-md bg-field p-2 text-[12px] outline-none focus-visible:outline-2 focus-visible:outline-text"
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => setCsvOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" disabled={csvToChartData(csvText).length === 0} onClick={importCsv}>
              Load data
            </Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || node.data.length < 2}
          onClick={() => update({ data: [...node.data].sort((a, b) => a.value - b.value) })}
        >
          Sort asc
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || node.data.length < 2}
          onClick={() => update({ data: [...node.data].sort((a, b) => b.value - a.value) })}
        >
          Sort desc
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled || node.data.reduce((s, d) => s + Math.max(0, d.value), 0) <= 0}
          onClick={() => {
            const sum = node.data.reduce((s, d) => s + Math.max(0, d.value), 0);
            if (sum > 0) update({ data: node.data.map((d) => ({ ...d, value: Math.round((Math.max(0, d.value) / sum) * 1000) / 10 })) });
          }}
        >
          Normalize %
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {CHART_PALETTES.map((pal) => (
          <button
            key={pal.id}
            type="button"
            disabled={disabled}
            onClick={() => update({ colors: [...pal.colors] })}
            className="flex h-7 items-center gap-1.5 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-45"
          >
            <span className="flex -space-x-1">
              {pal.colors.slice(0, 3).map((hex) => (
                <span key={hex} className="size-2.5 rounded-full border border-bg" style={{ backgroundColor: hex }} />
              ))}
            </span>
            <span className="truncate">{pal.label}</span>
          </button>
        ))}
      </div>
      <p className="text-[13px] text-muted">Colours</p>
      <ol className="flex flex-col gap-1.5" aria-label="Chart colours">
        {node.colors.map((c, i) => (
          <li key={i} className="grid grid-cols-[1fr_24px] items-center gap-1.5">
            <ColorField name={`Chart colour ${i + 1}`} value={c} disabled={disabled} onChange={(color, final) => update({ colors: node.colors.map((x, j) => (j === i ? color : x)) }, final)} />
            <button
              type="button"
              aria-label={`Remove chart colour ${i + 1}`}
              disabled={disabled || node.colors.length <= 1}
              onClick={() => update({ colors: node.colors.filter((_, j) => j !== i) })}
              className="grid size-6 place-items-center rounded-md text-muted transition hover:bg-field hover:text-text active:scale-90 disabled:opacity-30"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>
      {node.colors.length < LIMITS.chartColors && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => update({ colors: [...node.colors, node.colors[node.colors.length - 1] ?? "#1D1D1F"] })}
          className="flex items-center gap-1 self-start text-[13px] font-medium hover:underline disabled:opacity-45"
        >
          <Plus aria-hidden className="size-3.5" />
          Add colour
        </button>
      )}
      <Row label="Text colour">
        <div className="w-[140px]">
          <ColorField name="Chart text colour" value={node.textColor} disabled={disabled} onChange={(textColor, final) => update({ textColor }, final)} />
        </div>
      </Row>
      <Row label="Show labels">
        <Switch label="Show labels" checked={node.labels} disabled={disabled} onChange={(labels) => update({ labels })} />
      </Row>
      <Row label="Show values">
        <Switch label="Show values" checked={node.values} disabled={disabled} onChange={(values) => update({ values })} />
      </Row>
      <div className="flex flex-wrap gap-1.5 pt-1">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => {
            if (core) {
              runPlan(core, planNormalizeChartPercent(core.doc, node.id, core.mode));
            } else {
              const sum = node.data.reduce((s, d) => s + Math.max(0, d.value), 0);
              if (sum > 0) update({ data: node.data.map((d) => ({ ...d, value: Math.round((Math.max(0, d.value) / sum) * 1000) / 10 })) });
            }
          }}
        >
          Normalize %
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            const csv = core
              ? exportChartAsCsv(core.doc, node.id)
              : ["label,value", ...node.data.map((d) => `${JSON.stringify(d.label)},${d.value}`)].join("\n");
            if (csv) void navigator.clipboard?.writeText(csv).catch(() => {});
          }}
        >
          Copy CSV
        </Button>
      </div>
    </Section>
  );
}

/** A mask group: the bottom layer shapes what the others show. Release turns it back into a plain group. */
export function MaskSection({ core, id, disabled }: { core: EditorCore; id: NodeId; disabled: boolean }) {
  return (
    <Section title="Mask">
      <p className="text-[12px] text-muted">The bottom layer in this group is the mask. The layers above it show only inside it.</p>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => runPlan(core, planReleaseMask(core.doc, [id], core.mode))} className="self-start">
        Release mask
      </Button>
    </Section>
  );
}
