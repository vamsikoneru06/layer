"use client";

import {
  ANIMATION_PRESETS,
  LOOP_MOTION_PRESETS,
  MOTION_PATH_PRESETS,
  planBounceKeyframes,
  planKineticPreset,
  planPingPongKeyframes,
  planPresetMotionPath,
  planReverseKeyframes,
  planSnapDelaysToMarkers,
  planThinKeyframes,
  quantizeKeyframesToMs,
  runPlan,
  scaleLayerKeyframes,
  setAnimation,
  setKeyframes,
  setLayerTiming,
  setMotionPath,
  type EditorCore,
  type EditorState,
  type KineticPresetKind,
} from "@vash/engine";
import { KEYFRAME_EASES, LIMITS, type Keyframe, type KeyframeEase, type LayerAnimation, type LayerMotion, type LoopKind, type MotionKind, type MotionPath } from "@vash/schema";
import { Plus, X } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { NumberField, Row, Section, SelectField, Switch } from "./fields";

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
  const ease = current?.ease ?? "ease-out";
  // Both motions set to None and no loop means no animation at all.
  const update = (next: { in: LayerMotion; out: LayerMotion; loop?: LoopKind; ease?: KeyframeEase }) =>
    apply(next.in.kind === "none" && next.out.kind === "none" && !next.loop ? null : { in: next.in, out: next.out, ...(next.loop ? { loop: next.loop } : {}), ...(next.ease ? { ease: next.ease } : {}) });
  const settings = doc.video.layers[id];
  const sceneDurS = (doc.video.scenes[doc.video.current]?.durationMs ?? 3000) / 1000;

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
      <MotionRows label="In" delayLabel="Starts after" value={motionIn} kinds={kinds} onChange={(m) => update({ in: m, out: motionOut, loop, ease })} />
      <MotionRows label="Out" delayLabel="Ends before end" value={motionOut} kinds={kinds} onChange={(m) => update({ in: motionIn, out: m, loop, ease })} />
      <Row label="Easing">
        <div className="w-[132px]">
          <SelectField name="Animation easing" value={ease} onChange={(v) => update({ in: motionIn, out: motionOut, loop, ease: v as KeyframeEase })}>
            {KEYFRAME_EASES.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      <Row label="Loop">
        <div className="w-[132px]">
          <SelectField
            name="Loop motion"
            value={loop ?? "none"}
            onChange={(v) => update({ in: motionIn, out: motionOut, loop: v === "none" ? undefined : (v as LoopKind), ease })}
          >
            {LOOPS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </SelectField>
        </div>
      </Row>
      <div className="flex flex-col gap-1.5 border-t border-line pt-2">
        <span className="text-[12px] font-medium text-muted">Visible in scene</span>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="From"
            suffix="s"
            name="Layer show time in seconds"
            value={(settings?.startMs ?? 0) / 1000}
            min={0}
            max={sceneDurS}
            step={0.1}
            digits={1}
            onCommit={(s) => {
              const cmd = setLayerTiming(core.doc, id, Math.round(s * 1000), settings?.endMs ?? null);
              if (cmd) core.dispatch(cmd);
            }}
          />
          <NumberField
            label="To"
            suffix="s"
            name="Layer hide time in seconds"
            value={(settings?.endMs ?? doc.video.scenes[doc.video.current]?.durationMs ?? 3000) / 1000}
            min={0}
            max={sceneDurS}
            step={0.1}
            digits={1}
            onCommit={(s) => {
              const ms = Math.round(s * 1000);
              const cmd = setLayerTiming(core.doc, id, settings?.startMs ?? 0, ms >= Math.round(sceneDurS * 1000) ? null : ms);
              if (cmd) core.dispatch(cmd);
            }}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted">Motions play from the start of the scene and before its end. A loop repeats in between.</p>
        <button type="button" onClick={() => apply(null)} disabled={!current} className="flex-none text-[13px] text-muted underline disabled:opacity-40">
          Remove animation
        </button>
      </div>
      <KeyframesSubSection doc={doc} id={id} core={core} />
      <MotionPathSubSection doc={doc} id={id} core={core} />
    </Section>
  );
}

function KeyframesSubSection({ doc, id, core }: { doc: NonNullable<EditorState["doc"]>; id: string; core: EditorCore }) {
  const settings = doc.video?.layers[id];
  const keyframes = settings?.keyframes ?? [];
  const sceneMs = doc.video?.scenes[doc.video.current]?.durationMs ?? 3000;

  const save = (next: Keyframe[] | null) => {
    const cmd = setKeyframes(core.doc, id, next);
    if (cmd) core.dispatch(cmd);
  };

  const addKeyframe = () => {
    const nextTime =
      keyframes.length === 0
        ? 0
        : keyframes.length === 1
          ? Math.round(sceneMs)
          : Math.min(sceneMs, (keyframes[keyframes.length - 1]?.timeMs ?? 0) + 500);
    save([...keyframes, { timeMs: nextTime, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, ease: "ease-in-out" }]);
  };

  const patch = (i: number, p: Partial<Keyframe>) => save(keyframes.map((k, idx) => (idx === i ? { ...k, ...p } : k)));

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">Keyframes</span>
        <Button variant="secondary" size="sm" disabled={keyframes.length >= LIMITS.keyframesMax} onClick={addKeyframe} icon={<Plus aria-hidden className="size-3" />}>
          Add keyframe
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {LOOP_MOTION_PRESETS.map((lp) => (
          <button
            key={lp.id}
            type="button"
            onClick={() => save(lp.keyframes.filter((k) => k.timeMs <= sceneMs))}
            className="h-6 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
          >
            {lp.label}
          </button>
        ))}
        {keyframes.length >= 2 && (
          <>
            <button
              type="button"
              onClick={() => { const cmd = planReverseKeyframes(core.doc, id); if (cmd) core.dispatch(cmd); }}
              className="h-6 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
            >
              Reverse
            </button>
            <button
              type="button"
              onClick={() => { const cmd = scaleLayerKeyframes(core.doc, id, 0.75); if (cmd) core.dispatch(cmd); }}
              className="h-6 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
            >
              0.75×
            </button>
            <button
              type="button"
              onClick={() => { const cmd = quantizeKeyframesToMs(core.doc, id, 250); if (cmd) core.dispatch(cmd); }}
              className="h-6 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
            >
              Snap 250ms
            </button>
          </>
        )}
      </div>
      {keyframes.map((kf, i) => (
        <div key={i} className="flex flex-col gap-1.5 rounded-lg bg-bg2 p-2">
          <div className="flex items-center justify-between gap-1.5">
            <div className="w-[96px]">
              <NumberField label="t" suffix="s" name={`Keyframe ${i + 1} time`} value={kf.timeMs / 1000} min={0} max={sceneMs / 1000} step={0.1} digits={1} onCommit={(s) => patch(i, { timeMs: Math.round(s * 1000) })} />
            </div>
            <div className="min-w-0 flex-1">
              <SelectField name={`Keyframe ${i + 1} ease`} value={kf.ease ?? "ease-in-out"} onChange={(ease) => patch(i, { ease: ease as KeyframeEase })}>
                {KEYFRAME_EASES.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </SelectField>
            </div>
            <button type="button" aria-label={`Remove keyframe ${i + 1}`} onClick={() => save(keyframes.filter((_, idx) => idx !== i))} className="grid size-6 place-items-center rounded text-muted hover:bg-field hover:text-text">
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField label="dX" name={`Keyframe ${i + 1} X offset`} value={kf.dx ?? 0} min={-LIMITS.coordinate} max={LIMITS.coordinate} onCommit={(dx) => patch(i, { dx })} />
            <NumberField label="dY" name={`Keyframe ${i + 1} Y offset`} value={kf.dy ?? 0} min={-LIMITS.coordinate} max={LIMITS.coordinate} onCommit={(dy) => patch(i, { dy })} />
            <NumberField label="%" name={`Keyframe ${i + 1} scale`} value={(kf.scale ?? 1) * 100} min={10} max={400} onCommit={(s) => patch(i, { scale: s / 100 })} />
            <NumberField label="↻" suffix="°" name={`Keyframe ${i + 1} rotation`} value={kf.rotation ?? 0} min={-360} max={360} onCommit={(rotation) => patch(i, { rotation })} />
            <NumberField label="◐" suffix="%" name={`Keyframe ${i + 1} opacity`} value={(kf.opacity ?? 1) * 100} min={0} max={100} onCommit={(o) => patch(i, { opacity: o / 100 })} />
          </div>
        </div>
      ))}
    </div>
  );
}

function MotionPathSubSection({ doc, id, core }: { doc: NonNullable<EditorState["doc"]>; id: string; core: EditorCore }) {
  const mp = doc.video?.layers[id]?.motionPath ?? null;
  const sceneMs = doc.video?.scenes[doc.video.current]?.durationMs ?? 3000;

  const save = (next: MotionPath | null) => {
    const cmd = setMotionPath(core.doc, id, next);
    if (cmd) core.dispatch(cmd);
  };

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2.5">
      <span className="text-[12px] font-medium text-muted">Motion path</span>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" onClick={() => save(null)} className={`h-7 rounded-md px-2 text-[11px] font-medium ${!mp ? "bg-text text-bg" : "bg-field text-text hover:bg-line"}`}>
          None
        </button>
        {MOTION_PATH_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => save({ points: p.points, durationMs: Math.min(sceneMs, 2000), delayMs: 0, orient: mp?.orient ?? false, ease: mp?.ease ?? "ease-in-out" })}
            className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
          >
            {p.name}
          </button>
        ))}
      </div>
      {mp && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Len" suffix="s" name="Path duration" value={mp.durationMs / 1000} min={0.1} max={sceneMs / 1000} step={0.1} digits={1} onCommit={(s) => save({ ...mp, durationMs: Math.round(s * 1000) })} />
            <NumberField label="Wait" suffix="s" name="Path delay" value={mp.delayMs / 1000} min={0} max={sceneMs / 1000} step={0.1} digits={1} onCommit={(s) => save({ ...mp, delayMs: Math.round(s * 1000) })} />
          </div>
          <Row label="Ease">
            <div className="w-[132px]">
              <SelectField name="Motion path ease" value={mp.ease} onChange={(ease) => save({ ...mp, ease: ease as KeyframeEase })}>
                {KEYFRAME_EASES.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </SelectField>
            </div>
          </Row>
          <Row label="Orient to path">
            <Switch label="Orient along path" checked={mp.orient} onChange={(orient) => save({ ...mp, orient })} />
          </Row>
        </>
      )}
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
        <span className="text-[12px] font-medium text-muted">Choreography paths & bounce</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(["orbit", "figure8", "wave"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => runPlan(core, planPresetMotionPath(core.doc, [id], kind, 90, Math.min(sceneMs, 2400), core.mode))}
              className="h-7 rounded-md bg-field px-2 text-[11px] font-medium capitalize text-text hover:bg-line"
            >
              {kind}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => runPlan(core, planBounceKeyframes(core.doc, [id], 44, 900, core.mode))} className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line">
            4-pt bounce
          </button>
          <button type="button" onClick={() => runPlan(core, planPingPongKeyframes(core.doc, id, core.mode))} className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line">
            Ping-pong loop
          </button>
          <button type="button" onClick={() => runPlan(core, planThinKeyframes(core.doc, id, 150, core.mode))} className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line">
            Simplify keys
          </button>
          <button type="button" onClick={() => runPlan(core, planSnapDelaysToMarkers(core.doc, [id], core.mode))} className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line">
            Snap to beat
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
        <span className="text-[12px] font-medium text-muted">Kinetic presets</span>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "word-pop", label: "Word pop" },
              { id: "bounce-in", label: "Bounce drop" },
              { id: "wipe-reveal", label: "Wipe reveal" },
              { id: "typewriter-fast", label: "Typewriter" },
            ] as const satisfies readonly { id: KineticPresetKind; label: string }[]
          ).map((kp) => (
            <button
              key={kp.id}
              type="button"
              onClick={() => {
                const cmd = planKineticPreset(core.doc, id, kp.id);
                if (cmd) core.dispatch(cmd);
              }}
              className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line"
            >
              {kp.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
