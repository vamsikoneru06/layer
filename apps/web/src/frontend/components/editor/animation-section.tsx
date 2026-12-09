"use client";

import { ANIMATION_PRESETS, setAnimation, type EditorCore, type EditorState } from "@vash/engine";
import { LIMITS, type LayerAnimation, type LayerMotion, type LoopKind, type MotionKind } from "@vash/schema";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { NumberField, Row, Section, SelectField } from "./fields";

const KINDS: MotionKind[] = ["none", "fade", "slide-up", "slide-down", "slide-left", "slide-right", "zoom-in", "zoom-out", "pop", "blur", "flip", "bounce", "wipe"];

const KIND_LABEL: Record<MotionKind, string> = {
  none: "None",
  fade: "Fade",
  "slide-up": "Slide up",
  "slide-down": "Slide down",
  "slide-left": "Slide left",
  "slide-right": "Slide right",
  "zoom-in": "Zoom in",
  "zoom-out": "Zoom out",
  pop: "Pop",
  typewriter: "Typewriter",
  blur: "Blur",
  flip: "Flip",
  bounce: "Bounce",
  wipe: "Wipe",
};

const LOOPS: { value: LoopKind | "none"; label: string }[] = [
  { value: "none", label: "None" },
  { value: "pulse", label: "Pulse" },
  { value: "float", label: "Float" },
  { value: "spin", label: "Spin" },
  { value: "wiggle", label: "Wiggle" },
  { value: "swing", label: "Swing" },
  { value: "heartbeat", label: "Heartbeat" },
];

const NO_MOTION: LayerMotion = { kind: "none", durationMs: 0, delayMs: 0 };
const DEFAULT_MS = 500;

function MotionRows({ label, delayLabel, value, kinds, onChange }: { label: string; delayLabel: string; value: LayerMotion; kinds: MotionKind[]; onChange: (m: LayerMotion) => void }) {
  return (
    <>
      <Row label={label}>
        <div className="w-[132px]">
          <SelectField
            name={`${label} motion`}
            value={value.kind}
            onChange={(kind) => onChange({ ...value, kind: kind as MotionKind, durationMs: value.durationMs || DEFAULT_MS })}
          >
            {kinds.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      {value.kind !== "none" && (
        <>
          <Row label={`${label} length`}>
            <div className="w-[132px]">
              <NumberField
                label=""
                suffix="s"
                name={`${label} motion length in seconds`}
                value={value.durationMs / 1000}
                min={0}
                max={LIMITS.motionMsMax / 1000}
                step={0.1}
                digits={1}
                onCommit={(s) => onChange({ ...value, durationMs: Math.round(s * 1000) })}
              />
            </div>
          </Row>
          <Row label={delayLabel}>
            <div className="w-[132px]">
              <NumberField
                label=""
                suffix="s"
                name={`${label} motion delay in seconds`}
                value={value.delayMs / 1000}
                min={0}
                max={LIMITS.sceneMsMax / 1000}
                step={0.1}
                digits={1}
                onCommit={(s) => onChange({ ...value, delayMs: Math.round(s * 1000) })}
              />
            </div>
          </Row>
        </>
      )}
    </>
  );
}

/** Entrance and exit motions of the one top-level layer that is selected. */
export function AnimationSection({ state, core }: { state: EditorState; core: EditorCore }) {
  const { doc, selection } = state;
  const id = selection[0];
  if (!doc.video || selection.length !== 1 || id === undefined || !doc.root.includes(id)) return null;

  const current = doc.video.layers[id]?.animation ?? null;
  // Typewriter only means something for text.
  const isText = doc.nodes[id]?.type === "text";
  const kinds: MotionKind[] = isText ? [...KINDS, "typewriter"] : KINDS;
  const presets = ANIMATION_PRESETS.filter((p) => isText || (p.animation.in.kind !== "typewriter" && p.animation.out.kind !== "typewriter"));
  const motionIn = current?.in ?? NO_MOTION;
  const motionOut = current?.out ?? NO_MOTION;

  const apply = (animation: LayerAnimation | null) => {
    const cmd = setAnimation(core.doc, id, animation);
    if (cmd) core.dispatch(cmd);
  };
  const loop = current?.loop;
  // Both motions set to None and no loop means no animation at all.
  const update = (next: { in: LayerMotion; out: LayerMotion; loop?: LoopKind }) =>
    apply(next.in.kind === "none" && next.out.kind === "none" && !next.loop ? null : next.loop ? next : { in: next.in, out: next.out });

  return (
    <Section title="Animation">
      <div className="grid grid-cols-2 gap-1.5">
        {presets.map((preset) => (
          <button key={preset.name} type="button" onClick={() => apply(preset.animation)} className="glass-btn glass-secondary h-9 rounded-xl text-[13px] font-medium">
            <GlassSurface variant="secondary" />
            <span className="glass-label">{preset.name}</span>
          </button>
        ))}
      </div>
      <MotionRows label="In" delayLabel="Starts after" value={motionIn} kinds={kinds} onChange={(m) => update({ in: m, out: motionOut, loop })} />
      <MotionRows label="Out" delayLabel="Ends before end" value={motionOut} kinds={kinds} onChange={(m) => update({ in: motionIn, out: m, loop })} />
      <Row label="Loop">
        <div className="w-[132px]">
          <SelectField
            name="Loop motion"
            value={loop ?? "none"}
            onChange={(v) => update({ in: motionIn, out: motionOut, loop: v === "none" ? undefined : (v as LoopKind) })}
          >
            {LOOPS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted">Motions play from the start of the scene and before its end. A loop repeats in between.</p>
        <button type="button" onClick={() => apply(null)} disabled={!current} className="flex-none text-[13px] text-muted underline disabled:opacity-40">
          Remove animation
        </button>
      </div>
    </Section>
  );
}
