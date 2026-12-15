import { createEmptyDoc, defaultFilters, emptyScene, type CaptionWord, type Doc, type FrameNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { SPEECH_RATE } from "./speech";
import { scriptFamily, transcribe, videoSoundtrack, type Recogniser } from "./transcribe";

const frame = (id: string, assetId: string): FrameNode => ({
  id,
  type: "frame",
  name: id,
  transform: { x: 540, y: 960, rotation: 0, scaleX: 1, scaleY: 1 },
  width: 1080,
  height: 1920,
  opacity: 1,
  visible: true,
  lock: "free",
  shape: { kind: "rect", cornerRadius: 0 },
  content: { assetId, offsetX: 0, offsetY: 0, scale: 1 },
  filters: defaultFilters(),
  placeholder: false,
});

/** Two 1 s scenes: scene 1 (being edited) holds clip a; scene 2 holds clip b, trimmed and at half volume. */
function twoClips(): Doc {
  const doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
  return {
    ...doc,
    root: ["fa"],
    nodes: { fa: frame("fa", "a"), fb: frame("fb", "b") },
    assets: {
      a: { id: "a", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 2000 },
      b: { id: "b", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 2000 },
    },
    video: {
      current: 0,
      scenes: [
        { ...emptyScene("s1", "One", 1000), background: null },
        { ...emptyScene("s2", "Two", 1000), root: ["fb"] },
      ],
      layers: { fb: { animation: null, clip: { trimStartMs: 500, trimEndMs: null, speed: 1, loop: false, volume: 0.5 } } },
    },
  };
}

/** A clip whose every sample is its own time in seconds, so the mix shows which moment plays where. */
const ramp = (seconds: number) => Float32Array.from({ length: seconds * SPEECH_RATE }, (_, i) => i / SPEECH_RATE);

describe("the video's soundtrack", () => {
  it("lays each clip where it plays: trimmed, at its volume, and silent once a clip without loop runs out", async () => {
    const track = (await videoSoundtrack(twoClips(), async () => ramp(2)))!;
    expect(track.length).toBe(2 * SPEECH_RATE);
    expect(track[SPEECH_RATE / 2]).toBeCloseTo(0.5, 3); // scene 1, 0.5 s into clip a
    expect(track[SPEECH_RATE]).toBeCloseTo(0.5 * 0.5, 3); // scene 2 starts at b's trim (0.5 s), at half volume
    expect(track[SPEECH_RATE + SPEECH_RATE / 2 - 1]).toBeCloseTo(0.5 * 1, 2);
  });

  it("loops a clip at its own length, not at the end of a shorter sound track", async () => {
    // Clip a lasts 2 s but its sound only 1.5 s; a 3 s scene shows the loop.
    const doc = twoClips();
    doc.video!.scenes[0] = { ...doc.video!.scenes[0]!, durationMs: 3000 };
    doc.video!.layers.fa = { animation: null, clip: { trimStartMs: 0, trimEndMs: null, speed: 1, loop: true, volume: 1 } };
    const track = (await videoSoundtrack(doc, async (id) => (id === "a" ? ramp(2).slice(0, 1.5 * SPEECH_RATE) : null)))!;
    expect(track[Math.round(1.2 * SPEECH_RATE)]).toBeCloseTo(1.2, 2); // still in the sound
    expect(track[Math.round(1.7 * SPEECH_RATE)]).toBe(0); // past the sound, before the 2 s loop: silence
    expect(track[Math.round(2.5 * SPEECH_RATE)]).toBeCloseTo(0.5, 2); // looped at 2 s
  });

  it("is null when no clip has sound, and skips muted clips", async () => {
    expect(await videoSoundtrack(twoClips(), async () => null)).toBeNull();
    const doc = twoClips();
    doc.video!.layers.fa = { animation: null, clip: { trimStartMs: 0, trimEndMs: null, speed: 1, loop: true, volume: 0 } };
    const asked: string[] = [];
    await videoSoundtrack(doc, async (id) => (asked.push(id), ramp(2)));
    expect(asked).toEqual(["b"]);
  });
});

describe("transcribing", () => {
  /** One second of near-silence, one of "speech", one of near-silence. */
  function speechInTheMiddle(): Float32Array {
    const out = new Float32Array(3 * SPEECH_RATE);
    for (let i = 0; i < out.length; i++) {
      const t = i / SPEECH_RATE;
      out[i] = (t >= 1 && t < 2 ? 0.2 * Math.sin(2 * Math.PI * 220 * t) : 0) + 0.002 * Math.sin(i * 12.9898);
    }
    return out;
  }

  function fake(reply: CaptionWord[]): Recogniser & { heard: number[] } {
    const heard: number[] = [];
    return {
      heard,
      load: async (progress) => progress(1),
      words: async (audio) => (heard.push(audio.length / SPEECH_RATE), reply),
      close: () => {},
    };
  }

  it("sends Whisper only the speech and moves its words onto the video clock", async () => {
    const r = fake([
      { text: " Hello", startMs: 260, endMs: 600 },
      { text: " [Music]", startMs: 600, endMs: 700 },
      { text: " world.", startMs: 700, endMs: 1100 },
    ]);
    const progress: string[] = [];
    const words = await transcribe(speechInTheMiddle(), r, { language: "en", onProgress: (p) => progress.push(`${p.phase}:${p.done.toFixed(1)}`) });
    expect(r.heard).toHaveLength(1);
    expect(r.heard[0]).toBeGreaterThan(1);
    expect(r.heard[0]).toBeLessThan(1.8);
    expect(words.map((w) => w.text)).toEqual(["Hello", "world."]);
    expect(words[0]!.startMs).toBeGreaterThanOrEqual(1000);
    expect(progress.at(-1)).toBe("listen:1.0");
  });

  it("skips the model entirely when there's no speech", async () => {
    const r = fake([]);
    expect(await transcribe(new Float32Array(SPEECH_RATE), r, { language: null })).toEqual([]);
    expect(r.heard).toEqual([]);
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(transcribe(speechInTheMiddle(), fake([]), { language: null, signal: controller.signal })).rejects.toThrow("cancelled");
  });
});

describe("script fonts", () => {
  const w = (text: string) => [{ text, startMs: 0, endMs: 100 }];
  it("picks a Noto face for Telugu and Devanagari, and nothing for Latin text", () => {
    expect(scriptFamily(w("నమస్కారం"))).toBe("Noto Sans Telugu");
    expect(scriptFamily(w("नमस्ते"))).toBe("Noto Sans Devanagari");
    expect(scriptFamily(w("Hello"))).toBeNull();
  });
});
