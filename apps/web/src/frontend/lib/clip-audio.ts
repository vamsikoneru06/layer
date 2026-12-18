import { getSharedAudioContext } from "./sfx-synth";

/**
 * Clip sound and music run through the shared AudioContext: each clip's video element (or each sound
 * file's audio element) feeds its own gain, and every gain feeds one bus that goes to the speakers. An export taps the same bus, so the file
 * gets what you hear. A media element can only be connected once, so the nodes are kept per element.
 */
const gains = new WeakMap<HTMLMediaElement, GainNode>();
let bus: GainNode | null = null;
/** Between the bus and the speakers, so muting the preview leaves an export's recording untouched. */
let speakers: GainNode | null = null;
let muted = false;

function clipBus(ctx: AudioContext): GainNode {
  if (!bus || bus.context !== ctx) {
    bus = ctx.createGain();
    speakers = ctx.createGain();
    speakers.gain.value = muted ? 0 : 1;
    bus.connect(speakers).connect(ctx.destination);
  }
  return bus;
}

/** Silences (or restores) clip sound and music in the speakers. Exports still record it. */
export function setPreviewMuted(value: boolean): void {
  muted = value;
  if (speakers) speakers.gain.value = value ? 0 : 1;
}

export const isPreviewMuted = (): boolean => muted;

/** Sets how loud a playing clip or sound file is (0 to 1). Does nothing where Web Audio isn't available. */
export function setClipVolume(el: HTMLMediaElement, volume: number): void {
  const v = Math.min(1, Math.max(0, volume));
  let gain = gains.get(el);
  if (!gain) {
    // Silent clips need no audio graph, and the element stays muted.
    if (v === 0) return;
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaElementSource(el);
      gain = ctx.createGain();
      source.connect(gain).connect(clipBus(ctx));
      gains.set(el, gain);
    } catch {
      return;
    }
  }
  gain.gain.value = v;
  el.muted = false;
}

/** Sends all clip sound into `into` as well as the speakers. Returns a function that stops it. */
export function tapClipAudio(ctx: AudioContext, into: AudioNode): () => void {
  if (!bus || bus.context !== ctx) bus = clipBus(ctx);
  const b = bus;
  b.connect(into);
  return () => {
    try {
      b.disconnect(into);
    } catch {
      // Already disconnected.
    }
  };
}
