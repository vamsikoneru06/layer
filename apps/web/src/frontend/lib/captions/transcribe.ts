import { clipHeld, clipSettings, clipTimeFor, clipVolume, sceneClipFrames, sceneStarts, timelineDuration } from "@vash/engine";
import type { CaptionWord, Doc } from "@vash/schema";
import { cleanWords, detectSpeech, levelled, speechChunks, SPEECH_RATE, type SpeechRegion } from "./speech";

/**
 * Auto captions: the sound of every clip, laid out as the video plays it (trimmed, sped up, looped, at its
 * volume), is searched for speech; each stretch of speech is levelled and sent to Whisper in a worker; the
 * words that come back are cleaned and moved onto the video's clock. Nothing leaves the browser.
 */

/** A clip's sound as mono samples at 16 kHz, or null when it has none. */
export type ClipAudio = (assetId: string) => Promise<Float32Array | null>;

/** Decodes a clip file's sound, resampled to 16 kHz mono. Null for a clip without a sound track. */
export async function decodeClipAudio(blob: Blob): Promise<Float32Array | null> {
  try {
    const ctx = new OfflineAudioContext(1, 1, SPEECH_RATE);
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    if (buffer.numberOfChannels === 0 || buffer.length === 0) return null;
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] = mono[i]! + data[i]! / buffer.numberOfChannels;
    }
    return mono;
  } catch {
    return null;
  }
}

/**
 * The video's speech track: every scene's clips mixed as they play in it. A clip shown by two frames of
 * one scene is heard once, with the first frame's settings (as in playback). Null when no clip has sound.
 */
export async function videoSoundtrack(doc: Doc, audio: ClipAudio): Promise<Float32Array | null> {
  const video = doc.video;
  if (!video) return null;
  const out = new Float32Array(Math.ceil((timelineDuration(video) / 1000) * SPEECH_RATE));
  const starts = sceneStarts(video);
  const perMs = SPEECH_RATE / 1000;
  let heard = false;
  for (let i = 0; i < video.scenes.length; i++) {
    const seen = new Set<string>();
    for (const { frameId, assetId } of sceneClipFrames(doc, i)) {
      if (seen.has(assetId)) continue;
      seen.add(assetId);
      const settings = clipSettings(doc, frameId);
      const volume = clipVolume(settings);
      if (volume <= 0) continue;
      const pcm = await audio(assetId);
      if (!pcm || pcm.length === 0) continue;
      heard = true;
      // Loop and hold go by the clip's own length, as in playback: a sound track a little shorter than the
      // picture leaves a moment of silence, it doesn't make the clip loop early.
      const asset = doc.assets[assetId];
      const clipMs = asset?.kind === "video" && asset.durationMs ? asset.durationMs : pcm.length / perMs;
      const from = Math.round(starts[i]! * perMs);
      const to = Math.min(out.length, Math.round((starts[i]! + video.scenes[i]!.durationMs) * perMs));
      for (let n = from; n < to; n++) {
        const local = (n - from) / perMs;
        if (clipHeld(settings, local, clipMs)) break;
        const at = Math.floor(clipTimeFor(settings, local, clipMs) * SPEECH_RATE);
        out[n] = out[n]! + (pcm[at] ?? 0) * volume;
      }
    }
  }
  return heard ? out : null;
}

export interface TranscribeProgress {
  /** "download": fetching the model (first time only); "listen": recognising speech. */
  phase: "download" | "listen";
  /** 0 to 1. */
  done: number;
}

export interface TranscribeOptions {
  /** Whisper language code ("en", "hi", "te"...), or null to detect it. */
  language: string | null;
  onProgress?: (p: TranscribeProgress) => void;
  signal?: AbortSignal;
}

export type WorkerReply =
  | { type: "download"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "words"; id: number; words: CaptionWord[] }
  | { type: "error"; id: number; message: string };

/** What talks to Whisper: the real worker in the browser, a stand-in in tests. */
export interface Recogniser {
  load(onDownload: (done: number) => void): Promise<void>;
  words(audio: Float32Array, language: string | null): Promise<CaptionWord[]>;
  close(): void;
}

/** Whisper in a web worker. The model stays loaded until `close`, which also ends any call still waiting. */
export function whisperWorker(): Recogniser {
  const worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module", name: "captions" });
  let next = 0;
  const waiting = new Map<number, { resolve: (w: CaptionWord[]) => void; reject: (e: Error) => void }>();
  let onDownload: (done: number) => void = () => {};
  let ready: { resolve: () => void; reject: (e: Error) => void } | null = null;
  worker.onmessage = (e: MessageEvent<WorkerReply>) => {
    const msg = e.data;
    if (msg.type === "download") onDownload(msg.total > 0 ? msg.loaded / msg.total : 0);
    else if (msg.type === "ready") ready?.resolve();
    else if (msg.type === "words") {
      waiting.get(msg.id)?.resolve(msg.words);
      waiting.delete(msg.id);
    } else {
      const err = new Error(msg.message);
      if (msg.id < 0) ready?.reject(err);
      waiting.get(msg.id)?.reject(err);
      waiting.delete(msg.id);
    }
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || "The speech model stopped.");
    ready?.reject(err);
    for (const w of waiting.values()) w.reject(err);
    waiting.clear();
  };
  return {
    load(progress) {
      onDownload = progress;
      return new Promise((resolve, reject) => {
        ready = { resolve, reject };
        worker.postMessage({ type: "load" });
      });
    },
    words(audio, language) {
      const id = next++;
      return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        worker.postMessage({ type: "transcribe", id, audio, language }, [audio.buffer]);
      });
    },
    close() {
      worker.terminate();
      const err = abortError();
      ready?.reject(err);
      for (const w of waiting.values()) w.reject(err);
      waiting.clear();
    },
  };
}

const abortError = () => new DOMException("Captions cancelled.", "AbortError");

/**
 * Recognises the speech in `soundtrack` (16 kHz mono, on the video's clock) and returns its words, timed in
 * video milliseconds. Only stretches that sound like speech are sent to Whisper.
 */
export async function transcribe(soundtrack: Float32Array, recogniser: Recogniser, o: TranscribeOptions): Promise<CaptionWord[]> {
  const regions = speechChunks(detectSpeech(soundtrack, SPEECH_RATE), soundtrack, SPEECH_RATE);
  if (regions.length === 0) return [];
  o.onProgress?.({ phase: "download", done: 0 });
  await recogniser.load((done) => o.onProgress?.({ phase: "download", done }));
  if (o.signal?.aborted) throw abortError();
  const total = regions.reduce((sum, r) => sum + (r.endMs - r.startMs), 0);
  let heard = 0;
  const words: CaptionWord[] = [];
  o.onProgress?.({ phase: "listen", done: 0 });
  for (const region of regions) {
    if (o.signal?.aborted) throw abortError();
    const got = await recogniser.words(levelled(soundtrack, SPEECH_RATE, region), o.language);
    words.push(...cleanWords(onVideoClock(got, region), region));
    heard += region.endMs - region.startMs;
    o.onProgress?.({ phase: "listen", done: heard / total });
  }
  return words;
}

/** Whisper times a stretch from its own start; the video's clock starts at the stretch's start. */
const onVideoClock = (words: readonly CaptionWord[], region: SpeechRegion): CaptionWord[] =>
  words.map((w) => ({ text: w.text, startMs: w.startMs + region.startMs, endMs: w.endMs + region.startMs }));

/**
 * Languages offered in the panel (Whisper codes): ones the self-hosted fonts can draw. Detection still
 * hears any language Whisper knows.
 */
export const CAPTION_LANGUAGES: readonly { code: string | null; label: string }[] = [
  { code: null, label: "Detect automatically" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "te", label: "Telugu" },
  { code: "mr", label: "Marathi" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "id", label: "Indonesian" },
];

/** A font that can draw the words' script, when the words aren't in Latin letters. */
export function scriptFamily(words: readonly CaptionWord[]): string | null {
  const text = words.map((w) => w.text).join(" ");
  if (/[\u0C00-\u0C7F]/.test(text)) return "Noto Sans Telugu";
  if (/[\u0900-\u097F]/.test(text)) return "Noto Sans Devanagari";
  return null;
}
