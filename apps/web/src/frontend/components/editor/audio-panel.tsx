"use client";

import {
  addAudioTrack,
  addBeatMarkers,
  AUDIO_EQ_PROFILES,
  estimateAudioLoudnessHealth,
  planCrossfadeAudioTracks,
  planGenerateBeatMarkers,
  planMasterOutroAudioFade,
  planMixBalance,
  planSequenceAudioEndToEnd,
  planSfxAtSceneCuts,
  planTrimAudioAtPlayhead,
  removeAudioTrack,
  runPlan,
  splitAudioTrack,
  timelineDuration,
  updateAudioTrack,
  type AudioTrackPatch,
  type Editor,
} from "@vash/engine";
import { type AudioAssetRef, type AudioTrack, LIMITS } from "@vash/schema";
import { Music, Scissors, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GlassSurface } from "@/frontend/components/ui/glass-surface";
import { ApiError, AUDIO_ACCEPT, getMe, listSounds, uploadAudio, type Photo } from "@/frontend/lib/api";
import { useWaveformPeaks } from "@/frontend/lib/audio-waveform";
import { formatTime } from "@/frontend/lib/video-playback";
import { NumberField, Row, Section, SelectField, Slider, Switch } from "./fields";

const SOUND_MIMES = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg"] as const;

/** A sound file from the account as the document records it, or null while its length isn't known. */
function toAudioRef(p: Photo): AudioAssetRef | null {
  if (!p.durationMs || !(SOUND_MIMES as readonly string[]).includes(p.mime)) return null;
  return { id: p.id, kind: "audio", mime: p.mime as AudioAssetRef["mime"], durationMs: p.durationMs };
}

/**
 * The Music section of a video design: upload sound files (music, a voice-over), then add one to the
 * video at the playhead. Each track can be trimmed, set louder or quieter, looped or removed.
 */
export function AudioPanel({ editor, getPlayheadMs }: { editor: Editor | null; getPlayheadMs?: () => number }) {
  const [tick, setTick] = useState(0);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [sounds, setSounds] = useState<Photo[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editor) return;
    return editor.subscribe(() => setTick((n) => n + 1));
  }, [editor]);
  void tick;

  async function load(next: string | null) {
    try {
      const page = await listSounds(next);
      setSounds((s) => [...(next ? (s ?? []) : []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setSounds((s) => s ?? []);
      setErrors([err instanceof ApiError ? err.message : "Your sound files couldn't be loaded."]);
    }
  }

  useEffect(() => {
    void getMe()
      .then((me) => {
        setSignedIn(me !== null);
        if (me) void load(null);
      })
      .catch(() => setSignedIn(false));
  }, []);

  const doc = editor?.core.doc;
  const video = doc?.video;
  const tracks = video?.audio ?? [];
  const full = tracks.length >= LIMITS.audioTracksMax;
  const videoSeconds = video ? timelineDuration(video) / 1000 : 0;

  /** Adds a sound file to the video at the playhead. Returns false when it can't be added. */
  function addToVideo(sound: Photo): boolean {
    const ref = toAudioRef(sound);
    if (!editor || !ref) return false;
    const startMs = Math.max(0, Math.round(getPlayheadMs ? getPlayheadMs() : 0));
    const added = addAudioTrack(editor.core.doc, ref, { name: sound.name || "Sound", startMs });
    if (!added) return false;
    editor.core.dispatch(added.command);
    return true;
  }

  async function upload(files: File[]) {
    if (!editor || files.length === 0) return;
    setErrors([]);
    const failed: string[] = [];
    const uploaded: Photo[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        uploaded.push(await uploadAudio(file));
      } catch (err) {
        failed.push(err instanceof ApiError ? err.message : `${file.name} couldn't be uploaded.`);
      }
    }
    setProgress(null);
    for (const sound of uploaded) {
      if (!addToVideo(sound)) failed.push(`${sound.name || "This sound"} is saved, but this video already has ${LIMITS.audioTracksMax} music tracks.`);
    }
    setErrors(failed);
    if (uploaded.length) void load(null);
  }

  const ready = (sounds ?? []).filter((s) => toAudioRef(s));

  return (
    <>
      <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
        <Music aria-hidden className="size-4" />
        Music
      </h2>
      {signedIn === false ? (
        <p className="rounded-xl bg-field p-3 text-[12px] text-muted">
          Adding music needs an account, because sound files are stored with it.{" "}
          <Link href="/signin" className="font-medium text-text underline">
            Sign in
          </Link>{" "}
          to add them.
        </p>
      ) : (
        <>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={AUDIO_ACCEPT}
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!editor || !signedIn || progress !== null}
            onClick={() => input.current?.click()}
            className="glass-btn glass-secondary flex h-9 items-center justify-center gap-2 rounded-xl text-[13px] font-medium disabled:opacity-60"
          >
            <GlassSurface variant="secondary" />
            <Upload aria-hidden className="size-4" />
            <span className="glass-label">{progress ?? "Upload sound"}</span>
          </button>
          <p className="text-[12px] text-muted">
            MP3, M4A, WAV or Ogg, up to 10 minutes and 20 MB. Music plays from the playhead, then stops unless it loops. Up to {LIMITS.audioTracksMax} tracks per video.
          </p>
          {errors.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 text-[12px] text-danger">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          {sounds === null ? (
            <div className="flex flex-col gap-1.5" aria-hidden>
              <div className="h-10 animate-pulse rounded-xl bg-field" />
            </div>
          ) : ready.length === 0 ? (
            <p className="rounded-xl bg-field p-3 text-[12px] text-muted">No sound files yet. Upload one to add it to this video.</p>
          ) : (
            <ul className="flex flex-col gap-1.5" aria-label="Your sound files">
              {ready.map((s) => (
                <li key={s.id} className="flex items-center gap-2 rounded-xl bg-field px-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium">{s.name || "Sound"}</div>
                    <div className="text-[10px] tabular-nums text-muted">{formatTime(s.durationMs ?? 0)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!video || full}
                    onClick={() => {
                      if (!addToVideo(s)) setErrors([`This video already has ${LIMITS.audioTracksMax} music tracks.`]);
                    }}
                    aria-label={`Add ${s.name || "sound"} at playhead`}
                    title={full ? `A video can have up to ${LIMITS.audioTracksMax} music tracks.` : "Add at playhead"}
                    className="h-7 rounded-lg bg-text px-2.5 text-[11px] font-medium text-bg transition hover:opacity-85 disabled:opacity-40"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
          {cursor && (
            <button type="button" onClick={() => void load(cursor)} className="self-start text-[13px] font-medium hover:underline">
              Show more
            </button>
          )}
        </>
      )}

      {tracks.length > 0 && editor && doc && (
        <Section title={`Music in this video (${tracks.length})`}>
          {tracks.map((track) => {
            const asset = doc.assets[track.assetId];
            const fileMs = asset?.kind === "audio" ? asset.durationMs : 0;
            const fileSeconds = fileMs / 1000;
            const set = (patch: AudioTrackPatch) => {
              const cmd = updateAudioTrack(editor.core.doc, track.id, patch);
              if (cmd) editor.core.dispatch(cmd);
            };
            return (
              <div key={track.id} className="flex flex-col gap-2 rounded-xl bg-field p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-medium">{track.name || "Sound"}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Split ${track.name || "sound"} at playhead`}
                      title="Split track at playhead"
                      disabled={tracks.length >= LIMITS.audioTracksMax}
                      onClick={() => {
                        const at = Math.max(0, Math.round(getPlayheadMs ? getPlayheadMs() : track.startMs + 1000));
                        const cmd = splitAudioTrack(editor.core.doc, track.id, at);
                        if (cmd) editor.core.dispatch(cmd);
                        else editor.core.setChrome({ notice: "Move the playhead inside the track to split it." });
                      }}
                      className="flex size-6 items-center justify-center rounded-md text-muted hover:bg-line hover:text-text disabled:opacity-40"
                    >
                      <Scissors aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${track.name || "sound"} from this video`}
                      onClick={() => {
                        const cmd = removeAudioTrack(editor.core.doc, track.id);
                        if (cmd) editor.core.dispatch(cmd);
                      }}
                      className="flex size-6 items-center justify-center rounded-md text-muted hover:bg-line hover:text-text"
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                    </button>
                  </div>
                </div>
                <WaveformStrip assetId={track.assetId} />
                <Row label="Starts at">
                  <div className="w-[132px]">
                    <NumberField
                      label=""
                      suffix="s"
                      name={`Start of ${track.name || "sound"} in seconds`}
                      value={track.startMs / 1000}
                      min={0}
                      max={videoSeconds}
                      step={0.1}
                      digits={1}
                      onCommit={(s) => set({ startMs: Math.round(s * 1000) })}
                    />
                  </div>
                </Row>
                <Row label="Trim start">
                  <div className="w-[132px]">
                    <NumberField
                      label=""
                      suffix="s"
                      name={`Trim start of ${track.name || "sound"} in seconds`}
                      value={track.trimStartMs / 1000}
                      min={0}
                      max={fileSeconds}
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
                      name={`Trim end of ${track.name || "sound"} in seconds`}
                      value={(track.trimEndMs ?? fileMs) / 1000}
                      min={0}
                      max={fileSeconds}
                      step={0.1}
                      digits={1}
                      onCommit={(s) => set({ trimEndMs: Math.round(s * 1000) })}
                    />
                  </div>
                </Row>
                <Slider label="Volume" value={track.volume} min={0} max={1} step={0.05} onChange={(volume) => set({ volume })} />
                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="In"
                    suffix="s"
                    name={`Fade in of ${track.name || "sound"} in seconds`}
                    value={(track.fadeInMs ?? 0) / 1000}
                    min={0}
                    max={LIMITS.audioFadeMsMax / 1000}
                    step={0.5}
                    digits={1}
                    onCommit={(s) => set({ fadeInMs: Math.round(s * 1000) })}
                  />
                  <NumberField
                    label="Out"
                    suffix="s"
                    name={`Fade out of ${track.name || "sound"} in seconds`}
                    value={(track.fadeOutMs ?? 0) / 1000}
                    min={0}
                    max={LIMITS.audioFadeMsMax / 1000}
                    step={0.5}
                    digits={1}
                    onCommit={(s) => set({ fadeOutMs: Math.round(s * 1000) })}
                  />
                </div>
                <Slider
                  label="Speed"
                  value={track.speed ?? 1}
                  min={LIMITS.audioSpeedMin}
                  max={LIMITS.audioSpeedMax}
                  step={0.05}
                  readout={(v) => `${v.toFixed(2)}×`}
                  onChange={(speed) => set({ speed })}
                />
                <Row label="EQ profile">
                  <div className="w-[144px]">
                    <SelectField
                      name={`EQ for ${track.name || "sound"}`}
                      value={track.eqPreset ?? "flat"}
                      onChange={(eqPreset) => set({ eqPreset: eqPreset as AudioTrack["eqPreset"] })}
                    >
                      {AUDIO_EQ_PROFILES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                </Row>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const cmd = planTrimAudioAtPlayhead(editor.core.doc, track.id, Math.max(0, Math.round(getPlayheadMs ? getPlayheadMs() : 0)), "start");
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-7 rounded-lg bg-bg px-2 text-[11px] font-medium hover:bg-line"
                  >
                    Trim in here
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cmd = planTrimAudioAtPlayhead(editor.core.doc, track.id, Math.max(0, Math.round(getPlayheadMs ? getPlayheadMs() : 0)), "end");
                      if (cmd) editor.core.dispatch(cmd);
                    }}
                    className="h-7 rounded-lg bg-bg px-2 text-[11px] font-medium hover:bg-line"
                  >
                    Trim out here
                  </button>
                </div>
                <Row label="Mute">
                  <Switch checked={Boolean(track.muted)} label="Mute this track" onChange={(muted) => set({ muted })} />
                </Row>
                <Row label="Duck under speech">
                  <Switch checked={Boolean(track.duck)} label="Duck volume under speech and clips" onChange={(duck) => set({ duck })} />
                </Row>
                <Row label="Loop">
                  <Switch checked={track.loop} label="Loop this sound" onChange={(loop) => set({ loop })} />
                </Row>
              </div>
            );
          })}
        </Section>
      )}
      {editor && video && (
        <Section title="Beat markers & mix" collapsible defaultOpen>
          {tracks.length > 0 && (() => {
            const health = estimateAudioLoudnessHealth(editor.core.doc);
            return (
              <div className="flex flex-col gap-1 rounded-lg bg-field px-2.5 py-2 text-[11px]">
                <span className="font-medium text-text">Active tracks: {health.unmutedTracks} (peak sum {health.peakSum})</span>
                {health.warning && <span className="text-muted">{health.warning}</span>}
              </div>
            );
          })()}
          <div className="grid grid-cols-3 gap-1.5">
            {[90, 120, 140].map((bpm) => (
              <button
                key={bpm}
                type="button"
                onClick={() => {
                  const cmd = addBeatMarkers(editor.core.doc, bpm, Math.max(0, Math.round(getPlayheadMs ? getPlayheadMs() : 0)));
                  if (cmd) editor.core.dispatch(cmd);
                }}
                className="h-8 rounded-lg bg-field px-2 text-[12px] font-medium hover:bg-line"
              >
                {bpm} BPM
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => runPlan(editor.core, planGenerateBeatMarkers(editor.core.doc, 120, true, editor.core.mode))}
              className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
            >
              120 BPM bars
            </button>
            <button
              type="button"
              onClick={() => runPlan(editor.core, planSfxAtSceneCuts(editor.core.doc, "whoosh", 0.6, editor.core.mode))}
              className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
            >
              SFX at scene cuts
            </button>
          </div>
          {tracks.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const cmd = planMixBalance(editor.core.doc);
                  if (cmd) editor.core.dispatch(cmd);
                }}
                className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
              >
                Auto balance mix
              </button>
              <button
                type="button"
                disabled={tracks.length < 2}
                onClick={() => {
                  const cmd = planCrossfadeAudioTracks(editor.core.doc, 800);
                  if (cmd) editor.core.dispatch(cmd);
                }}
                className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-40"
              >
                Crossfade tracks
              </button>
              <button
                type="button"
                disabled={tracks.length < 2}
                onClick={() => runPlan(editor.core, planSequenceAudioEndToEnd(editor.core.doc, 0, editor.core.mode))}
                className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line disabled:opacity-40"
              >
                Sequence end-to-end
              </button>
              <button
                type="button"
                onClick={() => runPlan(editor.core, planMasterOutroAudioFade(editor.core.doc, 1500, editor.core.mode))}
                className="h-7 rounded-lg bg-field px-2 text-[11px] font-medium hover:bg-line"
              >
                1.5s outro fade
              </button>
            </div>
          )}
        </Section>
      )}
    </>
  );
}

function WaveformStrip({ assetId }: { assetId: string }) {
  const peaks = useWaveformPeaks(assetId);
  return (
    <div aria-hidden className="flex h-7 items-center gap-[2px] rounded-lg bg-bg2 px-1.5">
      {peaks.map((p, i) => (
        <span key={i} className="min-w-[2px] flex-1 rounded-sm bg-text/55" style={{ height: `${Math.round(p * 100)}%` }} />
      ))}
    </div>
  );
}
