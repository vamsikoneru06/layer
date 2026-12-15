import { addAudioTrack, addScene, goToScene, applyCommand, clipSettings, sceneClipFrames, setClipSettings, updateAudioTrack, type Command } from "@vash/engine";
import { createEmptyDoc, defaultFilters, type Doc, type FrameNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { formatTime, hasSound, pauseClips, pickRecorderType, syncClips, whenClipsPlaying } from "./video-playback";

const run = (doc: Doc, cmd: Command | null) => applyCommand(doc, cmd!).doc;

const clipFrame = (id: string, assetId: string): FrameNode => ({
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

/** Scene 1 (3 s) plays clip "a"; scene 2 (3 s) plays clip "b", which is 2 s long. */
function twoClips(): Doc {
  let doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
  doc = run(doc, { type: "asset", id: "a", ref: { id: "a", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 5000 } });
  doc = run(doc, { type: "asset", id: "b", ref: { id: "b", kind: "video", mime: "video/mp4", width: 1080, height: 1920, durationMs: 2000 } });
  doc = run(doc, { type: "insert", nodes: [clipFrame("fa", "a")], parent: null, index: 0 });
  doc = run(doc, addScene(doc, "s2"));
  doc = run(doc, { type: "insert", nodes: [clipFrame("fb", "b")], parent: null, index: 0 });
  return run(doc, goToScene(doc, 0));
}

function fakeVideo(durationS: number) {
  return {
    paused: true,
    ended: false,
    currentTime: 0,
    duration: durationS,
    playbackRate: 1,
    plays: 0,
    pause() {
      this.paused = true;
    },
    play() {
      this.paused = false;
      this.plays++;
      return Promise.resolve();
    },
  };
}

describe("syncClips", () => {
  it("plays the clips of the scene on screen from the right place and pauses the rest", () => {
    const doc = twoClips();
    const els = { a: fakeVideo(5), b: fakeVideo(2) };
    const source = { video: (id: string) => els[id as "a" | "b"] as unknown as HTMLVideoElement };

    syncClips(doc, 1200, source, true);
    expect(els.a).toMatchObject({ paused: false, currentTime: 1.2, plays: 1 });
    expect(els.b.paused).toBe(true);

    // Scene 2, 2.5 s in: the 2 s clip has looped to 0.5 s; scene 1's clip stops.
    syncClips(doc, 5500, source, true);
    expect(els.a.paused).toBe(true);
    expect(els.b).toMatchObject({ paused: false, currentTime: 0.5 });
  });

  it("leaves a playing clip alone while it keeps time, and pulls it back when it drifts", () => {
    const doc = twoClips();
    const a = fakeVideo(5);
    const source = { video: (id: string) => (id === "a" ? (a as unknown as HTMLVideoElement) : undefined) };
    syncClips(doc, 0, source, true);
    a.currentTime = 1.1;
    syncClips(doc, 1000, source, true);
    expect(a.currentTime).toBe(1.1);
    syncClips(doc, 2000, source, true);
    expect(a.currentTime).toBe(2);
  });

  it("pauses and seeks exactly when scrubbing", () => {
    const doc = twoClips();
    const a = fakeVideo(5);
    a.paused = false;
    syncClips(doc, 750, { video: (id: string) => (id === "a" ? (a as unknown as HTMLVideoElement) : undefined) }, false);
    expect(a).toMatchObject({ paused: true, currentTime: 0.75 });
  });
});

describe("whenClipsPlaying", () => {
  const playable = () => Object.assign(new EventTarget(), { paused: false });

  it("waits until every started clip fires playing, and ignores paused ones", async () => {
    const doc = twoClips();
    const a = playable();
    const b = Object.assign(new EventTarget(), { paused: true });
    let done = false;
    const wait = whenClipsPlaying(doc, { video: (id) => (id === "a" ? a : b) as unknown as HTMLVideoElement }).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    a.dispatchEvent(new Event("playing"));
    await wait;
    expect(done).toBe(true);
  });

  it("gives up after the timeout so an export never hangs", async () => {
    const doc = twoClips();
    const a = playable();
    await expect(whenClipsPlaying(doc, { video: () => a as unknown as HTMLVideoElement }, 10)).resolves.toBeUndefined();
  });
});

describe("syncClips with clip settings", () => {
  const sourceFor = (els: Record<string, unknown>) => ({ video: (id: string) => els[id] as HTMLVideoElement | undefined });

  it("plays a trimmed clip from its trim start, at its speed", () => {
    let doc = twoClips();
    doc = run(doc, setClipSettings(doc, "fa", { trimStartMs: 1000, trimEndMs: 3000, speed: 2 }));
    const a = fakeVideo(5);
    syncClips(doc, 500, sourceFor({ a }), true);
    // 0.5 s into the scene at double speed: 1 s of clip past the trim start at 1 s.
    expect(a).toMatchObject({ paused: false, currentTime: 2, playbackRate: 2 });
  });

  it("loops inside the trimmed window", () => {
    let doc = twoClips();
    doc = run(doc, setClipSettings(doc, "fa", { trimStartMs: 1000, trimEndMs: 3000 }));
    const a = fakeVideo(5);
    syncClips(doc, 2500, sourceFor({ a }), true);
    expect(a.currentTime).toBeCloseTo(1.5);
  });

  it("holds the last frame and pauses when a clip without loop runs out", () => {
    let doc = twoClips();
    doc = run(doc, setClipSettings(doc, "fa", { trimStartMs: 1000, trimEndMs: 2000, loop: false }));
    const a = fakeVideo(5);
    syncClips(doc, 500, sourceFor({ a }), true);
    expect(a).toMatchObject({ paused: false, currentTime: 1.5 });
    syncClips(doc, 1500, sourceFor({ a }), true);
    expect(a).toMatchObject({ paused: true, currentTime: 2 });
  });

  it("uses the first frame's settings when two frames show the same clip", () => {
    let doc = twoClips();
    doc = run(doc, { type: "insert", nodes: [{ ...(doc.nodes.fa as FrameNode), id: "fa2" }], parent: null, index: 0 });
    doc = run(doc, setClipSettings(doc, "fa2", { speed: 2 }));
    const first = sceneClipFrames(doc, 0)[0]!.frameId;
    const a = fakeVideo(5);
    syncClips(doc, 0, sourceFor({ a }), true);
    expect(a.playbackRate).toBe(clipSettings(doc, first).speed);
  });
});

describe("pickRecorderType", () => {
  it("prefers MP4 and falls back to WebM", () => {
    expect(pickRecorderType(() => true)?.ext).toBe("mp4");
    expect(pickRecorderType((m) => m.startsWith("video/webm"))).toEqual({ mime: "video/webm;codecs=vp9", ext: "webm" });
    expect(pickRecorderType(() => false)).toBeNull();
  });

  it("asks for a sound codec first when the video has sound", () => {
    expect(pickRecorderType(() => true, true)?.mime).toBe("video/mp4;codecs=avc1.42E01E,mp4a.40.2");
    expect(pickRecorderType((m) => m.startsWith("video/webm"), true)?.mime).toBe("video/webm;codecs=vp9,opus");
    // Without any sound format, it still records the picture.
    expect(pickRecorderType((m) => !m.includes(","), true)?.mime).toBe("video/mp4;codecs=avc1.42E01E");
  });
});

describe("formatTime", () => {
  it("shows minutes, seconds and tenths", () => {
    expect(formatTime(0)).toBe("0:00.0");
    expect(formatTime(5_450)).toBe("0:05.4");
    expect(formatTime(75_000)).toBe("1:15.0");
  });
});

describe("syncClips with music", () => {
  /** The two-clip video (6 s) with a 4 s song starting 1 s in, trimmed to its 1 s to 3 s part. */
  function withSong(loop: boolean): Doc {
    let doc = twoClips();
    const added = addAudioTrack(doc, { id: "song", kind: "audio", mime: "audio/mpeg", durationMs: 4000 }, { name: "Song", startMs: 1000 })!;
    doc = run(doc, added.command);
    return run(doc, updateAudioTrack(doc, added.id, { trimStartMs: 1000, trimEndMs: 3000, loop, volume: 0.5 }));
  }
  const sources = () => {
    const els = { a: fakeVideo(5), b: fakeVideo(2), song: fakeVideo(4) };
    const source = {
      video: (id: string) => (id === "song" ? undefined : (els[id as "a" | "b"] as unknown as HTMLVideoElement)),
      audio: (id: string) => (id === "song" ? (els.song as unknown as HTMLAudioElement) : undefined),
    };
    return { els, source };
  };

  it("plays a track's trimmed part from its start, and stops it after unless it loops", () => {
    const { els, source } = sources();
    const doc = withSong(false);
    syncClips(doc, 500, source, true);
    expect(els.song.paused).toBe(true);
    syncClips(doc, 1500, source, true);
    expect(els.song).toMatchObject({ paused: false, currentTime: 1.5, plays: 1 });
    syncClips(doc, 3500, source, true);
    expect(els.song.paused).toBe(true);

    const looping = sources();
    syncClips(withSong(true), 3500, looping.source, true);
    expect(looping.els.song).toMatchObject({ paused: false, currentTime: 1.5 });
  });

  it("keeps music paused while scrubbing, and pauses it with the clips", () => {
    const { els, source } = sources();
    const doc = withSong(false);
    syncClips(doc, 1500, source, false);
    expect(els.song.paused).toBe(true);
    syncClips(doc, 1500, source, true);
    pauseClips(doc, source);
    expect(els.song.paused).toBe(true);
  });

  it("counts music as sound for the export", () => {
    const silent = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
    expect(hasSound(silent)).toBe(false);
    expect(hasSound(run(silent, addAudioTrack(silent, { id: "song", kind: "audio", mime: "audio/mpeg", durationMs: 4000 }, { name: "Song" })!.command))).toBe(true);
  });
});
