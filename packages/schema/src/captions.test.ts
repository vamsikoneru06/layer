import { describe, expect, it } from "vitest";
import { createEmptyDoc, defaultCaptionStyle, LIMITS, validateDoc } from "./index";
import type { Captions, Doc } from "./types";

function withCaptions(captions: unknown): Doc {
  const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Reel", format: "video-vertical" });
  return { ...doc, video: { ...doc.video!, captions: captions as Captions } };
}

const good = (): Captions => ({
  style: defaultCaptionStyle(1080),
  cues: [
    {
      id: "c1",
      startMs: 0,
      endMs: 1200,
      text: "Hello there",
      words: [
        { text: "Hello", startMs: 0, endMs: 500 },
        { text: "there", startMs: 520, endMs: 1200 },
      ],
    },
    { id: "c2", startMs: 1400, endMs: 2600, text: "typed by hand" },
  ],
});

const issues = (doc: Doc) => {
  const r = validateDoc(doc);
  return r.ok ? [] : r.issues.map((i) => i.path);
};

describe("captions", () => {
  it("accepts a captions track with and without word timings", () => {
    expect(issues(withCaptions(good()))).toEqual([]);
  });

  it("documents without captions stay valid", () => {
    const doc = createEmptyDoc({ id: "v1", kind: "design", title: "Reel", format: "video-vertical" });
    expect(validateDoc(doc).ok).toBe(true);
  });

  it("rejects a caption that ends before it starts", () => {
    const c = good();
    c.cues[1] = { ...c.cues[1]!, endMs: 1000 };
    expect(issues(withCaptions(c))).toContain("video.captions.cues.1.endMs");
  });

  it("rejects fonts outside the allowlist and unknown style keys", () => {
    const c = good();
    (c.style.font as { family: string }).family = "Comic Sans MS";
    expect(issues(withCaptions(c))).toContain("video.captions.style.font.family");
    const extra = { ...good(), style: { ...good().style, url: "https://example.com" } };
    expect(issues(withCaptions(extra))).toContain("video.captions.style.url");
  });

  it("rejects empty or overlong text and duplicate ids", () => {
    const c = good();
    c.cues[0] = { ...c.cues[0]!, text: "" };
    c.cues[1] = { ...c.cues[1]!, id: "c1", text: "x".repeat(LIMITS.captionChars + 1) };
    const paths = issues(withCaptions(c));
    expect(paths).toContain("video.captions.cues.0.text");
    expect(paths).toContain("video.captions.cues.1.text");
    expect(paths).toContain("video.captions.cues.1.id");
  });

  it("sizes the default style to the artboard", () => {
    expect(defaultCaptionStyle(1080).size).toBe(65);
    expect(defaultCaptionStyle(1920).size).toBe(115);
  });
});
