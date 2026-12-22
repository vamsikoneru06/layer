"use client";

import { Button } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { GRID_SIZE_MAX, GRID_SIZE_MIN, NUDGE_STEPS, setEditorPrefs, useEditorPrefs } from "@/frontend/lib/editor-prefs";
import { NumberField, Row, Segmented } from "./fields";

/**
 * The editor preferences as controls. Changes are saved in this browser at once. Grid, safe area and
 * snapping are switched from the View menu, so they are not repeated here.
 */
export function EditorPrefsControls() {
  const prefs = useEditorPrefs();

  return (
    <div className="flex flex-col gap-4">
      <Row label="Arrow key step">
        <Segmented
          name="Arrow key step"
          value={String(prefs.nudgeStep)}
          options={NUDGE_STEPS.map((s) => ({ value: String(s), label: `${s} px` }))}
          onChange={(v) => setEditorPrefs({ nudgeStep: Number(v) })}
        />
      </Row>
      <p className="-mt-2 text-[12px] text-muted">Hold Shift to move ten times that far.</p>
      <Row label="Canvas grid spacing">
        <div className="w-28">
          <NumberField
            label="Step"
            name="Canvas grid spacing"
            value={prefs.gridSize}
            min={GRID_SIZE_MIN}
            max={GRID_SIZE_MAX}
            suffix="px"
            onCommit={(n) => setEditorPrefs({ gridSize: n })}
          />
        </div>
      </Row>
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
