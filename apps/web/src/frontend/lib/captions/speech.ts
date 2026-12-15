import type { CaptionWord } from "@vash/schema";

/**
 * Finding speech in a video's sound before Whisper hears it, and cleaning up what Whisper says after.
 * Whisper makes words up when it's fed silence or music ("Thank you.", "[Music]", a word repeated forever),
 * so only the stretches that sound like speech are sent to it, each one levelled to the same loudness, and
 * words that land outside them are dropped. Audio is mono, `rate` samples a second; times are milliseconds.
 */

export const SPEECH_RATE = 16_000;

export interface SpeechRegion {
  startMs: number;
  endMs: number;
}

const FRAME_MS = 20;

/** Removes rumble and hum below about 100 Hz (wind, handling noise, mains hum) that would read as speech. */
export function highPass(samples: Float32Array, rate: number, cutoffHz = 100): Float32Array {
  const out = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const a = rc / (rc + 1 / rate);
  let prevIn = 0;
  let prevOut = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i]!;
    prevOut = a * (prevOut + x - prevIn);
    prevIn = x;
    out[i] = prevOut;
  }
  return out;
}

/** Loudness of each 20 ms frame, in dBFS. */
export function frameLevels(samples: Float32Array, rate: number): Float32Array {
  const size = Math.max(1, Math.round((rate * FRAME_MS) / 1000));
  const frames = Math.ceil(samples.length / size);
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const end = Math.min(samples.length, (f + 1) * size);
    for (let i = f * size; i < end; i++) sum += samples[i]! * samples[i]!;
    out[f] = 10 * Math.log10(sum / Math.max(1, end - f * size) + 1e-10);
  }
  return out;
}

const percentile = (values: Float32Array, p: number): number => {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))] ?? -100;
};

/**
 * The stretches that sound like speech: frames clearly louder than the background noise (which adapts to
 * each video), joined across short gaps between words, padded so first and last syllables aren't clipped,
 * with blips too short to be a word thrown away.
 */
export function detectSpeech(samples: Float32Array, rate: number): SpeechRegion[] {
  if (samples.length === 0) return [];
  const levels = frameLevels(highPass(samples, rate), rate);
  const floor = percentile(levels, 0.1);
  const loud = percentile(levels, 0.95);
  if (loud < -55) return []; // Too quiet to hold speech.
  const threshold = Math.max(-50, floor + Math.max(6, (loud - floor) * 0.3));

  const regions: SpeechRegion[] = [];
  let start = -1;
  let quiet = 0;
  const HANGOVER = 15; // frames (300 ms) of quiet before a stretch ends
  for (let f = 0; f <= levels.length; f++) {
    const voiced = f < levels.length && levels[f]! >= threshold;
    if (voiced) {
      if (start < 0) start = f;
      quiet = 0;
    } else if (start >= 0 && (++quiet > HANGOVER || f === levels.length)) {
      const end = f - quiet + 1;
      if ((end - start) * FRAME_MS >= 120) regions.push({ startMs: start * FRAME_MS, endMs: end * FRAME_MS });
      start = -1;
      quiet = 0;
    }
  }

  const total = (samples.length / rate) * 1000;
  const padded = regions.map((r) => ({ startMs: Math.max(0, r.startMs - 250), endMs: Math.min(total, r.endMs + 300) }));
  const merged: SpeechRegion[] = [];
  for (const r of padded) {
    const last = merged[merged.length - 1];
    if (last && r.startMs - last.endMs < 500) last.endMs = Math.max(last.endMs, r.endMs);
    else merged.push({ ...r });
  }
  return merged.map((r) => ({ startMs: Math.round(r.startMs), endMs: Math.round(r.endMs) }));
}

/**
 * Groups speech into pieces of at most `maxMs` for Whisper, which hears 30 seconds at a time: long speech
 * is cut at its quietest point near the limit rather than mid-word.
 */
export function speechChunks(regions: readonly SpeechRegion[], samples: Float32Array, rate: number, maxMs = 28_000): SpeechRegion[] {
  const out: SpeechRegion[] = [];
  const levels = frameLevels(samples, rate);
  for (const region of regions) {
    let from = region.startMs;
    while (region.endMs - from > maxMs) {
      // The quietest frame in the last quarter of the window.
      let best = from + maxMs;
      let bestLevel = Infinity;
      for (let t = from + maxMs * 0.75; t < from + maxMs; t += FRAME_MS) {
        const level = levels[Math.floor(t / FRAME_MS)] ?? Infinity;
        if (level < bestLevel) {
          bestLevel = level;
          best = t;
        }
      }
      out.push({ startMs: from, endMs: Math.round(best) });
      from = Math.round(best);
    }
    out.push({ startMs: from, endMs: region.endMs });
  }
  return out;
}

/** Copies one stretch and levels it to a steady loudness (about -20 dBFS), never clipping. */
export function levelled(samples: Float32Array, rate: number, region: SpeechRegion): Float32Array {
  const from = Math.floor((region.startMs / 1000) * rate);
  const to = Math.min(samples.length, Math.ceil((region.endMs / 1000) * rate));
  const piece = highPass(samples.subarray(from, to), rate, 80);
  let sum = 0;
  let peak = 0;
  for (const s of piece) {
    sum += s * s;
    peak = Math.max(peak, Math.abs(s));
  }
  const rms = Math.sqrt(sum / Math.max(1, piece.length));
  if (rms < 1e-5 || peak === 0) return piece;
  const gain = Math.min(0.1 / rms, 0.98 / peak, 30);
  for (let i = 0; i < piece.length; i++) piece[i] = piece[i]! * gain;
  return piece;
}

/** Things Whisper writes for sounds that aren't words: [Music], (laughs), ♪, *applause*. */
const NOT_SPEECH = /^[\s"'“”]*(?:[[(*♪♫#].*|.*[\])*♪♫])[\s"'“”.,!?]*$/;
/** Lines Whisper is known to invent for near-silence, dropped when they are all a short stretch says. */
const PHANTOMS = new Set([
  "thank you",
  "thank you.",
  "thanks for watching",
  "thanks for watching!",
  "thank you for watching",
  "thank you for watching.",
  "please subscribe",
  "subscribe",
  "you",
  "bye",
  "bye.",
  ".",
]);

const normal = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Cleans the words Whisper heard in one stretch of speech (times already moved onto the video's clock):
 * drops sound labels, invented sign-offs and runaway repeats, keeps each word inside the stretch, and
 * makes the times run forward.
 */
export function cleanWords(words: readonly CaptionWord[], region: SpeechRegion): CaptionWord[] {
  const kept = words.map((w) => ({ ...w, text: w.text.trim() })).filter((w) => w.text && !NOT_SPEECH.test(w.text));
  const said = normal(kept.map((w) => w.text).join(" "));
  if (PHANTOMS.has(said) && region.endMs - region.startMs < 2500) return [];

  const out: CaptionWord[] = [];
  let repeats = 0;
  for (const w of kept) {
    const prev = out[out.length - 1];
    if (prev && normal(prev.text).replace(/[^\p{L}\p{N}]/gu, "") === normal(w.text).replace(/[^\p{L}\p{N}]/gu, "")) {
      if (++repeats >= 2) continue; // "the the" can be real; "the the the the" is Whisper looping.
    } else repeats = 0;
    const start = Math.max(region.startMs, prev ? prev.startMs : region.startMs, Math.min(Math.round(w.startMs), region.endMs - 1));
    const end = Math.max(start + 1, Math.min(region.endMs, Math.round(w.endMs)));
    out.push({ text: w.text, startMs: start, endMs: end });
  }
  return out;
}
