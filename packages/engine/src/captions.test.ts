import { createEmptyDoc, defaultCaptionStyle, LIMITS, validateDoc, type CaptionCue, type Captions, type CaptionWord, type Doc } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  activeWord,
  addCaptionCue,
  captionAt,
  drawCaptions,
  formatSrt,
  groupWords,
  layoutCaption,
  parseSrt,
  regroup,
  removeCaptionCue,
  setCaptions,
  timedWords,
  updateCaptionCue,
  updateCaptionStyle,
} from "./captions";
import { applyCommand, type Command } from "./commands";
import { recordingContext } from "./recording-ctx";
import { renderFrame } from "./timeline";

const ids = () => {
  let n = 0;
  return () => `c${++n}`;
};

/** Words spoken one after another, `gap` ms apart, each `len` ms long. */
function spoken(text: string, from = 0, len = 300, gap = 50): CaptionWord[] {
  let at = from;
  return text.split(" ").map((t) => {
    const w = { text: t, startMs: at, endMs: at + len };
    at += len + gap;
    return w;
  });
}

function video(captions?: Captions): Doc {
  const doc = createEmptyDoc({ id: "v", kind: "design", title: "Reel", format: "video-vertical" });
  return captions ? { ...doc, video: { ...doc.video!, captions } } : doc;
}

const apply = (doc: Doc, cmd: Command | null) => {
  expect(cmd).not.toBeNull();
  return applyCommand(doc, cmd!).doc;
};

/** A recording context that measures every character as 10 px wide. */
function measuringCtx() {
  const rec = recordingContext(1080, 1920);
  (rec.ctx as unknown as { measureText: (t: string) => { width: number } }).measureText = (t: string) => ({ width: t.length * 10 });
  return rec;
}

describe("grouping recognised words into captions", () => {
  it("caps each caption at maxWords", () => {
    const cues = groupWords(spoken("one two three four five six seven"), 3, ids());
    expect(cues.map((c) => c.text)).toEqual(["one two three", "four five six", "seven"]);
  });

  it("breaks at a pause and at the end of a sentence", () => {
    const words = [...spoken("we went home."), ...spoken("Then it rained", 1100), ...spoken("all night", 3000)];
    const cues = groupWords(words, 8, ids());
    expect(cues.map((c) => c.text)).toEqual(["we went home.", "Then it rained", "all night"]);
  });

  it("breaks after a comma once the caption is half full", () => {
    const cues = groupWords(spoken("well, I think, honestly it works"), 4, ids());
    expect(cues.map((c) => c.text)).toEqual(["well, I think,", "honestly it works"]);
  });

  it("keeps captions readable: lingers a little, never overlaps the next, and keeps the word times", () => {
    const cues = groupWords([...spoken("hi", 0, 100), ...spoken("there friend", 900)], 4, ids());
    expect(cues[0]).toMatchObject({ text: "hi", startMs: 0 });
    expect(cues[0]!.endMs).toBeGreaterThanOrEqual(700);
    expect(cues[0]!.endMs).toBeLessThanOrEqual(cues[1]!.startMs);
    expect(cues[1]!.words).toEqual(spoken("there friend", 900));
  });

  it("drops empty words and sorts out-of-order ones", () => {
    const cues = groupWords([{ text: " b ", startMs: 400, endMs: 600 }, { text: "", startMs: 0, endMs: 10 }, { text: "a", startMs: 0, endMs: 300 }], 5, ids());
    expect(cues.map((c) => c.text)).toEqual(["a b"]);
  });

  it("produces captions the schema accepts", () => {
    const cues = groupWords(spoken("a quick test of the whole thing, end to end. done"), 4, ids());
    expect(validateDoc(video({ style: defaultCaptionStyle(), cues })).ok).toBe(true);
  });

  it("regroups to a new length without losing timing", () => {
    const captions = { style: defaultCaptionStyle(), cues: groupWords(spoken("one two three four five six"), 2, ids()) };
    const re = regroup(captions, 3, ids());
    expect(re.style.maxWords).toBe(3);
    expect(re.cues.map((c) => c.text)).toEqual(["one two three", "four five six"]);
    expect(re.cues[1]!.words![0]).toEqual(spoken("one two three four five six")[3]);
  });
});

describe("timing", () => {
  const cue: CaptionCue = { id: "a", startMs: 1000, endMs: 2000, text: "aa bbbb" };

  it("finds the caption on screen", () => {
    const captions = { style: defaultCaptionStyle(), cues: [cue, { ...cue, id: "b", startMs: 2500, endMs: 3000 }] };
    expect(captionAt(captions, 999)).toBeNull();
    expect(captionAt(captions, 1000)?.id).toBe("a");
    expect(captionAt(captions, 2200)).toBeNull();
    expect(captionAt(captions, 2999)?.id).toBe("b");
  });

  it("spreads typed words over the caption by length, and keeps the last word lit through a pause", () => {
    const words = timedWords(cue);
    expect(words[0]).toMatchObject({ text: "aa", startMs: 1000 });
    expect(words[1]!.startMs).toBe(1400);
    expect(words[1]!.endMs).toBe(2000);
    expect(activeWord(words, 999)).toBe(-1);
    expect(activeWord(words, 1500)).toBe(1);
  });
});

describe("drawing", () => {
  it("wraps long captions into centred lines that fit the video", () => {
    const { ctx } = measuringCtx();
    const style = { ...defaultCaptionStyle(1080), position: "bottom" as const };
    const lines = layoutCaption(ctx, "this is a fairly long caption that has to wrap onto two lines at least".split(" "), style, 400, 800);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.width).toBeLessThanOrEqual(400 * 0.86);
      expect(line.words[0]!.x).toBeCloseTo((400 - line.width) / 2);
    }
    expect(lines[lines.length - 1]!.y).toBeLessThan(800 * (1 - style.margin));
  });

  it("puts top captions near the top and middle ones in the middle", () => {
    const { ctx } = measuringCtx();
    const top = layoutCaption(ctx, ["hi"], { ...defaultCaptionStyle(), position: "top", margin: 0.1 }, 1000, 1000);
    const mid = layoutCaption(ctx, ["hi"], { ...defaultCaptionStyle(), position: "middle" }, 1000, 1000);
    expect(top[0]!.y).toBeLessThan(200);
    expect(mid[0]!.y).toBeCloseTo(500);
  });

  it("draws the spoken word in the highlight colour, in capitals when asked, with an outline", () => {
    const { ctx, calls } = measuringCtx();
    const style = { ...defaultCaptionStyle(), uppercase: true, highlight: "#FFD60A", color: "#FFFFFF" };
    const captions: Captions = { style, cues: [{ id: "a", startMs: 0, endMs: 1000, text: "hello you", words: spoken("hello you", 0, 400, 100) }] };
    drawCaptions(ctx, captions, 600, 1080, 1920);
    const fills = calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(fills).toEqual(["HELLO", "YOU"]);
    const colours = calls.filter((c) => c.op === "set:fillStyle").map((c) => c.args[0]);
    expect(colours.slice(-2)).toEqual(["#FFFFFF", "#FFD60A"]);
    expect(calls.some((c) => c.op === "strokeText")).toBe(true);
  });

  it("draws nothing between captions", () => {
    const { ctx, calls } = measuringCtx();
    const before = calls.length;
    drawCaptions(ctx, { style: defaultCaptionStyle(), cues: [{ id: "a", startMs: 500, endMs: 900, text: "x" }] }, 100, 100, 100);
    expect(calls.length).toBe(before);
  });

  it("is painted on video frames, over the scene", () => {
    const { ctx, calls } = measuringCtx();
    const doc = video({ style: defaultCaptionStyle(), cues: [{ id: "a", startMs: 0, endMs: 2000, text: "on screen" }] });
    renderFrame(ctx, doc, 500, [1, 0, 0, 1, 0, 0], { measure: () => 10, image: () => null, dpr: 1 } as never);
    expect(calls.filter((c) => c.op === "fillText").map((c) => c.args[0])).toEqual(["on", "screen"]);
  });
});

describe("editing commands", () => {
  const base = () => video({ style: defaultCaptionStyle(), cues: groupWords(spoken("one two three four"), 2, ids()) });

  it("adds, styles, edits and removes captions, each undoable", () => {
    let doc = video();
    doc = apply(doc, setCaptions(doc, { style: defaultCaptionStyle(), cues: [] }));
    expect(doc.video!.captions!.cues).toEqual([]);
    doc = apply(doc, addCaptionCue(doc, { id: "n", startMs: 100, endMs: 900, text: "typed" }));
    doc = apply(doc, updateCaptionStyle(doc, { font: { family: "Oswald", weight: 700, style: "normal" }, position: "top" }));
    expect(doc.video!.captions!.style).toMatchObject({ position: "top", font: { family: "Oswald" } });
    const removed = applyCommand(doc, removeCaptionCue(doc, "n")!);
    expect(removed.doc.video!.captions!.cues).toEqual([]);
    expect(applyCommand(removed.doc, removed.inverse).doc).toEqual(doc);
    const cleared = apply(doc, setCaptions(doc, null));
    expect(cleared.video!.captions).toBeUndefined();
    expect(validateDoc(doc).ok).toBe(true);
  });

  it("fixing a misheard word keeps the word times; a different word count times them evenly", () => {
    let doc = base();
    const id = doc.video!.captions!.cues[0]!.id;
    doc = apply(doc, updateCaptionCue(doc, id, { text: "won two" }));
    expect(doc.video!.captions!.cues[0]!.words!.map((w) => [w.text, w.startMs])).toEqual([
      ["won", 0],
      ["two", 350],
    ]);
    doc = apply(doc, updateCaptionCue(doc, id, { text: "one, two and a half" }));
    expect(doc.video!.captions!.cues[0]!.words).toBeUndefined();
  });

  it("moving a caption moves its words, and clearing its text removes it", () => {
    let doc = base();
    const id = doc.video!.captions!.cues[0]!.id;
    doc = apply(doc, updateCaptionCue(doc, id, { startMs: 200, endMs: 1100 }));
    const cue = doc.video!.captions!.cues.find((c) => c.id === id)!;
    expect(cue.words![0]!.startMs).toBe(200);
    doc = apply(doc, updateCaptionCue(doc, id, { text: "   " }));
    expect(doc.video!.captions!.cues.some((c) => c.id === id)).toBe(false);
  });

  it("does nothing on a still design or an unknown caption", () => {
    const still = createEmptyDoc({ id: "s", kind: "design", title: "Post", format: "ig-story" });
    expect(setCaptions(still, null)).toBeNull();
    expect(updateCaptionCue(base(), "nope", { text: "x" })).toBeNull();
  });
});

describe("SubRip files", () => {
  const ids = () => {
    let n = 0;
    return () => `c${++n}`;
  };

  it("reads cues, dropping styling tags and blocks it can't use", () => {
    const srt = "\uFEFF1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hello</i>\r\nthere\r\n\r\n2\r\n00:00:00,200 --> 00:00:00,900 X1:0\r\nFirst\r\n\r\n3\r\nnot a time\r\nSkipped\r\n\r\n4\r\n00:00:05,000 --> 00:00:04,000\r\nBackwards\r\n";
    expect(parseSrt(srt, ids())).toEqual([
      { id: "c2", startMs: 200, endMs: 900, text: "First" },
      { id: "c1", startMs: 1000, endMs: 2500, text: "Hello there" },
    ]);
  });

  it("leaves no angle brackets behind, even from nested tags", () => {
    const [cue] = parseSrt("1\n00:00:01,000 --> 00:00:02,000\n<<b>script>alert(1)<</b>/script> 2 < 3", ids());
    expect(cue!.text).not.toMatch(/[<>]/);
    expect(parseSrt("1\n00:00:01,000 --> 00:00:02,000\n<i>Hi</i> 2 < 3", ids())[0]!.text).toBe("Hi 2 3");
  });

  it("reads a WebVTT file, with its header, settings and times without an hour", () => {
    const vtt = "WEBVTT - Trip\n\nNOTE made by hand\n\n00:01.000 --> 00:02.500 align:start\nHello <c.loud>there</c>\n\n00:00:03.000 --> 00:00:04.000\nBye";
    expect(parseSrt(vtt, ids()).map(({ startMs, endMs, text }) => ({ startMs, endMs, text }))).toEqual([
      { startMs: 1000, endMs: 2500, text: "Hello there" },
      { startMs: 3000, endMs: 4000, text: "Bye" },
    ]);
  });

  it("keeps times and text within the document's limits", () => {
    const long = "a".repeat(LIMITS.captionChars + 50);
    const [cue] = parseSrt(`1\n00:02:59,000 --> 00:05:00,000\n${long}`, ids());
    expect(cue).toMatchObject({ startMs: 179_000, endMs: LIMITS.videoMsMax });
    expect(cue!.text).toHaveLength(LIMITS.captionChars);
    expect(parseSrt("1\n03:00:00,000 --> 03:00:01,000\nToo late", ids())).toEqual([]);
  });

  it("writes cues that read back the same", () => {
    const cues = [
      { id: "b", startMs: 61_004, endMs: 62_000, text: "Later" },
      { id: "a", startMs: 0, endMs: 1500, text: "Start" },
    ];
    const srt = formatSrt(cues);
    expect(srt).toBe("1\n00:00:00,000 --> 00:00:01,500\nStart\n\n2\n00:01:01,004 --> 00:01:02,000\nLater\n");
    expect(parseSrt(srt, ids()).map(({ startMs, endMs, text }) => ({ startMs, endMs, text }))).toEqual([
      { startMs: 0, endMs: 1500, text: "Start" },
      { startMs: 61_004, endMs: 62_000, text: "Later" },
    ]);
  });
});
