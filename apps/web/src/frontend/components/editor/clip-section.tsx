"use client";

import { clipSettings, clipVolume, DEFAULT_CLIP, freezeFrameAt, locate, setClipSettings, updateScene, type ClipPatch, type EditorCore, type EditorState } from "@vash/engine";
import { LIMITS } from "@vash/schema";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { NumberField, Row, Section, Segmented, Switch } from "./fields";

const SPEEDS = [
  { value: "0.5", label: "0.5x" },
  { value: "1", label: "1x" },
  { value: "1.5", label: "1.5x" },
  { value: "2", label: "2x" },
] as const;

/** Trim, speed and loop of the video clip in the selected frame. */
export function ClipSection({ state, core, getPlayheadMs }: { state: EditorState; core: EditorCore; getPlayheadMs?: () => number }) {
  const { doc, selection } = state;
  if (!doc.video || selection.length !== 1) return null;
  const id = selection[0]!;
  const node = doc.nodes[id];
  if (node?.type !== "frame" || !node.content) return null;
  const asset = doc.assets[node.content.assetId];
  if (asset?.kind !== "video") return null;

  const clip = clipSettings(doc, id);
  const clipSeconds = asset.durationMs / 1000;
  const set = (patch: ClipPatch) => {
    const cmd = setClipSettings(core.doc, id, patch);
    if (cmd) core.dispatch(cmd);
  };
  // How long the trimmed clip plays at its speed: the scene length that shows it exactly once.
  const playsMs = Math.round(((clip.trimEndMs ?? asset.durationMs) - clip.trimStartMs) / clip.speed);
  const scene = doc.video.scenes[doc.video.current]!;
  const fitScene = () => {
    const cmd = updateScene(core.doc, core.doc.video!.current, { durationMs: playsMs });
    if (cmd) core.dispatch(cmd);
  };

  return (
    <Section title="Video clip">
      <Row label="Trim start">
        <div className="w-[132px]">
          <NumberField
            label=""
            suffix="s"
            name="Trim start in seconds"
            value={clip.trimStartMs / 1000}
            min={0}
            max={clipSeconds}
            step={0.1}
            digits={1}
            onCommit={(s) => set({ trimStartMs: Math.round(s * 1000) })}
          />
        </div>
      </Row>
      <Row label="Trim end">
        <div className="w-[132px]">
          <NumberField
            label=""
            suffix="s"
            name="Trim end in seconds"
            value={(clip.trimEndMs ?? asset.durationMs) / 1000}
            min={0}
            max={clipSeconds}
            step={0.1}
            digits={1}
            onCommit={(s) => set({ trimEndMs: Math.round(s * 1000) })}
          />
        </div>
      </Row>
      <Row label="Speed">
        <div className="w-[132px]">
          <NumberField
            label=""
            suffix="x"
            name="Clip speed"
            value={clip.speed}
            min={LIMITS.clipSpeedMin}
            max={LIMITS.clipSpeedMax}
            step={0.1}
            digits={2}
            onCommit={(speed) => set({ speed })}
          />
        </div>
      </Row>
      <Segmented name="Clip speed presets" value={String(clip.speed)} options={SPEEDS} onChange={(speed) => set({ speed: Number(speed) })} />
      <Row label="Loop">
        <Switch checked={clip.loop} label="Loop the clip" onChange={(loop) => set({ loop })} />
      </Row>
      <Row label="Reverse">
        <Switch checked={Boolean(clip.reversed)} label="Play clip backwards" onChange={(reversed) => set({ reversed })} />
      </Row>
      <Row label="Freeze frame">
        <Switch
          checked={clip.freezeAtMs !== undefined && clip.freezeAtMs !== null}
          label="Freeze frame at playhead"
          onChange={(on) => {
            const at = getPlayheadMs ? locate(doc.video!, getPlayheadMs()) : null;
            const localMs = at && at.index === doc.video!.current ? at.local : 0;
            const cmd = freezeFrameAt(core.doc, id, localMs, on);
            if (cmd) core.dispatch(cmd);
          }}
        />
      </Row>
      <Row label="Sound">
        <Switch checked={clipVolume(clip) > 0} label="Play the clip's sound" onChange={(on) => set({ volume: on ? 1 : 0 })} />
      </Row>
      <Row label="Volume">
        <div className="w-[132px]">
          <NumberField
            label=""
            suffix="%"
            name="Clip volume in percent"
            value={Math.round(clipVolume(clip) * 100)}
            min={0}
            max={100}
            step={5}
            onCommit={(pct) => set({ volume: pct / 100 })}
          />
        </div>
      </Row>
      <button
        type="button"
        onClick={fitScene}
        disabled={Math.abs(scene.durationMs - playsMs) < 50 || playsMs < LIMITS.sceneMsMin}
        className="glass-btn glass-secondary h-9 rounded-xl text-[13px] font-medium disabled:opacity-45"
      >
        <GlassSurface variant="secondary" />
        <span className="glass-label">Fit scene to clip ({(playsMs / 1000).toFixed(1)} s)</span>
      </button>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted">
          The clip is {clipSeconds.toFixed(1)} s long.
          {!clip.loop && " Without loop, a clip holds its last frame when it ends."}
        </p>
        <button
          type="button"
          onClick={() => set({ ...DEFAULT_CLIP, volume: 1, reversed: false, freezeAtMs: null })}
          className="flex-none text-[12px] text-muted underline-offset-2 hover:text-text hover:underline"
        >
          Reset
        </button>
      </div>
    </Section>
  );
}
