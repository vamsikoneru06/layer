import { LIMITS, type AudioAssetRef, type AudioTrack, type Doc, type VideoTimeline } from "@vash/schema";
import type { Command } from "./commands";
import { newNodeId } from "./insert";
import { clipHeld, clipSettings, clipVolume, locate, sceneClipFrames, timelineDuration } from "./timeline";

/** How loud a new track starts: a little under full, so voices and clip sound stay clear. */
export const DEFAULT_TRACK_VOLUME = 0.8;

/** The shortest trimmed part of a sound file a track can play. */
const MIN_AUDIO_WINDOW_MS = 100;

export type AudioTrackPatch = Partial<Pick<AudioTrack, "name" | "startMs" | "trimStartMs" | "trimEndMs" | "volume" | "loop" | "duck" | "fadeInMs" | "fadeOutMs" | "muted" | "speed" | "eqPreset">>;

const withAudio = (doc: Doc, video: VideoTimeline, audio: AudioTrack[]): Command => ({
  type: "timeline",
  video: { ...video, audio },
  root: doc.root,
  background: doc.artboard.background,
});

/** The part of a file of `fileMs` length a track plays, in file milliseconds. */
function audioWindow(track: AudioTrack, fileMs: number): { start: number; length: number } {
  const start = Math.min(Math.max(0, track.trimStartMs), Math.max(0, fileMs));
  const end = Math.min(track.trimEndMs ?? fileMs, Math.max(0, fileMs));
  return { start, length: Math.max(0, end - start) };
}

/**
 * Where in its file a track should be, in seconds, `t` ms into the video, or null while it is silent:
 * before its start, and after its trimmed part has played once unless it loops.
 */
export function audioTimeFor(track: AudioTrack, t: number, fileMs: number): number | null {
  if (track.muted) return null;
  const speed = track.speed ?? 1;
  const played = (t - track.startMs) * speed;
  if (played < 0) return null;
  const { start, length } = audioWindow(track, fileMs);
  if (length <= 0) return null;
  if (played < length) return (start + played) / 1000;
  return track.loop ? (start + (played % length)) / 1000 : null;
}

/** When a track is heard, in video milliseconds: from its start until its trimmed part ends, or the video ends if it loops. */
export function audioTrackSpan(doc: Doc, track: AudioTrack): { startMs: number; endMs: number } {
  const total = doc.video ? timelineDuration(doc.video) : 0;
  const { length } = audioWindow(track, fileMsOf(doc, track.assetId));
  const endMs = track.loop ? total : Math.min(total, track.startMs + length / (track.speed ?? 1));
  return { startMs: track.startMs, endMs: Math.max(track.startMs, endMs) };
}

/** True at `t` (ms) when captions speak or an active unmuted video clip plays in the current scene. */
export function isSpeechActiveAt(doc: Doc, t: number): boolean {
  const video = doc.video;
  if (!video) return false;
  if (video.captions?.cues.some((c) => t >= c.startMs && t <= c.endMs)) return true;
  const { index, local } = locate(video, t);
  for (const { frameId, assetId } of sceneClipFrames(doc, index)) {
    const asset = doc.assets[assetId];
    if (asset?.kind !== "video") continue;
    const settings = clipSettings(doc, frameId);
    if (clipVolume(settings) > 0 && !clipHeld(settings, local, asset.durationMs)) return true;
  }
  return false;
}

/** Effective volume of `track` at video time `t` (ms), applying mute, fade-in/out envelopes and ducking. */
export function trackVolumeAt(doc: Doc, track: AudioTrack, t: number): number {
  if (track.muted) return 0;
  const speed = track.speed ?? 1;
  const fileMs = fileMsOf(doc, track.assetId);
  const { length } = audioWindow(track, fileMs);
  const timelinePlayMs = length / speed;
  const elapsed = t - track.startMs;
  if (elapsed < 0) return 0;
  let env = 1;
  if (track.fadeInMs && track.fadeInMs > 0 && elapsed < track.fadeInMs) {
    env = Math.min(env, Math.max(0, elapsed / track.fadeInMs));
  }
  if (track.fadeOutMs && track.fadeOutMs > 0 && !track.loop) {
    const remaining = timelinePlayMs - elapsed;
    if (remaining < track.fadeOutMs) env = Math.min(env, Math.max(0, remaining / track.fadeOutMs));
  }
  const base = track.volume * env;
  return Math.round((track.duck && isSpeechActiveAt(doc, t) ? base * 0.25 : base) * 100) / 100;
}

/** The sound files the video's tracks play, for loading before playback or export. */
export function timelineAudio(doc: Doc): string[] {
  return [...new Set((doc.video?.audio ?? []).map((t) => t.assetId))];
}

/** The file length a track's settings are checked against; long enough for anything when unknown. */
const fileMsOf = (doc: Doc, assetId: string): number => {
  const asset = doc.assets[assetId];
  return asset?.kind === "audio" ? asset.durationMs : LIMITS.audioMsMax;
};

function clean(doc: Doc, video: VideoTimeline, track: AudioTrack): AudioTrack {
  const fileMs = fileMsOf(doc, track.assetId);
  const round = (v: number) => Math.round(Number.isFinite(v) ? v : 0);
  const trimStartMs = Math.min(Math.max(0, round(track.trimStartMs)), Math.max(0, fileMs - MIN_AUDIO_WINDOW_MS));
  // An end at (or past) the file's end is stored as null, so the track keeps playing to the end.
  const end = track.trimEndMs === null ? null : Math.max(trimStartMs + MIN_AUDIO_WINDOW_MS, round(track.trimEndMs));
  return {
    ...track,
    name: track.name.slice(0, LIMITS.nameChars),
    startMs: Math.min(Math.max(0, round(track.startMs)), Math.max(0, timelineDuration(video) - MIN_AUDIO_WINDOW_MS)),
    trimStartMs,
    trimEndMs: end === null || end >= fileMs ? null : end,
    volume: Math.min(1, Math.max(0, Number.isFinite(track.volume) ? Math.round(track.volume * 100) / 100 : DEFAULT_TRACK_VOLUME)),
    ...(track.fadeInMs !== undefined ? { fadeInMs: Math.min(LIMITS.audioFadeMsMax, Math.max(0, round(track.fadeInMs))) } : {}),
    ...(track.fadeOutMs !== undefined ? { fadeOutMs: Math.min(LIMITS.audioFadeMsMax, Math.max(0, round(track.fadeOutMs))) } : {}),
    ...(track.muted !== undefined ? { muted: Boolean(track.muted) } : {}),
    ...(track.speed !== undefined ? { speed: Math.min(LIMITS.audioSpeedMax, Math.max(LIMITS.audioSpeedMin, Math.round(track.speed * 100) / 100)) } : {}),
  };
}

/**
 * Puts a sound file under the video, from `startMs` (the start of the video by default), as one undo
 * step that also adds the file to the document. Null at the track limit or in a still design.
 */
export function addAudioTrack(doc: Doc, asset: AudioAssetRef, o: { name: string; startMs?: number; loop?: boolean }): { command: Command; id: string } | null {
  const video = doc.video;
  const existing = video?.audio ?? [];
  if (!video || existing.length >= LIMITS.audioTracksMax) return null;
  const withAsset: Doc = { ...doc, assets: { ...doc.assets, [asset.id]: asset } };
  const id = newNodeId();
  const track = clean(withAsset, video, {
    id,
    assetId: asset.id,
    name: o.name,
    startMs: o.startMs ?? 0,
    trimStartMs: 0,
    trimEndMs: null,
    volume: DEFAULT_TRACK_VOLUME,
    loop: o.loop ?? false,
  });
  const commands: Command[] = [];
  if (!doc.assets[asset.id]) commands.push({ type: "asset", id: asset.id, ref: asset });
  commands.push(withAudio(doc, video, [...existing, track]));
  return { command: { type: "batch", commands }, id };
}

/** Changes a track's start, trim, volume, loop or name; values are clamped to what the file and video allow. */
export function updateAudioTrack(doc: Doc, trackId: string, patch: AudioTrackPatch): Command | null {
  const video = doc.video;
  const existing = video?.audio ?? [];
  const index = existing.findIndex((t) => t.id === trackId);
  if (!video || index < 0) return null;
  const next = clean(doc, video, { ...existing[index]!, ...patch });
  return withAudio(doc, video, existing.map((t, i) => (i === index ? next : t)));
}

/** Takes a track off the video, and its file out of the document when no other track plays it. */
export function removeAudioTrack(doc: Doc, trackId: string): Command | null {
  const video = doc.video;
  const existing = video?.audio ?? [];
  const track = existing.find((t) => t.id === trackId);
  if (!video || !track) return null;
  const audio = existing.filter((t) => t.id !== trackId);
  const commands: Command[] = [withAudio(doc, video, audio)];
  if (doc.assets[track.assetId] && !audio.some((t) => t.assetId === track.assetId)) commands.push({ type: "asset", id: track.assetId, ref: null });
  return { type: "batch", commands };
}
