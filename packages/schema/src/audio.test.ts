import { describe, expect, it } from "vitest";
import { createEmptyDoc, emptyScene, LIMITS, referencedAssetIds, replaceAssetIds, scrubForPublish, validateDoc } from "./index";
import type { AudioTrack, Doc } from "./types";

const track = (id: string, assetId = "song"): AudioTrack => ({ id, assetId, name: "Song.mp3", startMs: 0, trimStartMs: 0, trimEndMs: null, volume: 0.8, loop: false });

function withMusic(): Doc {
  const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Reel", format: "video-vertical" });
  return {
    ...doc,
    assets: { song: { id: "song", kind: "audio", mime: "audio/mpeg", durationMs: 180_000 } },
    video: { current: 0, scenes: [{ ...emptyScene("s1", "Intro"), background: null }], layers: {}, audio: [track("a1")] },
  };
}

function mutate(fn: (doc: any) => void): Doc {
  const doc = structuredClone(withMusic());
  fn(doc);
  return doc;
}

const issuesOf = (doc: unknown) => {
  const r = validateDoc(doc);
  return r.ok ? [] : r.issues;
};

describe("audio tracks", () => {
  it("accepts a sound file under the video", () => {
    expect(issuesOf(withMusic())).toEqual([]);
    expect(issuesOf(mutate((d) => delete d.video.audio))).toEqual([]);
  });

  it("checks audio assets: no pixel size, a sound type and a length", () => {
    expect(issuesOf(mutate((d) => (d.assets.song.width = 10))).length).toBeGreaterThan(0);
    expect(issuesOf(mutate((d) => (d.assets.song.mime = "video/mp4")))[0]?.path).toBe("assets.song.mime");
    expect(issuesOf(mutate((d) => (d.assets.song.durationMs = LIMITS.audioMsMax + 1)))[0]?.path).toBe("assets.song.durationMs");
  });

  it("checks each track", () => {
    expect(issuesOf(mutate((d) => (d.video.audio[0].trimEndMs = 0)))[0]?.path).toBe("video.audio.0.trimEndMs");
    expect(issuesOf(mutate((d) => Object.assign(d.video.audio[0], { trimStartMs: 5000, trimEndMs: 4000 })))[0]?.path).toBe("video.audio.0.trimEndMs");
    expect(issuesOf(mutate((d) => (d.video.audio[0].volume = 1.5)))[0]?.path).toBe("video.audio.0.volume");
    expect(issuesOf(mutate((d) => (d.video.audio[0].extra = true)))[0]?.path).toBe("video.audio.0.extra");
    expect(issuesOf(mutate((d) => d.video.audio.push(track("a1"))))[0]?.message).toBe("duplicate audio track id");
    expect(issuesOf(mutate((d) => (d.video.audio = Array.from({ length: LIMITS.audioTracksMax + 1 }, (_, i) => track(`a${i}`))))).length).toBeGreaterThan(0);
  });

  it("needs a track's file to be an audio asset in the document", () => {
    expect(issuesOf(mutate((d) => (d.video.audio[0].assetId = "nope")))[0]?.message).toBe("references missing asset 'nope'");
    const photo = mutate((d) => {
      d.assets.pic = { id: "pic", kind: "photo", mime: "image/jpeg", width: 10, height: 10 };
      d.video.audio[0].assetId = "pic";
    });
    expect(issuesOf(photo)[0]?.message).toBe("asset 'pic' must be a audio");
  });

  it("counts, renames and scrubs track files like photos", () => {
    const doc = withMusic();
    expect([...referencedAssetIds(doc)]).toEqual(["song"]);
    const renamed = replaceAssetIds(doc, new Map([["song", "copy"]]));
    expect(renamed.video?.audio?.[0]?.assetId).toBe("copy");
    expect(Object.keys(renamed.assets)).toEqual(["copy"]);
    expect(issuesOf(renamed)).toEqual([]);
    const scrubbed = scrubForPublish(doc, new Set());
    expect(scrubbed.video?.audio).toEqual([]);
    expect(scrubbed.assets).toEqual({});
    expect(issuesOf(scrubbed)).toEqual([]);
    expect(scrubForPublish(doc, new Set(["song"])).video?.audio).toHaveLength(1);
  });
});
