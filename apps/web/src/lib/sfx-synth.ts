import type { SfxPresetId } from "@vash/schema";

export type SfxCategory = "Transitions" | "Pops" | "Impacts" | "Accents";

export interface SfxPresetMeta {
  id: SfxPresetId;
  label: string;
  category: SfxCategory;
  durationMs: number;
  description: string;
}

export const SFX_CATALOG: readonly SfxPresetMeta[] = [
  { id: "whoosh", label: "Whoosh", category: "Transitions", durationMs: 360, description: "A soft rush of air, for a scene coming in" },
  { id: "swoosh-out", label: "Swoosh out", category: "Transitions", durationMs: 320, description: "A falling rush of air, for a scene leaving" },
  { id: "swipe", label: "Swipe", category: "Transitions", durationMs: 220, description: "A quick flick" },
  { id: "riser", label: "Riser", category: "Transitions", durationMs: 900, description: "A sound that builds up" },
  { id: "pop", label: "Pop", category: "Pops", durationMs: 120, description: "A short bubble pop" },
  { id: "click", label: "UI click", category: "Pops", durationMs: 70, description: "A button click" },
  { id: "typewriter", label: "Type key", category: "Pops", durationMs: 65, description: "One typewriter key" },
  { id: "shutter", label: "Shutter", category: "Pops", durationMs: 150, description: "A camera shutter" },
  { id: "impact", label: "Impact", category: "Impacts", durationMs: 420, description: "A deep hit" },
  { id: "bass-drop", label: "Bass drop", category: "Impacts", durationMs: 650, description: "A low tone that falls" },
  { id: "drum-hit", label: "Kick hit", category: "Impacts", durationMs: 260, description: "A kick drum" },
  { id: "glitch-zap", label: "Glitch zap", category: "Impacts", durationMs: 190, description: "A short electronic buzz" },
  { id: "chime", label: "Chime", category: "Accents", durationMs: 550, description: "Two bell notes" },
  { id: "ding", label: "Ding", category: "Accents", durationMs: 450, description: "A bright single ding" },
  { id: "sparkle", label: "Sparkle", category: "Accents", durationMs: 460, description: "Rising bell notes" },
  { id: "notify", label: "Notify", category: "Accents", durationMs: 340, description: "Two soft beeps" },
  { id: "camera-flash", label: "Camera flash", category: "Pops", durationMs: 420, description: "A flash charging up and firing" },
  { id: "heartbeat", label: "Heartbeat", category: "Impacts", durationMs: 620, description: "Two low thumps, like a heartbeat" },
  { id: "coin", label: "Coin", category: "Accents", durationMs: 360, description: "A bright two-note pickup, for a price or a reward" },
  { id: "level-up", label: "Level up", category: "Accents", durationMs: 520, description: "Four notes climbing, for a win or a reveal" },
  { id: "error", label: "Wrong answer", category: "Accents", durationMs: 380, description: "Two low buzzes, for a mistake or a myth" },
  { id: "tick-tock", label: "Tick tock", category: "Pops", durationMs: 560, description: "A clock tick and tock, for a countdown" },
] as const;

export const sfxPresetMeta = (id: SfxPresetId): SfxPresetMeta | undefined => SFX_CATALOG.find((s) => s.id === id);

let sharedCtx: AudioContext | null = null;

/** Shared lazy AudioContext for live editor auditions & timeline playback preview. */
export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === "closed") sharedCtx = new Ctor();
  if (sharedCtx.state === "suspended") void sharedCtx.resume().catch(() => {});
  return sharedCtx;
}

function noiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  // Deterministic soft LFSR-style noise so identical previews never glitch.
  let s = 0x1234567;
  for (let i = 0; i < len; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    ch[i] = (s / 2147483648 - 1) * 0.9;
  }
  return buf;
}

/**
 * Synthesizes a procedural SFX preset on `ctx` starting at `when` (default `ctx.currentTime`),
 * routed to `destination` (default `ctx.destination`). Zero external audio files required.
 */
export function playSfxPreset(
  ctx: BaseAudioContext,
  preset: SfxPresetId,
  volume = 0.8,
  when = ctx.currentTime,
  destination: AudioNode = ctx.destination,
): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0) return;

  const master = ctx.createGain();
  master.gain.setValueAtTime(v, when);
  master.connect(destination);

  const playTone = (type: OscillatorType, startHz: number, endHz: number, dur: number, amp = 0.5, startAt = when) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startHz), startAt);
    if (endHz !== startHz) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), startAt + dur);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(amp, startAt + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(g).connect(master);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.02);
  };

  const playFilteredNoise = (filterType: BiquadFilterType, startHz: number, endHz: number, q: number, dur: number, amp = 0.45, startAt = when) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, dur + 0.04);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startAt);
    filter.frequency.setValueAtTime(Math.max(40, startHz), startAt);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), startAt + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(amp, startAt + Math.min(0.04, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(startAt);
    src.stop(startAt + dur + 0.03);
  };

  switch (preset) {
    case "whoosh":
      playFilteredNoise("bandpass", 240, 2600, 2.2, 0.36, 0.65);
      return;
    case "swoosh-out":
      playFilteredNoise("bandpass", 2400, 200, 2.0, 0.32, 0.6);
      return;
    case "swipe":
      playFilteredNoise("highpass", 1200, 4800, 1.4, 0.2, 0.45);
      playTone("sine", 320, 900, 0.14, 0.22);
      return;
    case "riser":
      playFilteredNoise("bandpass", 180, 4200, 3.2, 0.9, 0.55);
      playTone("sawtooth", 110, 880, 0.9, 0.16);
      return;
    case "pop":
      playTone("sine", 240, 720, 0.09, 0.55);
      return;
    case "click":
      playTone("triangle", 1400, 360, 0.045, 0.5);
      return;
    case "typewriter":
      playFilteredNoise("bandpass", 2200, 1400, 3, 0.04, 0.45);
      playTone("square", 950, 280, 0.035, 0.18);
      return;
    case "shutter":
      playFilteredNoise("highpass", 1600, 900, 1.2, 0.05, 0.5);
      playFilteredNoise("highpass", 2200, 1100, 1.5, 0.055, 0.45, when + 0.065);
      return;
    case "impact":
      playTone("sine", 140, 36, 0.4, 0.78);
      playFilteredNoise("lowpass", 1800, 180, 1.0, 0.35, 0.5);
      return;
    case "bass-drop":
      playTone("sine", 110, 28, 0.65, 0.85);
      playTone("triangle", 220, 55, 0.35, 0.28);
      return;
    case "drum-hit":
      playTone("sine", 165, 48, 0.22, 0.8);
      return;
    case "glitch-zap":
      playTone("sawtooth", 960, 180, 0.08, 0.3);
      playTone("square", 220, 1480, 0.09, 0.22, when + 0.055);
      playFilteredNoise("bandpass", 3200, 900, 4, 0.06, 0.3, when + 0.09);
      return;
    case "chime":
      playTone("sine", 784, 784, 0.4, 0.32);
      playTone("sine", 1046.5, 1046.5, 0.5, 0.3, when + 0.09);
      return;
    case "ding":
      playTone("sine", 1318.5, 1318.5, 0.44, 0.4);
      playTone("sine", 2637, 2637, 0.26, 0.12);
      return;
    case "sparkle":
      [1046.5, 1318.5, 1567.98, 2093].forEach((hz, i) => playTone("sine", hz, hz * 1.01, 0.22, 0.22, when + i * 0.06));
      return;
    case "notify":
      playTone("sine", 587.3, 587.3, 0.16, 0.35);
      playTone("sine", 880, 880, 0.28, 0.35, when + 0.1);
      return;
    case "camera-flash":
      playTone("sine", 900, 5200, 0.3, 0.08);
      playFilteredNoise("highpass", 2400, 1200, 1.2, 0.08, 0.5, when + 0.3);
      return;
    case "heartbeat":
      playTone("sine", 70, 42, 0.16, 0.85);
      playTone("sine", 62, 38, 0.2, 0.7, when + 0.26);
      return;
    case "coin":
      playTone("square", 987.8, 987.8, 0.08, 0.16);
      playTone("square", 1318.5, 1318.5, 0.28, 0.16, when + 0.075);
      return;
    case "level-up":
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => playTone("triangle", hz, hz, i === 3 ? 0.28 : 0.1, 0.3, when + i * 0.08));
      return;
    case "error":
      playTone("sawtooth", 196, 185, 0.14, 0.22);
      playTone("sawtooth", 147, 139, 0.22, 0.22, when + 0.16);
      return;
    case "tick-tock":
      playTone("triangle", 2100, 1500, 0.03, 0.42);
      playFilteredNoise("bandpass", 3000, 2600, 6, 0.025, 0.3);
      playTone("triangle", 1500, 1100, 0.035, 0.42, when + 0.5);
      playFilteredNoise("bandpass", 2200, 1900, 6, 0.03, 0.3, when + 0.5);
      return;
  }
}
