import { LIMITS, type CaptionCue, type Captions, type CaptionStyle, type CaptionWord, type Doc } from "@vash/schema";
import type { Command } from "./commands";
import type { Ctx } from "./render";

/**
 * Captions: timed lines of text drawn over every scene of a video. Speech recognition gives words with
 * times; `groupWords` turns them into captions a few words long, breaking where the speaker pauses or a
 * sentence ends. Times are video milliseconds.
 */

/** A pause longer than this starts a new caption. */
const PAUSE_MS = 650;
/** No caption stays up longer than this. */
const MAX_CUE_MS = 4200;
/** A caption stays at least this long (if the next one leaves room), so it can be read. */
const MIN_CUE_MS = 700;
/** How long a caption lingers after its last word. */
const HANG_MS = 200;

const SENTENCE_END = /[.!?…。！？]["')\]]?$/;
const CLAUSE_END = /[,;:،、]$/;

/** The caption on screen at `t`, or null. Cues are kept sorted by start. */
export function captionAt(captions: Captions | undefined, t: number): CaptionCue | null {
  if (!captions) return null;
  for (const cue of captions.cues) {
    if (cue.startMs > t) break;
    if (t < cue.endMs) return cue;
  }
  return null;
}

/** Splits caption text into words. */
export const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/**
 * The cue's words with times: the recognised times when they match the text, otherwise the cue's time
 * shared out by word length (so hand-typed captions still highlight word by word).
 */
export function timedWords(cue: CaptionCue): CaptionWord[] {
  const texts = splitWords(cue.text);
  if (cue.words && cue.words.length === texts.length) return cue.words.map((w, i) => ({ ...w, text: texts[i]! }));
  const weights = texts.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const span = cue.endMs - cue.startMs;
  let at = cue.startMs;
  return texts.map((text, i) => {
    const start = at;
    at += (span * weights[i]!) / total;
    return { text, startMs: Math.round(start), endMs: Math.round(at) };
  });
}

/** Index of the word being spoken at `t`: the last word that has started, so it stays lit through short pauses. */
export function activeWord(words: readonly CaptionWord[], t: number): number {
  let index = -1;
  for (let i = 0; i < words.length; i++) {
    if (words[i]!.startMs <= t) index = i;
    else break;
  }
  return index;
}

/**
 * Groups recognised words into captions of at most `maxWords` words. A new caption starts after a pause,
 * at the end of a sentence, after a comma once the caption is half full, or when a caption would stay up
 * too long. `newId` names each caption.
 */
export function groupWords(input: readonly CaptionWord[], maxWords: number, newId: () => string): CaptionCue[] {
  const words = input
    .map((w) => ({ text: w.text.trim(), startMs: Math.max(0, Math.round(w.startMs)), endMs: Math.round(w.endMs) }))
    .filter((w) => w.text.length > 0)
    .map((w) => ({ ...w, endMs: Math.max(w.endMs, w.startMs + 1) }))
    .sort((a, b) => a.startMs - b.startMs);
  const groups: CaptionWord[][] = [];
  let current: CaptionWord[] = [];
  const limit = Math.max(LIMITS.captionMaxWordsMin, Math.min(LIMITS.captionMaxWordsMax, Math.round(maxWords)));
  for (const word of words) {
    const prev = current[current.length - 1];
    const breakHere =
      prev !== undefined &&
      (current.length >= limit ||
        word.startMs - prev.endMs > PAUSE_MS ||
        SENTENCE_END.test(prev.text) ||
        (CLAUSE_END.test(prev.text) && current.length >= Math.ceil(limit / 2)) ||
        word.endMs - current[0]!.startMs > MAX_CUE_MS ||
        current.join(" ").length + word.text.length > LIMITS.captionChars - 1);
    if (breakHere) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length) groups.push(current);

  const cues = groups.slice(0, LIMITS.captionCuesMax).map((group) => ({
    id: newId(),
    startMs: group[0]!.startMs,
    endMs: group[group.length - 1]!.endMs,
    text: group.map((w) => w.text).join(" ").slice(0, LIMITS.captionChars),
    words: group.slice(0, LIMITS.captionWordsMax),
  }));
  // Linger a little after the last word and stay up long enough to read, without running into the next caption.
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i]!;
    const next = cues[i + 1]?.startMs ?? Infinity;
    const wanted = Math.max(cue.endMs + HANG_MS, cue.startMs + MIN_CUE_MS);
    cue.endMs = Math.max(cue.endMs, Math.min(wanted, next, LIMITS.videoMsMax));
    if (cue.endMs <= cue.startMs) cue.endMs = cue.startMs + 1;
  }
  return cues;
}

/** Re-splits every caption to `maxWords` words, keeping each word's time. */
export function regroup(captions: Captions, maxWords: number, newId: () => string): Captions {
  const words = captions.cues.flatMap(timedWords);
  return { style: { ...captions.style, maxWords }, cues: groupWords(words, maxWords, newId) };
}

/* ----- Drawing ----- */

export const captionFont = (style: CaptionStyle, size = style.size): string =>
  `${style.font.style} ${style.font.weight} ${size}px "${style.font.family}", system-ui, sans-serif`;

interface LaidWord {
  text: string;
  x: number;
  width: number;
  index: number;
}

interface CaptionLine {
  words: LaidWord[];
  width: number;
  y: number;
}

/** Breaks the cue's words into centred lines no wider than 86% of the video. */
export function layoutCaption(ctx: Ctx, texts: readonly string[], style: CaptionStyle, width: number, height: number): CaptionLine[] {
  ctx.font = captionFont(style);
  const space = ctx.measureText(" ").width;
  const maxWidth = width * 0.86;
  const rows: { words: { text: string; width: number; index: number }[]; width: number }[] = [];
  let row: (typeof rows)[number] = { words: [], width: 0 };
  texts.forEach((raw, index) => {
    const text = style.uppercase ? raw.toLocaleUpperCase() : raw;
    const w = ctx.measureText(text).width;
    const grown = row.words.length ? row.width + space + w : w;
    if (row.words.length && grown > maxWidth) {
      rows.push(row);
      row = { words: [], width: 0 };
    }
    row.width = row.words.length ? row.width + space + w : w;
    row.words.push({ text, width: w, index });
  });
  if (row.words.length) rows.push(row);

  const lineHeight = style.size * 1.28;
  const block = rows.length * lineHeight;
  const top = style.position === "top" ? height * style.margin : style.position === "middle" ? (height - block) / 2 : height * (1 - style.margin) - block;
  return rows.map((r, i) => {
    let x = (width - r.width) / 2;
    const words = r.words.map((w) => {
      const laid = { ...w, x };
      x += w.width + space;
      return laid;
    });
    return { words, width: r.width, y: top + lineHeight * (i + 0.5) };
  });
}

/** Paints the caption showing at `t` over a `width` × `height` video, in artboard units. */
export function drawCaptions(ctx: Ctx, captions: Captions | undefined, t: number, width: number, height: number): void {
  const cue = captionAt(captions, t);
  if (!captions || !cue) return;
  drawCue(ctx, cue, captions.style, t, width, height);
}

/** Paints one caption with `style`, the word spoken at `t` highlighted. Also used for the panel's preview. */
export function drawCue(ctx: Ctx, cue: CaptionCue, style: CaptionStyle, t: number, width: number, height: number): void {
  const words = timedWords(cue);
  if (words.length === 0) return;
  const lit = style.highlight ? activeWord(words, t) : -1;
  const lines = layoutCaption(ctx, words.map((w) => w.text), style, width, height);
  const size = style.size;
  ctx.save();
  ctx.font = captionFont(style);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  if (style.background) {
    const padX = size * 0.34;
    const padY = size * 0.14;
    const radius = size * 0.22;
    ctx.fillStyle = style.background;
    for (const line of lines) {
      const x = (width - line.width) / 2 - padX;
      const h = size * 1.28 + padY * 2 - size * 0.18;
      ctx.beginPath();
      ctx.roundRect(x, line.y - h / 2, line.width + padX * 2, h, radius);
      ctx.fill();
    }
  }

  const shadow = () => {
    if (!style.shadow) return;
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = size * 0.16;
    ctx.shadowOffsetY = size * 0.05;
  };
  const noShadow = () => {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  };

  if (style.outline && style.outline.width > 0) {
    shadow();
    ctx.strokeStyle = style.outline.color;
    ctx.lineWidth = style.outline.width * 2;
    for (const line of lines) for (const w of line.words) ctx.strokeText(w.text, w.x, line.y);
    noShadow();
  } else {
    shadow();
  }
  for (const line of lines) {
    for (const w of line.words) {
      ctx.fillStyle = w.index === lit && style.highlight ? style.highlight : style.color;
      ctx.fillText(w.text, w.x, line.y);
    }
  }
  ctx.restore();
}

/* ----- Editing. Each helper returns one command (one undo step), or null if there's nothing to do. ----- */

const withCaptions = (doc: Doc, captions: Captions | undefined): Command | null => {
  if (!doc.video) return null;
  const video = { ...doc.video };
  if (captions) video.captions = captions;
  else delete video.captions;
  return { type: "timeline", video, root: doc.root, background: doc.artboard.background };
};

const sorted = (cues: CaptionCue[]) => [...cues].sort((a, b) => a.startMs - b.startMs);

/** Replaces the video's captions (null removes them). */
export const setCaptions = (doc: Doc, captions: Captions | null): Command | null =>
  withCaptions(doc, captions ? { style: captions.style, cues: sorted(captions.cues).slice(0, LIMITS.captionCuesMax) } : undefined);

export function updateCaptionStyle(doc: Doc, patch: Partial<CaptionStyle>): Command | null {
  const captions = doc.video?.captions;
  if (!captions) return null;
  return withCaptions(doc, { ...captions, style: { ...captions.style, ...patch } });
}

export type CaptionCuePatch = Partial<Pick<CaptionCue, "text" | "startMs" | "endMs">>;

/**
 * Edits one caption. New text keeps the recognised word times while the word count is unchanged (fixing a
 * misheard word); otherwise the words are timed evenly. Moving the start or end moves its words with it.
 */
export function updateCaptionCue(doc: Doc, id: string, patch: CaptionCuePatch): Command | null {
  const captions = doc.video?.captions;
  const cue = captions?.cues.find((c) => c.id === id);
  if (!captions || !cue) return null;
  const text = patch.text === undefined ? cue.text : patch.text.replace(/\s+/g, " ").trim().slice(0, LIMITS.captionChars);
  if (!text) return removeCaptionCue(doc, id);
  const startMs = Math.max(0, Math.round(patch.startMs ?? cue.startMs));
  const endMs = Math.min(LIMITS.videoMsMax, Math.max(startMs + 100, Math.round(patch.endMs ?? cue.endMs)));
  const next: CaptionCue = { id, startMs, endMs, text };
  const sameWords = cue.words && splitWords(text).length === cue.words.length;
  if (sameWords) {
    const stretch = patch.endMs !== undefined || patch.startMs !== undefined ? (endMs - startMs) / Math.max(1, cue.endMs - cue.startMs) : 1;
    const texts = splitWords(text);
    next.words = cue.words!.map((w, i) => ({
      text: texts[i]!,
      startMs: Math.round(startMs + (w.startMs - cue.startMs) * stretch),
      endMs: Math.round(startMs + (w.endMs - cue.startMs) * stretch),
    }));
  }
  if (next.text === cue.text && next.startMs === cue.startMs && next.endMs === cue.endMs) return null;
  return withCaptions(doc, { ...captions, cues: sorted(captions.cues.map((c) => (c.id === id ? next : c))) });
}

export function removeCaptionCue(doc: Doc, id: string): Command | null {
  const captions = doc.video?.captions;
  if (!captions || !captions.cues.some((c) => c.id === id)) return null;
  return withCaptions(doc, { ...captions, cues: captions.cues.filter((c) => c.id !== id) });
}

/** Adds a typed caption at `startMs`, ending before the next one. */
export function addCaptionCue(doc: Doc, cue: CaptionCue): Command | null {
  const captions = doc.video?.captions;
  if (!captions || captions.cues.length >= LIMITS.captionCuesMax) return null;
  const next = captions.cues.find((c) => c.startMs > cue.startMs);
  const endMs = Math.max(cue.startMs + 100, Math.min(cue.endMs, next?.startMs ?? cue.endMs));
  return withCaptions(doc, { ...captions, cues: sorted([...captions.cues, { ...cue, endMs }]) });
}

/** `HH:MM:SS,mmm`, or WebVTT's `HH:MM:SS.mmm` and `MM:SS.mmm`, to milliseconds. Null if it's none of them. */
function srtTime(stamp: string): number | null {
  const m = stamp.trim().match(/^(?:(\d{1,3}):)?(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m || Number(m[2]) > 59 || Number(m[3]) > 59) return null;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4]!.padEnd(3, "0"));
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");
const formatSrtTime = (ms: number) =>
  `${pad(Math.floor(ms / 3_600_000), 2)}:${pad(Math.floor(ms / 60_000) % 60, 2)}:${pad(Math.floor(ms / 1000) % 60, 2)},${pad(ms % 1000, 3)}`;

/** Drops styling tags such as <i>, and every angle bracket, keeping the text after a < that never closes. */
function stripTags(text: string): string {
  let out = "";
  let pending = "";
  let depth = 0;
  for (const ch of text) {
    if (ch === "<") depth++;
    else if (ch === ">") {
      if (depth > 0 && --depth === 0) pending = "";
    } else if (depth > 0) pending += ch;
    else out += ch;
  }
  return out + pending;
}

/**
 * Reads a SubRip (.srt) or WebVTT (.vtt) file into captions. Blocks without a valid time line or text are skipped, styling
 * tags such as <i> are dropped, and times and lengths are kept within the document's limits.
 */
export function parseSrt(srt: string, newId: () => string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const block of srt.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue;
    const [from = "", to = ""] = lines[at]!.split("-->");
    const start = srtTime(from);
    const end = srtTime(to.trim().split(/\s+/)[0] ?? "");
    const text = stripTags(lines.slice(at + 1).join(" ")).replace(/\{\\[^}]*\}/g, "").replace(/\s+/g, " ").trim().slice(0, LIMITS.captionChars);
    if (start === null || end === null || !text || start >= LIMITS.videoMsMax) continue;
    const endMs = Math.min(LIMITS.videoMsMax, end);
    if (endMs <= start) continue;
    cues.push({ id: newId(), startMs: start, endMs, text });
  }
  return sorted(cues).slice(0, LIMITS.captionCuesMax);
}

/** Writes captions as a SubRip (.srt) file. */
export const formatSrt = (cues: readonly CaptionCue[]): string =>
  sorted([...cues]).map((c, i) => `${i + 1}\n${formatSrtTime(c.startMs)} --> ${formatSrtTime(c.endMs)}\n${c.text}\n`).join("\n");
