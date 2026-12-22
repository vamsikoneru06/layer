"use client";

import {
  addKeyframe,
  ANIMATION_PRESETS,
  clearKeyframes,
  locate,
  LOOP_MOTION_PRESETS,
  MOTION_PATH_PRESETS,
  newNodeId,
  planBounceKeyframes,
  planKineticPreset,
  planPingPongKeyframes,
  planPresetMotionPath,
  planReverseKeyframes,
  planSnapDelaysToMarkers,
  planThinKeyframes,
  quantizeKeyframesToMs,
  removeKeyframe,
  runPlan,
  scaleLayerKeyframes,
  setAnimation,
  setKeyframes,
  setLayerTiming,
  setMotionPath,
  splitLayerAt,
  trimLayerAt,
  type EditorCore,
  type EditorState,
  type KineticPresetKind,
} from "@vash/engine";
import { LIMITS, type EasingKind, type LayerAnimation, type LayerKeyframe, type LayerMotion, type LoopKind, type MotionKind, type MotionPath, type Node } from "@vash/schema";
import { Plus, Scissors, Trash2 } from "lucide-react";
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

const EASINGS: { value: EasingKind; label: string }[] = [
  { value: "ease-out", label: "Ease out" },
  { value: "linear", label: "Linear" },
  { value: "ease-in", label: "Ease in" },
  { value: "ease-in-out", label: "Ease in and out" },
  { value: "spring", label: "Spring" },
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
          <Row label={`${label} easing`}>
            <div className="w-[132px]">
              <SelectField name={`${label} easing`} value={value.easing ?? "ease-out"} onChange={(e) => onChange({ ...value, easing: e as EasingKind })}>
                {EASINGS.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </SelectField>
            </div>
          </Row>
        </>
      )}
    </>
  );
}

/** Entrance, exit, timing and keyframes of the one top-level layer that is selected. */
export function AnimationSection({ state, core, getPlayheadMs, layoutLocked = false }: { state: EditorState; core: EditorCore; getPlayheadMs?: () => number; layoutLocked?: boolean }) {
  const { doc, selection } = state;
  const id = selection[0];
  if (!doc.video || selection.length !== 1 || id === undefined || !doc.root.includes(id)) return null;

  const scene = doc.video.scenes[doc.video.current]!;
  const sceneMs = scene.durationMs;
  const settings = doc.video.layers[id];
  const current = settings?.animation ?? null;
  const timing = settings?.timing ?? null;
  const keyframes = settings?.keyframes ?? [];
  const node = doc.nodes[id]!;
  // Typewriter only means something for text.
  const isText = node.type === "text";
  const kinds: MotionKind[] = isText ? [...KINDS, "typewriter"] : KINDS;
  const presets = ANIMATION_PRESETS.filter((p) => isText || (p.animation.in.kind !== "typewriter" && p.animation.out.kind !== "typewriter"));
  const motionIn = current?.in ?? NO_MOTION;
  const motionOut = current?.out ?? NO_MOTION;

  const localPlayheadMs = () => {
    if (!getPlayheadMs || !core.doc.video) return 0;
    const loc = locate(core.doc.video, getPlayheadMs());
    return loc.index === core.doc.video.current ? Math.round(loc.local) : 0;
  };

  const apply = (animation: LayerAnimation | null) => {
    const cmd = setAnimation(core.doc, id, animation);
    if (cmd) core.dispatch(cmd);
  };
  const loop = current?.loop;
  // Both motions set to None and no loop means no animation at all.
  const update = (next: { in: LayerMotion; out: LayerMotion; loop?: LoopKind }) =>
    apply(next.in.kind === "none" && next.out.kind === "none" && !next.loop ? null : { in: next.in, out: next.out, ...(next.loop ? { loop: next.loop } : {}) });

  const startMs = timing?.startMs ?? 0;
  const endMs = timing?.endMs ?? sceneMs;

  return (
    <>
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
          <p className="text-[12px] text-muted">Motions play across the layer&apos;s active window. A loop repeats in between.</p>
          <button type="button" onClick={() => apply(null)} disabled={!current} className="flex-none text-[13px] text-muted underline disabled:opacity-40">
            Remove animation
          </button>
        </div>
      </Section>

      <Section title="Timing & keyframes">
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="In"
            suffix="s"
            name="Layer start in seconds"
            value={startMs / 1000}
            min={0}
            max={(endMs - 100) / 1000}
            step={0.1}
            digits={1}
            onCommit={(s) => {
              const cmd = setLayerTiming(core.doc, id, { startMs: Math.round(s * 1000), endMs: timing?.endMs ?? null });
              if (cmd) core.dispatch(cmd);
            }}
          />
          <NumberField
            label="Out"
            suffix="s"
            name="Layer end in seconds"
            value={endMs / 1000}
            min={(startMs + 100) / 1000}
            max={sceneMs / 1000}
            step={0.1}
            digits={1}
            onCommit={(s) => {
              const nextEnd = Math.round(s * 1000);
              const cmd = setLayerTiming(core.doc, id, { startMs, endMs: nextEnd >= sceneMs ? null : nextEnd });
              if (cmd) core.dispatch(cmd);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              const cmd = trimLayerAt(core.doc, id, localPlayheadMs(), "start");
              if (cmd) core.dispatch(cmd);
            }}
            className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
          >
            Trim start
          </button>
          <button
            type="button"
            onClick={() => {
              const cmd = trimLayerAt(core.doc, id, localPlayheadMs(), "end");
              if (cmd) core.dispatch(cmd);
            }}
            className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
          >
            Trim end
          </button>
          <button
            type="button"
            onClick={() => {
              const cmd = splitLayerAt(core.doc, id, localPlayheadMs());
              if (cmd) core.dispatch(cmd);
            }}
            className="flex h-7 items-center gap-1 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
          >
            <Scissors aria-hidden className="size-3" />
            Split
          </button>
          {timing && (
            <button
              type="button"
              onClick={() => {
                const cmd = setLayerTiming(core.doc, id, null);
                if (cmd) core.dispatch(cmd);
              }}
              className="h-7 px-1 text-[11px] text-muted hover:text-text"
            >
              Full scene
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1.5 border-t-[.5px] border-line pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium">Keyframes ({keyframes.length})</span>
            <div className="flex items-center gap-2">
              {keyframes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const cmd = clearKeyframes(core.doc, id);
                    if (cmd) core.dispatch(cmd);
                  }}
                  className="text-[11px] text-muted hover:text-text"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={layoutLocked || keyframes.length >= LIMITS.keyframesMax}
                onClick={() => {
                  const cmd = addKeyframe(core.doc, id, {
                    id: newNodeId(),
                    timeMs: localPlayheadMs(),
                    x: Math.round(node.transform.x * 100) / 100,
                    y: Math.round(node.transform.y * 100) / 100,
                    scaleX: Math.round(node.transform.scaleX * 100) / 100,
                    scaleY: Math.round(node.transform.scaleY * 100) / 100,
                    rotation: Math.round(node.transform.rotation * 100) / 100,
                    opacity: Math.round(node.opacity * 100) / 100,
                    easing: "ease-in-out",
                  });
                  if (cmd) core.dispatch(cmd);
                }}
                className="flex h-7 items-center gap-1 rounded-lg bg-text px-2 text-[11px] font-medium text-bg hover:opacity-85 disabled:opacity-40"
              >
                <Plus aria-hidden className="size-3" />
                Add keyframe
              </button>
            </div>
          </div>
          {keyframes.length === 0 ? (
            <p className="text-[11px] text-muted">
              {layoutLocked
                ? "Layout locked by the template, so this layer can't take keyframes."
                : "Move the playhead, place the layer, and add keyframes to animate position, scale, rotation or opacity."}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {keyframes.map((kf, i) => (
                <KeyframeRow key={kf.id} kf={kf} index={i} rest={node} sceneMs={sceneMs} core={core} id={id} />
              ))}
            </div>
          )}
          {!layoutLocked && <KeyframeTools id={id} count={keyframes.length} sceneMs={sceneMs} core={core} />}
        </div>
      </Section>

      {!layoutLocked && <MotionPathSection doc={doc} id={id} core={core} />}
    </>
  );
}

const TOOL = "h-7 rounded-lg bg-field px-2 text-[11px] font-medium text-text hover:bg-line";

/** One keyframe: its time, easing, and the place, size, turn and opacity it holds. */
function KeyframeRow({ kf, index, rest, sceneMs, core, id }: { kf: LayerKeyframe; index: number; rest: Node; sceneMs: number; core: EditorCore; id: string }) {
  const name = `Keyframe ${index + 1}`;
  const patch = (p: Partial<LayerKeyframe>) => {
    const cmd = addKeyframe(core.doc, id, { ...kf, ...p });
    if (cmd) core.dispatch(cmd);
  };
  // Size is shown against the layer's own, so 100% is how it rests.
  const scale = (kf.scaleX ?? rest.transform.scaleX) / rest.transform.scaleX;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-field p-2">
      <div className="flex items-center gap-1.5">
        <div className="w-[88px]">
          <NumberField label="" suffix="s" name={`${name} time in seconds`} value={kf.timeMs / 1000} min={0} max={sceneMs / 1000} step={0.1} digits={2} onCommit={(s) => patch({ timeMs: Math.round(s * 1000) })} />
        </div>
        <div className="min-w-0 flex-1">
          <SelectField name={`${name} easing`} value={kf.easing ?? "ease-in-out"} onChange={(e) => patch({ easing: e as EasingKind })}>
            {EASINGS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </SelectField>
        </div>
        <button
          type="button"
          aria-label={`Remove keyframe at ${(kf.timeMs / 1000).toFixed(2)} s`}
          onClick={() => {
            const cmd = removeKeyframe(core.doc, id, kf.id);
            if (cmd) core.dispatch(cmd);
          }}
          className="flex size-6 flex-none items-center justify-center rounded text-muted hover:bg-line hover:text-text"
        >
          <Trash2 aria-hidden className="size-3" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <NumberField label="X" name={`${name} X`} value={kf.x ?? rest.transform.x} min={-LIMITS.coordinate} max={LIMITS.coordinate} onCommit={(x) => patch({ x })} />
        <NumberField label="Y" name={`${name} Y`} value={kf.y ?? rest.transform.y} min={-LIMITS.coordinate} max={LIMITS.coordinate} onCommit={(y) => patch({ y })} />
        <NumberField label="Size" suffix="%" name={`${name} size`} value={scale * 100} min={10} max={400} onCommit={(s) => patch({ scaleX: (rest.transform.scaleX * s) / 100, scaleY: (rest.transform.scaleY * s) / 100 })} />
        <NumberField label="Turn" suffix="°" name={`${name} rotation`} value={kf.rotation ?? rest.transform.rotation} min={-LIMITS.rotation} max={LIMITS.rotation} onCommit={(rotation) => patch({ rotation })} />
        <NumberField label="Opacity" suffix="%" name={`${name} opacity`} value={(kf.opacity ?? rest.opacity) * 100} min={0} max={100} onCommit={(o) => patch({ opacity: o / 100 })} />
      </div>
    </div>
  );
}

/** Ready-made keyframes, and changes to all of a layer's keyframes at once. */
function KeyframeTools({ id, count, sceneMs, core }: { id: string; count: number; sceneMs: number; core: EditorCore }) {
  const run = (cmd: ReturnType<typeof planReverseKeyframes>) => {
    if (cmd) core.dispatch(cmd);
  };
  return (
    <div className="flex flex-wrap gap-1">
      {LOOP_MOTION_PRESETS.map((lp) => (
        <button key={lp.id} type="button" onClick={() => run(setKeyframes(core.doc, id, lp.keyframes.filter((k) => k.timeMs <= sceneMs)))} className={TOOL}>
          {lp.label}
        </button>
      ))}
      <button type="button" onClick={() => runPlan(core, planBounceKeyframes(core.doc, [id], 44, Math.min(sceneMs, 900), core.mode))} className={TOOL}>
        Drop and bounce
      </button>
      {count >= 2 && (
        <>
          <button type="button" onClick={() => run(planReverseKeyframes(core.doc, id))} className={TOOL}>
            Reverse
          </button>
          <button type="button" onClick={() => run(scaleLayerKeyframes(core.doc, id, 0.75))} className={TOOL}>
            Faster
          </button>
          <button type="button" onClick={() => run(scaleLayerKeyframes(core.doc, id, 1.25))} className={TOOL}>
            Slower
          </button>
          <button type="button" onClick={() => run(quantizeKeyframesToMs(core.doc, id, 250))} className={TOOL}>
            Snap to 0.25 s
          </button>
          <button type="button" onClick={() => runPlan(core, planPingPongKeyframes(core.doc, id, core.mode))} className={TOOL}>
            There and back
          </button>
        </>
      )}
      {count > 2 && (
        <button type="button" onClick={() => runPlan(core, planThinKeyframes(core.doc, id, 150, core.mode))} className={TOOL}>
          Simplify
        </button>
      )}
    </div>
  );
}

function MotionPathSection({ doc, id, core }: { doc: NonNullable<EditorState["doc"]>; id: string; core: EditorCore }) {
  const mp = doc.video?.layers[id]?.motionPath ?? null;
  const sceneMs = doc.video?.scenes[doc.video.current]?.durationMs ?? 3000;

  const save = (next: MotionPath | null) => {
    const cmd = setMotionPath(core.doc, id, next);
    if (cmd) core.dispatch(cmd);
  };

  return (
    <Section title="Motion path">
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
              <SelectField name="Motion path ease" value={mp.ease} onChange={(ease) => save({ ...mp, ease: ease as EasingKind })}>
                {EASINGS.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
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
        <span className="text-[12px] font-medium text-muted">Looping paths</span>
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
          <button type="button" onClick={() => runPlan(core, planSnapDelaysToMarkers(core.doc, [id], core.mode))} className="h-7 rounded-md bg-field px-2 text-[11px] font-medium text-text hover:bg-line">
            Start on a marker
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
    </Section>
  );
}
