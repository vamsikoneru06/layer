"use client";

import { addSfxCue, newNodeId, removeSfxCue, sceneStarts, updateSfxCue, type Editor } from "@vash/engine";
import { LIMITS } from "@vash/schema";
import { Play, Plus, Trash2, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { getSharedAudioContext, playSfxPreset, SFX_CATALOG, type SfxCategory, type SfxPresetMeta } from "@/frontend/lib/sfx-synth";
import { cn } from "@/frontend/lib/utils";
import { formatTime } from "@/frontend/lib/video-playback";
import { Slider } from "./fields";

type Filter = "All" | SfxCategory;
const CATEGORIES: readonly Filter[] = ["All", "Transitions", "Pops", "Impacts", "Accents"];

/** Browser-synthesized Web Audio sound effects panel with live audition and timeline cue placement. */
export function SfxPanel({ editor, getPlayheadMs }: { editor: Editor | null; getPlayheadMs?: () => number }) {
  const [tick, setTick] = useState(0);
  const [category, setCategory] = useState<Filter>("All");

  useEffect(() => {
    if (!editor) return;
    return editor.subscribe(() => setTick((n) => n + 1));
  }, [editor]);
  void tick;

  const doc = editor?.core.doc;
  const video = doc?.video;
  const cues = video?.sfx ?? [];
  const full = cues.length >= LIMITS.sfxCuesMax;

  const audition = (preset: SfxPresetMeta) => {
    const ctx = getSharedAudioContext();
    if (ctx) playSfxPreset(ctx, preset.id, 0.85);
  };

  const addCue = (preset: SfxPresetMeta) => {
    if (!editor || !video || full) return;
    const fallbackMs = sceneStarts(video)[video.current] ?? 0;
    const rawTime = getPlayheadMs ? getPlayheadMs() : fallbackMs;
    const timeMs = Math.max(0, Math.round(rawTime));
    const cmd = addSfxCue(editor.core.doc, {
      id: newNodeId(),
      preset: preset.id,
      name: preset.label,
      timeMs,
      volume: 0.85,
    });
    if (cmd) editor.core.dispatch(cmd);
    audition(preset);
  };

  const visible = SFX_CATALOG.filter((s) => category === "All" || s.category === category);

  return (
    <>
      <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
        <Volume2 aria-hidden className="size-4" />
        Sound effects
      </h2>
      <p className="text-[12px] text-muted">Preview a sound, or add it at the playhead. The sounds are made in your browser and play in exported videos.</p>

      <div role="group" aria-label="Sound effect category" className="flex flex-wrap gap-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "h-7 rounded-lg px-2 text-[11px] font-medium transition",
              category === c ? "bg-text text-bg" : "bg-field text-muted hover:bg-line hover:text-text",
            )}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        {visible.map((preset) => (
          <div key={preset.id} className="flex items-center gap-1.5 rounded-xl bg-field px-2.5 py-2">
            <button
              type="button"
              onClick={() => audition(preset)}
              aria-label={`Preview ${preset.label}`}
              className="flex size-7 flex-none items-center justify-center rounded-lg bg-bg text-text transition hover:bg-line"
            >
              <Play aria-hidden className="size-3.5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium">{preset.label}</div>
              <div className="truncate text-[10px] text-muted">{preset.description}</div>
            </div>
            <button
              type="button"
              disabled={!video || full}
              onClick={() => addCue(preset)}
              aria-label={`Add ${preset.label} at playhead`}
              title={full ? `A video can have up to ${LIMITS.sfxCuesMax} sounds.` : "Add at playhead"}
              className="flex h-7 items-center gap-1 rounded-lg bg-text px-2 text-[11px] font-medium text-bg transition hover:opacity-85 disabled:opacity-40"
            >
              <Plus aria-hidden className="size-3" />
              Add
            </button>
          </div>
        ))}
      </div>

      {cues.length > 0 && (
        <div className="flex flex-col gap-2 border-t-[.5px] border-line pt-3">
          <div className="flex items-center justify-between text-[12px] font-medium">
            <span>Sounds in this video ({cues.length})</span>
          </div>
          {cues.map((cue) => (
            <div key={cue.id} className="flex flex-col gap-1.5 rounded-xl bg-field p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[12px] font-medium">
                  {cue.name} <span className="text-muted tabular-nums">@ {formatTime(cue.timeMs)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Delete ${cue.name} at ${formatTime(cue.timeMs)}`}
                  onClick={() => {
                    if (!editor) return;
                    const cmd = removeSfxCue(editor.core.doc, cue.id);
                    if (cmd) editor.core.dispatch(cmd);
                  }}
                  className="flex size-6 items-center justify-center rounded-md text-muted hover:bg-line hover:text-text"
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </button>
              </div>
              <Slider
                label="Volume"
                value={cue.volume}
                min={0}
                max={1}
                step={0.05}
                onChange={(volume) => {
                  if (!editor) return;
                  const cmd = updateSfxCue(editor.core.doc, cue.id, { volume });
                  if (cmd) editor.core.dispatch(cmd);
                }}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
