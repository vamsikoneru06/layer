"use client";

import { LIMITS, type Doc, type LayoutGrid } from "@vash/schema";
import { ColorField, NumberField, Row, Section, Slider, Switch } from "./fields";

const DEFAULT_GRID: LayoutGrid = {
  columns: 12,
  gutter: 20,
  margin: 40,
  rows: 0,
  rowGutter: 20,
  color: "#FF3EA5",
  opacity: 0.12,
  visible: true,
};

/** Column and row layout grid settings stored on the artboard. */
export function LayoutGridSection({
  doc,
  disabled,
  change,
}: {
  doc: Doc;
  disabled: boolean;
  change: (patch: { layoutGrid: LayoutGrid | null }, final?: boolean) => void;
}) {
  const grid = doc.artboard.layoutGrid ?? null;
  const current = grid ?? DEFAULT_GRID;
  const set = (patch: Partial<LayoutGrid>, final = true) => change({ layoutGrid: { ...current, ...patch } }, final);

  return (
    <Section title="Layout grid">
      <Row label="Show columns">
        <Switch
          label="Show layout grid"
          checked={Boolean(grid?.visible)}
          disabled={disabled}
          onChange={(visible) => change({ layoutGrid: grid ? { ...grid, visible } : { ...DEFAULT_GRID, visible } })}
        />
      </Row>
      {grid && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Cols" name="Grid columns" value={current.columns} min={1} max={LIMITS.layoutGridMax} disabled={disabled} onCommit={(v) => set({ columns: Math.round(v) })} />
            <NumberField label="Gap" name="Column gutter" value={current.gutter} min={0} max={500} suffix="px" disabled={disabled} onCommit={(gutter) => set({ gutter })} />
            <NumberField label="Margin" name="Grid margin" value={current.margin} min={0} max={1000} suffix="px" disabled={disabled} onCommit={(margin) => set({ margin })} />
            <NumberField label="Rows" name="Grid rows" value={current.rows ?? 0} min={0} max={LIMITS.layoutGridMax} disabled={disabled} onCommit={(v) => set({ rows: Math.round(v) })} />
          </div>
          {(current.rows ?? 0) > 0 && (
            <Row label="Row gap">
              <div className="w-[110px]">
                <NumberField label="Gap" name="Row gutter" value={current.rowGutter ?? 20} min={0} max={500} suffix="px" disabled={disabled} onCommit={(rowGutter) => set({ rowGutter })} />
              </div>
            </Row>
          )}
          <Row label="Colour">
            <ColorField name="Grid colour" value={current.color ?? "#FF3EA5"} disabled={disabled} onChange={(color, final) => set({ color }, final)} />
          </Row>
          <Slider
            label="Opacity"
            value={Math.round((current.opacity ?? 0.12) * 100)}
            min={2}
            max={50}
            readout={(v) => `${v}%`}
            disabled={disabled}
            onChange={(v, final) => set({ opacity: v / 100 }, final)}
          />
        </>
      )}
    </Section>
  );
}
