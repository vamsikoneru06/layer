import { audioTimeFor, clipHeld, clipSettings, clipTimeFor, clipVolume, locate, sceneClipFrames, trackVolumeAt } from "@vash/engine";
import type { Doc, SfxCue } from "@vash/schema";
import { setClipVolume, tapClipAudio } from "./clip-audio";
import { getSharedAudioContext, playSfxPreset } from "./sfx-synth";

/** Where loaded clips and sound files can be found (the image loader). */
export interface ClipSource {
  video(assetId: string): HTMLVideoElement | undefined;
  /** Asking for a sound file that isn't loaded yet may start loading it. */
  audio?(assetId: string): HTMLAudioElement | undefined;
}

/** Further apart than this (seconds), a playing clip is moved back in step instead of left to drift. */
const DRIFT = 0.25;

/**
 * Puts every clip where it belongs at time `t` (ms): the clips of the scene on screen at their place
 * in it, trimmed, sped up and looped by their frame's settings, playing or paused; every other clip
 * paused. A clip that runs out without loop holds its last frame and stops. Music and other sound
 * files play the same way, by their audio tracks (see `syncSounds`). `rate` is the preview speed
 * (2 plays everything twice as fast), so the media keeps up with the clock instead of being re-seeked.
 */
export function syncClips(doc: Doc, t: number, clips: ClipSource, playing: boolean, rate = 1): void {
  if (!doc.video) return;
  const { index, local } = locate(doc.video, t);
  // A clip shown by two frames plays with the settings of the first one (the first frame in drawing order).
  const frameOf = new Map<string, string>();
  for (const { frameId, assetId } of sceneClipFrames(doc, index)) if (!frameOf.has(assetId)) frameOf.set(assetId, frameId);
  for (const asset of Object.values(doc.assets)) {
    if (asset.kind !== "video") continue;
    const el = clips.video(asset.id);
    if (!el) continue;
    const frameId = frameOf.get(asset.id);
    if (!frameId) {
      if (!el.paused) el.pause();
      continue;
    }
    const settings = clipSettings(doc, frameId);
    const length = Number.isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : asset.durationMs;
    const target = clipTimeFor(settings, local, length);
    // A reversed clip cannot play backwards natively, so it is moved frame by frame instead.
    if (playing && !settings.reversed && !clipHeld(settings, local, length)) {
      el.playbackRate = settings.speed * rate;
      setClipVolume(el, clipVolume(settings));
      if (el.paused || el.ended) {
        el.currentTime = target;
        void el.play().catch(() => {});
      } else if (Math.abs(el.currentTime - target) > DRIFT) {
        el.currentTime = target;
      }
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - target) > 0.01) el.currentTime = target;
    }
  }
  syncSounds(doc, t, clips, playing, rate);
}

/**
 * Puts every sound file where its track wants it at `t`. A file has one element, so when two tracks
 * playing the same file overlap, the first in the list is heard.
 */
function syncSounds(doc: Doc, t: number, clips: ClipSource, playing: boolean, rate: number): void {
  if (!doc.video || !clips.audio) return;
  const heard = new Map<string, { time: number; volume: number; speed: number }>();
  for (const track of doc.video.audio ?? []) {
    const asset = doc.assets[track.assetId];
    if (asset?.kind !== "audio" || heard.has(track.assetId)) continue;
    const el = clips.audio(track.assetId);
    if (!el) continue;
    const length = Number.isFinite(el.duration) && el.duration > 0 ? el.duration * 1000 : asset.durationMs;
    const time = audioTimeFor(track, t, length);
    if (time !== null) heard.set(track.assetId, { time, volume: trackVolumeAt(doc, track, t), speed: track.speed ?? 1 });
  }
  for (const asset of Object.values(doc.assets)) {
    if (asset.kind !== "audio") continue;
    const el = clips.audio(asset.id);
    if (!el) continue;
    const at = heard.get(asset.id);
    if (!playing || !at) {
      if (!el.paused) el.pause();
      continue;
    }
    setClipVolume(el, at.volume);
    el.playbackRate = rate * at.speed;
    if (el.paused || el.ended) {
      el.currentTime = at.time;
      void el.play().catch(() => {});
    } else if (Math.abs(el.currentTime - at.time) > DRIFT) {
      el.currentTime = at.time;
    }
  }
}

/** True when the video has any sound of its own: clips, sound effects or music. */
export function hasSound(doc: Doc): boolean {
  return Object.values(doc.assets).some((a) => a.kind === "video") || (doc.video?.sfx?.length ?? 0) > 0 || (doc.video?.audio?.length ?? 0) > 0;
}

/** The media elements of every clip and sound file in the document that is loaded. */
function mediaElements(doc: Doc, clips: ClipSource): HTMLMediaElement[] {
  const out: HTMLMediaElement[] = [];
  for (const asset of Object.values(doc.assets)) {
    const el = asset.kind === "video" ? clips.video(asset.id) : asset.kind === "audio" ? clips.audio?.(asset.id) : undefined;
    if (el) out.push(el);
  }
  return out;
}

/** Stops every clip and sound file in the document. */
export function pauseClips(doc: Doc, clips: ClipSource): void {
  for (const el of mediaElements(doc, clips)) el.pause();
}

/**
 * Resolves once every clip that was just asked to play is really playing (its first `play()` takes a
 * moment to make sound), or after `timeoutMs`, so a recording can start its clock in step with them.
 */
export function whenClipsPlaying(doc: Doc, clips: ClipSource, timeoutMs = 1500): Promise<void> {
  const waits: Promise<void>[] = [];
  for (const el of mediaElements(doc, clips)) {
    if (el.paused) continue;
    waits.push(new Promise((done) => el.addEventListener("playing", () => done(), { once: true })));
  }
  if (waits.length === 0) return Promise.resolve();
  return Promise.race([Promise.all(waits).then(() => {}), new Promise<void>((done) => setTimeout(done, timeoutMs))]);
}

/** `m:ss.t` for the timeline readout. */
export function formatTime(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths % 10}`;
}

/** The formats MediaRecorder is asked for, best first: MP4 plays everywhere, WebM is the fallback. */
const RECORDER_TYPES = [
  { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
  { mime: "video/mp4", ext: "mp4" },
  { mime: "video/webm;codecs=vp9", ext: "webm" },
  { mime: "video/webm;codecs=vp8", ext: "webm" },
  { mime: "video/webm", ext: "webm" },
] as const;

/** Formats that name a sound codec too, tried first when the video has sound. */
const RECORDER_TYPES_WITH_SOUND = [
  { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
] as const;

export type RecorderType = (typeof RECORDER_TYPES)[number] | (typeof RECORDER_TYPES_WITH_SOUND)[number];

/** The first format this browser can record, or null when it can't record video at all. */
export function pickRecorderType(isSupported: (mime: string) => boolean, sound = false): RecorderType | null {
  const types: readonly RecorderType[] = sound ? [...RECORDER_TYPES_WITH_SOUND, ...RECORDER_TYPES] : RECORDER_TYPES;
  return types.find((t) => isSupported(t.mime)) ?? null;
}

export interface RecordOptions {
  width: number;
  height: number;
  durationMs: number;
  type: RecorderType;
  fps?: number;
  /** Paints the frame at `t` ms onto the recording canvas. */
  paint(ctx: CanvasRenderingContext2D, t: number): void;
  /** Called every frame with the time reached, so the caller can sync clips and show progress. */
  onFrame?(t: number): void;
  /** Awaited after the first frame and before the clock starts, e.g. until the clips are playing. */
  ready?(): Promise<void>;
  sfxCues?: readonly SfxCue[];
  /** Record the sound of the clips and sound files that play (see clip-audio.ts). */
  clipSound?: boolean;
  signal?: AbortSignal;
}

/**
 * Records the video in real time: each animation frame paints the moment that has elapsed onto a
 * canvas that MediaRecorder captures. Nothing leaves the browser. Animation frames stop in a hidden
 * tab, so the tab has to stay visible while it records.
 */
export function recordVideo(o: RecordOptions): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: o.width, height: o.height });
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") {
      reject(new Error("This browser can't record video. Try a recent Chrome, Edge or Firefox."));
      return;
    }
    const fps = o.fps ?? 30;
    // Paint the first frame before capture starts, so the file doesn't open on a blank frame.
    o.onFrame?.(0);
    o.paint(ctx, 0);
    const stream = canvas.captureStream(fps);

    // Sound: clip audio and sound effects are mixed into one track on the shared AudioContext.
    let stopAudio: (() => void) | null = null;
    let sfxDest: MediaStreamAudioDestinationNode | null = null;
    const audioCtx = (o.sfxCues?.length ?? 0) > 0 || o.clipSound ? getSharedAudioContext() : null;
    if (audioCtx) {
      try {
        const dest = audioCtx.createMediaStreamDestination();
        sfxDest = dest;
        stopAudio = o.clipSound ? tapClipAudio(audioCtx, dest) : null;
        for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);
      } catch {
        // Record a silent video if this browser can't mix audio.
        sfxDest = null;
      }
    }
    const closeAudio = () => {
      stopAudio?.();
      stopAudio = null;
    };
    // Sound effects are scheduled against the audio clock once recording starts.
    const scheduleSfx = () => {
      if (!audioCtx || !sfxDest) return;
      const base = audioCtx.currentTime;
      for (const cue of o.sfxCues ?? []) {
        if (cue.timeMs >= 0 && cue.timeMs <= o.durationMs) playSfxPreset(audioCtx, cue.preset, cue.volume, base + cue.timeMs / 1000, sfxDest);
      }
    };

    const recorder = new MediaRecorder(stream, { mimeType: o.type.mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    let frame = 0;
    let aborted = false;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      closeAudio();
      if (aborted) reject(new DOMException("Export cancelled.", "AbortError"));
      else resolve(new Blob(chunks, { type: o.type.mime.split(";")[0] }));
    };
    recorder.onerror = () => {
      cancelAnimationFrame(frame);
      closeAudio();
      reject(new Error("Recording failed. Try again."));
    };
    o.signal?.addEventListener("abort", () => {
      aborted = true;
      cancelAnimationFrame(frame);
      closeAudio();
      if (recorder.state !== "inactive") recorder.stop();
      else {
        // Cancelled before the first frame: the recorder never started, so onstop won't run.
        stream.getTracks().forEach((track) => track.stop());
        reject(new DOMException("Export cancelled.", "AbortError"));
      }
    });

    let start = 0;
    const tick = (now: number) => {
      if (aborted) return;
      // The clock and the recorder both start on the first frame, so a late first frame (a busy or
      // backgrounded tab) can't add a blank lead-in to the file.
      if (!start) {
        start = now;
        recorder.start(1000);
        scheduleSfx();
      }
      const t = Math.min(now - start, o.durationMs);
      o.onFrame?.(t);
      o.paint(ctx, t);
      if (t >= o.durationMs) {
        // One more frame's worth of time so the last frame is captured, then stop.
        setTimeout(() => recorder.state !== "inactive" && recorder.stop(), 1000 / fps);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    void (o.ready?.() ?? Promise.resolve()).then(() => {
      if (!aborted) frame = requestAnimationFrame(tick);
    });
  });
}
