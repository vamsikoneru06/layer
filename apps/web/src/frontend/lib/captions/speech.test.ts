import { describe, expect, it } from "vitest";
import { cleanWords, detectSpeech, levelled, speechChunks, SPEECH_RATE } from "./speech";

const RATE = SPEECH_RATE;

/** Quiet room noise with voice-like bursts (a 220 Hz tone with a syllable rhythm) at the given times. */
function recording(totalMs: number, bursts: [number, number][], opts: { noise?: number; voice?: number; hum?: number } = {}): Float32Array {
  const out = new Float32Array(Math.round((totalMs / 1000) * RATE));
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    let s = rand() * (opts.noise ?? 0.003) + Math.sin(2 * Math.PI * 50 * t) * (opts.hum ?? 0);
    for (const [a, b] of bursts) {
      if (t * 1000 >= a && t * 1000 < b) s += Math.sin(2 * Math.PI * 220 * t) * (opts.voice ?? 0.2) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t));
    }
    out[i] = s;
  }
  return out;
}

describe("finding speech", () => {
  it("finds each stretch of speech, padded, and nothing in the quiet", () => {
    const regions = detectSpeech(recording(6000, [[1000, 2200], [4000, 5000]]), RATE);
    expect(regions).toHaveLength(2);
    expect(regions[0]!.startMs).toBeGreaterThanOrEqual(600);
    expect(regions[0]!.startMs).toBeLessThanOrEqual(1000);
    expect(regions[0]!.endMs).toBeGreaterThanOrEqual(2200);
    expect(regions[0]!.endMs).toBeLessThanOrEqual(2700);
    expect(regions[1]!.startMs).toBeLessThanOrEqual(4000);
  });

  it("joins words separated by short gaps into one stretch", () => {
    const regions = detectSpeech(recording(4000, [[500, 900], [1100, 1500], [1700, 2400]]), RATE);
    expect(regions).toHaveLength(1);
  });

  it("finds quiet speakers too: the threshold follows the room's own noise", () => {
    const regions = detectSpeech(recording(4000, [[1000, 2500]], { voice: 0.02, noise: 0.0008 }), RATE);
    expect(regions).toHaveLength(1);
  });

  it("ignores mains hum and silence", () => {
    expect(detectSpeech(recording(3000, [], { hum: 0.2 }), RATE)).toEqual([]);
    expect(detectSpeech(new Float32Array(RATE * 2), RATE)).toEqual([]);
    expect(detectSpeech(new Float32Array(0), RATE)).toEqual([]);
  });

  it("cuts long speech into pieces Whisper can hear, at a quiet moment", () => {
    const audio = recording(70_000, [[0, 30_000], [30_400, 70_000]]);
    const chunks = speechChunks([{ startMs: 0, endMs: 70_000 }], audio, RATE);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const c of chunks) expect(c.endMs - c.startMs).toBeLessThanOrEqual(28_000);
    expect(chunks[0]!.endMs).toBeGreaterThanOrEqual(21_000);
    expect(chunks.at(-1)!.endMs).toBe(70_000);
  });

  it("levels a quiet stretch up without clipping", () => {
    const audio = recording(2000, [[0, 2000]], { voice: 0.01, noise: 0 });
    const out = levelled(audio, RATE, { startMs: 500, endMs: 1500 });
    expect(out.length).toBe(RATE);
    const peak = out.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThanOrEqual(0.98);
  });
});

describe("cleaning what Whisper heard", () => {
  const region = { startMs: 1000, endMs: 4000 };
  const w = (text: string, startMs: number, endMs = startMs + 200) => ({ text, startMs, endMs });

  it("drops sound labels", () => {
    const out = cleanWords([w("[Music]", 1000), w("hello", 1300), w("(laughs)", 1600), w("♪", 1800), w("world", 2000)], region);
    expect(out.map((x) => x.text)).toEqual(["hello", "world"]);
  });

  it("drops an invented sign-off on a short stretch, but keeps it inside real speech", () => {
    expect(cleanWords([w("Thank", 1000), w("you.", 1200)], { startMs: 1000, endMs: 2000 })).toEqual([]);
    expect(cleanWords([w("Thank", 1000), w("you.", 1200)], { startMs: 1000, endMs: 5000 })).toHaveLength(2);
    expect(cleanWords([w("Thank", 1000), w("you", 1200), w("all", 1400)], { startMs: 1000, endMs: 2000 })).toHaveLength(3);
  });

  it("stops runaway repeats but keeps a natural double", () => {
    const out = cleanWords([w("the", 1000), w("the", 1200), w("the", 1400), w("the,", 1600), w("end", 1800)], region);
    expect(out.map((x) => x.text)).toEqual(["the", "the", "end"]);
  });

  it("keeps times inside the stretch and running forward", () => {
    const out = cleanWords([w("early", 200, 900), w("ok", 1500, 1400), w("back", 1300), w("late", 3900, 5000)], region);
    expect(out[0]).toMatchObject({ startMs: 1000 });
    expect(out[1]!.endMs).toBeGreaterThan(out[1]!.startMs);
    expect(out[2]!.startMs).toBeGreaterThanOrEqual(out[1]!.startMs);
    expect(out[3]!.endMs).toBeLessThanOrEqual(4000);
  });
});
