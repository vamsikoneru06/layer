import type { SfxPresetId } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { SFX_CATALOG, playSfxPreset, sfxPresetMeta } from "./sfx-synth";

const EXPECTED_PRESETS: readonly SfxPresetId[] = [
  "whoosh",
  "pop",
  "click",
  "shutter",
  "chime",
  "ding",
  "riser",
  "impact",
  "bass-drop",
  "swipe",
  "sparkle",
  "glitch-zap",
  "typewriter",
  "notify",
  "swoosh-out",
  "drum-hit",
  "heartbeat",
  "coin",
  "camera-flash",
  "error",
  "level-up",
  "tick-tock",
];

describe("sfx-synth catalog", () => {
  it("covers all 22 synthesized SFX presets with metadata", () => {
    expect(SFX_CATALOG.map((s) => s.id).sort()).toEqual([...EXPECTED_PRESETS].sort());
    for (const id of EXPECTED_PRESETS) {
      const meta = sfxPresetMeta(id);
      expect(meta?.label.length).toBeGreaterThan(0);
      expect(meta?.durationMs).toBeGreaterThan(0);
    }
  });

  it("makes sound for every preset", () => {
    const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
    let sources = 0;
    const node = () => ({ connect: (n: unknown) => n, gain: param(), frequency: param(), Q: param(), type: "" });
    const source = () => {
      sources++;
      return { ...node(), buffer: null, start() {}, stop() {} };
    };
    const ctx = {
      currentTime: 0,
      sampleRate: 8000,
      destination: node(),
      createGain: node,
      createBiquadFilter: node,
      createOscillator: source,
      createBufferSource: source,
      createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    } as unknown as BaseAudioContext;
    for (const id of EXPECTED_PRESETS) {
      const before = sources;
      playSfxPreset(ctx, id, 0.8);
      expect(sources, id).toBeGreaterThan(before);
    }
  });
});
