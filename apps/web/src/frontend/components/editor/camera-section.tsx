"use client";

import { setCamera, type EditorCore, type EditorState } from "@vash/engine";
import { LIMITS, type CameraKind } from "@vash/schema";
import { NumberField, Row, Section, SelectField } from "./fields";

const KINDS: { value: CameraKind; label: string }[] = [
  { value: "zoom-in", label: "Zoom in" },
  { value: "zoom-out", label: "Zoom out" },
  { value: "pan-left", label: "Pan left" },
  { value: "pan-right", label: "Pan right" },
  { value: "pan-up", label: "Pan up" },
  { value: "pan-down", label: "Pan down" },
];

/** A slow camera move across the photo or clip in the selected frame, over the whole scene. */
export function CameraSection({ state, core }: { state: EditorState; core: EditorCore }) {
  const { doc, selection } = state;
  if (!doc.video || selection.length !== 1) return null;
  const id = selection[0]!;
  const node = doc.nodes[id];
  if (node?.type !== "frame") return null;
  if (!node.content) {
    return (
      <Section title="Camera">
        <p className="text-[12px] text-muted">Add a photo or video clip to this frame to add a camera move.</p>
      </Section>
    );
  }

  const camera = doc.video.layers[id]?.camera ?? null;
  const set = (kind: CameraKind | "none", amount = camera?.amount ?? 0.15) => {
    const cmd = setCamera(core.doc, id, kind === "none" ? null : { kind, amount });
    if (cmd) core.dispatch(cmd);
  };

  return (
    <Section title="Camera">
      <Row label="Move">
        <div className="w-[132px]">
          <SelectField name="Camera move" value={camera?.kind ?? "none"} onChange={(v) => set(v as CameraKind | "none")}>
            <option value="none">None</option>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      {camera && (
        <Row label="Strength">
          <div className="w-[132px]">
            <NumberField
              label=""
              suffix="%"
              name="Camera move strength in percent"
              value={camera.amount * 100}
              min={LIMITS.cameraAmountMin * 100}
              max={LIMITS.cameraAmountMax * 100}
              step={5}
              onCommit={(p) => set(camera.kind, p / 100)}
            />
          </div>
        </Row>
      )}
      <p className="text-[12px] text-muted">The picture moves inside its frame from the start of the scene to the end. The frame itself stays put.</p>
    </Section>
  );
}
