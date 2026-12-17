import type { FontSpec, TextCase, TextNode } from "@vash/schema";

/** Applies non-destructive display case (`uppercase`, `lowercase`, `capitalize`) without changing stored `node.content`. */
export function formatTextContent(text: string, transformCase?: TextCase): string {
  switch (transformCase) {
    case "uppercase":
      return text.toLocaleUpperCase();
    case "lowercase":
      return text.toLocaleLowerCase();
    case "capitalize":
      return text.replace(/(^|\s)\S/g, (m) => m.toLocaleUpperCase());
    default:
      return text;
  }
}

/** Width in px of `text` set in `font` at `size`, without letter spacing. The browser passes canvas measureText. */
export type Measure = (text: string, font: FontSpec, size: number) => number;

export interface TextLine {
  text: string;
  /** Offset of the line's top-left from the box's top-left. */
  x: number;
  y: number;
  width: number;
  /** Extra px between words on justified lines. */
  wordSpacing: number;
  /** The list marker ("•", "1.", ...) for the first line of a list paragraph. Drawn in the hanging indent. */
  marker?: string;
}

export interface TextLayout {
  size: number;
  lineHeight: number;
  lines: TextLine[];
  height: number;
  /** The text doesn't fit the box (always false after a successful shrink-to-fit). */
  overflow: boolean;
}

interface RawLine {
  text: string;
  width: number;
  last: boolean;
  broken: boolean;
  para: number;
  marker?: string;
}

/** The hanging indent of a list, in multiples of the laid-out font size. */
/** Hanging indent for bulleted and numbered lists, in multiples of the font size. */
export const LIST_INDENT = 1.6;

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const PLAIN = /^[\x20-\x7e]*$/;

/**
 * Visible characters (grapheme clusters): an emoji with a skin tone, or a Telugu or Devanagari conjunct, is one
 * character however many code units it takes. Lines only break between them, and letter spacing applies once per character.
 */
export function graphemes(s: string): string[] {
  if (PLAIN.test(s)) return s.split("");
  return segmenter ? Array.from(segmenter.segment(s), (g) => g.segment) : Array.from(s);
}

export const graphemeCount = (s: string): number => (PLAIN.test(s) ? s.length : graphemes(s).length);

/** The first `maxChars` visible characters of `s`, never more than `maxUnits` UTF-16 units (the schema's limit), never half a character. */
export function limitText(s: string, maxChars: number, maxUnits: number): string {
  if (PLAIN.test(s)) return s.slice(0, Math.min(maxChars, maxUnits));
  let out = "";
  let count = 0;
  for (const g of graphemes(s)) {
    if (count === maxChars || out.length + g.length > maxUnits) break;
    out += g;
    count++;
  }
  return out;
}

/**
 * Wraps each paragraph (text between "\n") to `maxWidth`. In a list, the first line of each paragraph that has
 * visible text gets a marker, numbered in order; an empty paragraph keeps its line but gets none.
 */
function wrap(node: TextNode, size: number, measure: Measure, maxWidth: number): RawLine[] {
  const width = (s: string) => measure(s, node.font, size) + (node.letterSpacing === 0 ? 0 : node.letterSpacing * graphemeCount(s));
  const list = node.list ?? "none";
  const lines: RawLine[] = [];
  let number = 0;
  let paraIndex = 0;
  for (const paragraph of formatTextContent(node.content, node.transformCase).split("\n")) {
    const first = lines.length;
    const words = paragraph.split(" ").filter((w, i, all) => w !== "" || all.length === 1);
    let current = "";
    const push = (text: string, last: boolean, broken = false) => lines.push({ text, width: width(text), last, broken, para: paraIndex });
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (width(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) push(current, false);
      if (width(word) <= maxWidth) {
        current = word;
        continue;
      }
      // The word alone is wider than the box: break it between characters, at least one per line. The longest
      // prefix that fits is found by binary search (width only grows as characters are added).
      let rest = graphemes(word);
      while (rest.length > 1 && width(rest.join("")) > maxWidth) {
        let lo = 1;
        let hi = rest.length - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (width(rest.slice(0, mid).join("")) <= maxWidth) lo = mid;
          else hi = mid - 1;
        }
        push(rest.slice(0, lo).join(""), false, true);
        rest = rest.slice(lo);
      }
      current = rest.join("");
    }
    push(current, true);
    if (list !== "none" && paragraph.trim() !== "") {
      number++;
      lines[first]!.marker = list === "bullet" ? "•" : list === "check" ? "☐" : `${number}.`;
    }
    paraIndex++;
  }
  return lines;
}

/**
 * Places the wrapped lines. With a list, the text sits in the column right of the hanging indent, and the
 * alignment is within that column, so wrapped lines and centred or right-aligned lines stay inside the box.
 */
function place(node: TextNode, size: number, raw: RawLine[], indent: number): TextLayout {
  const lineHeight = size * node.lineHeight;
  const paraGap = Math.max(0, node.paraGap ?? 0);
  const lastPara = raw.length > 0 ? raw[raw.length - 1]!.para : 0;
  const height = raw.length * lineHeight + lastPara * paraGap;
  const top = (node.height - height) / 2;
  const column = node.width - indent;
  const lines = raw.map((l, i): TextLine => {
    const gaps = l.text.split(" ").length - 1;
    const justify = node.align === "justify" && !l.last && gaps > 0;
    const free = column - l.width;
    const x = node.align === "center" ? free / 2 : node.align === "right" ? free : 0;
    const line: TextLine = { text: l.text, x: indent + (justify ? 0 : x), y: top + i * lineHeight + l.para * paraGap, width: l.width, wordSpacing: justify ? free / gaps : 0 };
    if (l.marker) line.marker = l.marker;
    return line;
  });
  const overflow = height > node.height + 0.01 || raw.some((l) => l.broken);
  return { size, lineHeight, lines, height, overflow };
}

const layout = (node: TextNode, size: number, measure: Measure) => {
  const indent = node.list && node.list !== "none" ? LIST_INDENT * size : 0;
  return place(node, size, wrap(node, size, measure, node.width - indent), indent);
};

const caches = new WeakMap<Measure, WeakMap<TextNode, TextLayout>>();

/**
 * Lays out a text layer inside its box (single style per layer). `fit: "shrink"` finds the largest size
 * ≤ `node.size` whose layout fits by binary search, to 0.5 px. Cached per (measure, node) since nodes
 * are immutable.
 */
export function layoutText(node: TextNode, measure: Measure): TextLayout {
  let cache = caches.get(measure);
  if (!cache) caches.set(measure, (cache = new WeakMap()));
  const hit = cache.get(node);
  if (hit) return hit;

  let result = layout(node, node.size, measure);
  if (node.fit === "shrink" && result.overflow) {
    let lo = 1;
    let hi = node.size;
    let best = layout(node, lo, measure);
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      const attempt = layout(node, mid, measure);
      if (attempt.overflow) hi = mid;
      else {
        lo = mid;
        best = attempt;
      }
    }
    result = best;
  }
  cache.set(node, result);
  return result;
}
