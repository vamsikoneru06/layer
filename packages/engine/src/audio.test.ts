import { createEmptyDoc, LIMITS, validateDoc, type AudioAssetRef, type AudioTrack, type Doc } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { addAudioTrack, audioTimeFor, removeAudioTrack, timelineAudio, updateAudioTrack } from "./audio";
import { applyCommand, type Command } from "./commands";

const song: AudioAssetRef = { id: "song", kind: "audio", mime: "audio/mpeg", durationMs: 10_000 };

const run = (doc: Doc, cmd: Command | null): Doc => {
  expect(cmd).not.toBeNull();
  return applyCommand(doc, cmd!).doc;
};

const valid = (doc: Doc) => {
  const r = validateDoc(doc);
  expect(r.ok ? [] : r.issues).toEqual([]);
  return doc;
};

/** A 6 second video (one scene) with the song on it. */
function withSong(): Doc {
  const doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
  const video = { ...doc.video!, scenes: [{ ...doc.video!.scenes[0]!, durationMs: 6000 }] };
  return valid(run({ ...doc, video }, addAudioTrack({ ...doc, video }, song, { name: "Song.mp3" })!.command));
}

const track = (patch: Partial<AudioTrack> = {}): AudioTrack => ({ id: "a", assetId: "song", name: "", startMs: 1000, trimStartMs: 2000, trimEndMs: 5000, volume: 1, loop: false, ...patch });

describe("audio timing", () => {
  it("is silent before its start and plays its trimmed part from there", () => {
    expect(audioTimeFor(track(), 500, 10_000)).toBeNull();
    expect(audioTimeFor(track(), 1000, 10_000)).toBe(2);
    expect(audioTimeFor(track(), 2500, 10_000)).toBe(3.5);
  });

  it("stops after the trimmed part, or starts it again with loop", () => {
    expect(audioTimeFor(track(), 4000, 10_000)).toBeNull();
    expect(audioTimeFor(track({ loop: true }), 4500, 10_000)).toBe(2.5);
    // No end: to the end of the file.
    expect(audioTimeFor(track({ trimEndMs: null }), 8999, 10_000)).toBeCloseTo(9.999);
    expect(audioTimeFor(track({ trimEndMs: null }), 9000, 10_000)).toBeNull();
  });

  it("is silent when the trimmed part is empty", () => {
    expect(audioTimeFor(track({ trimStartMs: 12_000, trimEndMs: null }), 2000, 10_000)).toBeNull();
  });
});

describe("audio tracks", () => {
  it("adds the file and a track in one step, at full length from the start", () => {
    const doc = withSong();
    expect(doc.assets.song).toEqual(song);
    expect(doc.video!.audio).toEqual([expect.objectContaining({ assetId: "song", name: "Song.mp3", startMs: 0, trimStartMs: 0, trimEndMs: null, loop: false })]);
    expect(timelineAudio(doc)).toEqual(["song"]);
  });

  it("stops at the track limit and in still designs", () => {
    let doc = withSong();
    for (let i = 1; i < LIMITS.audioTracksMax; i++) doc = run(doc, addAudioTrack(doc, song, { name: `Copy ${i}` })!.command);
    expect(valid(doc).video!.audio).toHaveLength(LIMITS.audioTracksMax);
    expect(addAudioTrack(doc, song, { name: "One more" })).toBeNull();
    const still = createEmptyDoc({ id: "s", kind: "design", title: "Post", format: "ig-post" });
    expect(addAudioTrack(still, song, { name: "Song" })).toBeNull();
  });

  it("clamps trims to the file and the start to the video", () => {
    let doc = withSong();
    const id = doc.video!.audio![0]!.id;
    doc = valid(run(doc, updateAudioTrack(doc, id, { trimStartMs: 3000, trimEndMs: 2000, startMs: 99_000, volume: 2 })));
    expect(doc.video!.audio![0]).toMatchObject({ trimStartMs: 3000, trimEndMs: 3100, startMs: 5900, volume: 1 });
    // An end at or past the file's end means "to the end".
    doc = valid(run(doc, updateAudioTrack(doc, id, { trimEndMs: 20_000 })));
    expect(doc.video!.audio![0]!.trimEndMs).toBeNull();
    doc = valid(run(doc, updateAudioTrack(doc, id, { trimStartMs: 50_000 })));
    expect(doc.video!.audio![0]!.trimStartMs).toBe(9900);
  });

  it("removes a track, and its file once no track plays it", () => {
    let doc = withSong();
    doc = run(doc, addAudioTrack(doc, song, { name: "Again" })!.command);
    const [first, second] = doc.video!.audio!;
    doc = valid(run(doc, removeAudioTrack(doc, first!.id)));
    expect(doc.assets.song).toBeDefined();
    doc = valid(run(doc, removeAudioTrack(doc, second!.id)));
    expect(doc.assets.song).toBeUndefined();
    expect(doc.video!.audio).toEqual([]);
    expect(removeAudioTrack(doc, "missing")).toBeNull();
  });

  it("undoes adding a track completely", () => {
    const before = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
    const { doc, inverse } = applyCommand(before, addAudioTrack(before, song, { name: "Song" })!.command);
    expect(applyCommand(doc, inverse).doc).toEqual(before);
  });
});
