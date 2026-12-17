import { LIMITS, type TextNode } from "@vash/schema";

export type Case = "upper" | "title" | "lower" | "sentence";

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "per", "the", "to", "via"]);

/** Rewrites text in a case (`upper`, smart editorial `title`, `lower`, or `sentence`). */
export function changeCase(text: string, to: Case): string {
  if (to === "upper") return text.toLocaleUpperCase();
  if (to === "lower") return text.toLocaleLowerCase();
  if (to === "sentence") {
    return text.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, lead: string, ch: string) => lead + ch.toLocaleUpperCase());
  }
  const words = text.toLocaleLowerCase().split(/(\s+)/);
  let wordIndex = 0;
  const totalWords = words.filter((w) => /\S/.test(w)).length;
  return words
    .map((part) => {
      if (!/\S/.test(part)) return part;
      const isEdge = wordIndex === 0 || wordIndex === totalWords - 1;
      wordIndex++;
      if (!isEdge && SMALL_WORDS.has(part)) return part;
      return part.replace(/(^|[-("'“‘])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toLocaleUpperCase());
    })
    .join("");
}

/** A one-click look for a text layer. Sizes are a share of the design's shorter side, like inserted text. */
export interface TextPreset {
  name: string;
  family: string;
  weight: number;
  style?: "normal" | "italic";
  size: number;
  lineHeight: number;
  letterSpacing: number;
}

export const TEXT_PRESETS: readonly TextPreset[] = [
  { name: "Title", family: "Archivo Black", weight: 400, size: 0.11, lineHeight: 1, letterSpacing: -1 },
  { name: "Heading", family: "Poppins", weight: 700, size: 0.08, lineHeight: 1.1, letterSpacing: 0 },
  { name: "Subhead", family: "Poppins", weight: 500, size: 0.05, lineHeight: 1.2, letterSpacing: 0 },
  { name: "Body", family: "Inter", weight: 400, size: 0.032, lineHeight: 1.45, letterSpacing: 0 },
  { name: "Caption", family: "Inter", weight: 600, size: 0.022, lineHeight: 1.3, letterSpacing: 2 },
  { name: "Quote", family: "Playfair Display", weight: 400, style: "italic", size: 0.05, lineHeight: 1.25, letterSpacing: 0 },
];

/** The fields a preset changes, sized for this design. */
export function presetPatch(p: TextPreset, artboard: { width: number; height: number }): Pick<TextNode, "font" | "size" | "lineHeight" | "letterSpacing"> {
  return {
    font: { family: p.family, weight: p.weight, style: p.style ?? "normal" },
    size: Math.min(LIMITS.fontSizeMax, Math.max(LIMITS.fontSizeMin, Math.round(Math.min(artboard.width, artboard.height) * p.size))),
    lineHeight: p.lineHeight,
    letterSpacing: p.letterSpacing,
  };
}
