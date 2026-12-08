"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { GRID_SIZE_MAX, GRID_SIZE_MIN, NUDGE_STEPS, setEditorPrefs, useEditorPrefs } from "@/lib/editor-prefs";
import { NumberField, Row, Segmented, Switch } from "./fields";

/** The editor preferences as controls. Changes are saved in this browser at once. */
export function EditorPrefsControls() {
  const prefs = useEditorPrefs();

  return (
    <div className="flex flex-col gap-4">
      <Row label="Snap to layers and edges">
        <Switch label="Snap to layers and edges" checked={prefs.snapping} onChange={(snapping) => setEditorPrefs({ snapping })} />
      </Row>
      <Row label="Arrow key step">
        <Segmented
          name="Arrow key step"
          value={String(prefs.nudgeStep)}
          options={NUDGE_STEPS.map((s) => ({ value: String(s), label: `${s} px` }))}
          onChange={(v) => setEditorPrefs({ nudgeStep: Number(v) })}
        />
      </Row>
      <p className="-mt-2 text-[12px] text-muted">Hold Shift to move ten times that far.</p>
      <Row label="Show grid">
        <Switch label="Show grid" checked={prefs.showGrid} onChange={(showGrid) => setEditorPrefs({ showGrid })} />
      </Row>
      <Row label="Grid size">
        <div className="w-[120px]">
          <NumberField
            label="G"
            name="Grid size"
            value={prefs.gridSize}
            min={GRID_SIZE_MIN}
            max={GRID_SIZE_MAX}
            suffix="px"
            disabled={!prefs.showGrid}
            onCommit={(gridSize) => setEditorPrefs({ gridSize })}
          />
        </div>
      </Row>
      <Row label="Safe area guide">
        <Switch label="Safe area guide" checked={prefs.showSafeArea} onChange={(showSafeArea) => setEditorPrefs({ showSafeArea })} />
      </Row>
      <p className="-mt-2 text-[12px] text-muted">A line 5% in from each edge, for video and social crops.</p>
    </div>
  );
}

export function PreferencesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Editor preferences">
      <EditorPrefsControls />
      <p className="text-[12px] text-muted">These are saved in this browser only. They are not kept on your account.</p>
      <div className="flex justify-end">
        <Button onClick={onClose}>Done</Button>
      </div>
    </Dialog>
  );
}
