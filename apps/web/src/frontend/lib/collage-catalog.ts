import type { ShapeSpec } from "@vash/engine";
import type { TextureKind } from "@vash/schema";

/**
 * Collage pieces for the Elements panel: tape, torn paper, tickets, hand-drawn marks and print textures. All are plain
 * shape layers (paths in a 0 to 1 unit box, like the shape catalogue), so they stay editable: recolour, resize, retilt.
 * Seed templates use the same paths.
 */

/** Washi tape: a strip with zigzag cut ends. */
export const WASHI_PATH =
  "M0.04 0 L0.96 0 L1 0.1 L0.96 0.2 L1 0.3 L0.96 0.4 L1 0.5 L0.96 0.6 L1 0.7 L0.96 0.8 L1 0.9 L0.96 1 L0.04 1 L0 0.9 L0.04 0.8 L0 0.7 L0.04 0.6 L0 0.5 L0.04 0.4 L0 0.3 L0.04 0.2 L0 0.1Z";

/** A strip of paper torn along its top and bottom edges. */
export const TORN_STRIP_PATH =
  "M0 0.052 L0.036 0.035 L0.071 0.085 L0.107 0.027 L0.143 0.074 L0.179 0.057 L0.214 0.026 L0.25 0.071 L0.286 0.024 L0.321 0.063 L0.357 0.027 L0.393 0.029 L0.429 0.062 L0.464 0.103 L0.5 0.032 L0.536 0.042 L0.571 0.083 L0.607 0.115 L0.643 0.078 L0.679 0.06 L0.714 0.118 L0.75 0.025 L0.786 0.106 L0.821 0.049 L0.857 0.034 L0.893 0.032 L0.929 0.051 L0.964 0.102 L1 0.038 L1 0.938 L0.964 0.944 L0.929 0.917 L0.893 0.935 L0.857 0.886 L0.821 0.886 L0.786 0.901 L0.75 0.948 L0.714 0.923 L0.679 0.911 L0.643 0.939 L0.607 0.925 L0.571 0.91 L0.536 0.959 L0.5 0.95 L0.464 0.904 L0.429 0.937 L0.393 0.933 L0.357 0.968 L0.321 0.953 L0.286 0.909 L0.25 0.978 L0.214 0.892 L0.179 0.922 L0.143 0.956 L0.107 0.895 L0.071 0.929 L0.036 0.884 L0 0.947Z";

/** A scrap of paper torn on all four sides. */
export const TORN_SCRAP_PATH =
  "M0.03 0.038 L0.108 0.029 L0.187 0.044 L0.265 0.016 L0.343 0.035 L0.422 0.03 L0.5 0.029 L0.578 0.023 L0.657 0.042 L0.735 0.047 L0.813 0.024 L0.892 0.033 L0.953 0.03 L0.985 0.097 L0.982 0.164 L1 0.231 L0.991 0.299 L0.964 0.366 L0.969 0.433 L0.983 0.5 L0.951 0.567 L0.973 0.634 L0.958 0.701 L0.956 0.769 L0.953 0.836 L0.988 0.903 L0.97 0.956 L0.892 0.962 L0.813 0.97 L0.735 0.994 L0.657 0.954 L0.578 0.972 L0.5 0.977 L0.422 0.994 L0.343 0.991 L0.265 0.993 L0.187 0.964 L0.108 0.971 L0.018 0.97 L0.044 0.903 L0.048 0.836 L0.008 0.769 L0.009 0.701 L0.012 0.634 L0.012 0.567 L0.024 0.5 L0.029 0.433 L0.013 0.366 L0 0.299 L0.021 0.231 L0.018 0.164 L0.028 0.097Z";

/** A ticket stub with a round notch in each end. */
export const TICKET_PATH = "M0 0L1 0L1 0.36Q0.9 0.36 0.9 0.5Q0.9 0.64 1 0.64L1 1L0 1L0 0.64Q0.1 0.64 0.1 0.5Q0.1 0.36 0 0.36Z";

/** A looping pen underline. */
export const SCRIBBLE_PATH =
  "M0.02 0.6 C0.08 0.05 0.15 0.15 0.1 0.6 C0.06 0.95 0.11 0.95 0.15 0.55 C0.19 0.05 0.26 0.15 0.21 0.6 C0.17 0.95 0.22 0.95 0.26 0.55 C0.3 0.05 0.37 0.15 0.32 0.6 C0.28 0.95 0.33 0.95 0.37 0.55 C0.41 0.05 0.48 0.15 0.43 0.6 C0.39 0.95 0.44 0.95 0.48 0.55 C0.52 0.05 0.59 0.15 0.54 0.6 C0.5 0.95 0.55 0.95 0.59 0.55 C0.63 0.05 0.7 0.15 0.65 0.6 C0.61 0.95 0.66 0.95 0.7 0.55 C0.74 0.05 0.81 0.15 0.76 0.6 C0.72 0.95 0.77 0.95 0.81 0.55 C0.85 0.05 0.92 0.15 0.87 0.6 C0.83 0.95 0.88 0.95 0.92 0.55";

/** A pen circle drawn in one stroke that overshoots where it started. */
export const PEN_CIRCLE_PATH =
  "M0.62 0.04C0.32 0 0.04 0.18 0.03 0.5C0.02 0.82 0.32 0.98 0.55 0.97C0.8 0.96 0.98 0.78 0.97 0.48C0.96 0.2 0.7 0.06 0.4 0.1C0.3 0.12 0.24 0.16 0.2 0.2";

/** A curved pen arrow pointing up and right. */
export const PEN_ARROW_PATH = "M0.04 0.9C0.2 0.4 0.55 0.15 0.92 0.22M0.92 0.22L0.7 0.06M0.92 0.22L0.76 0.42";

/** A five-point star drawn by hand, a little uneven. */
export const PEN_STAR_PATH = "M0.5 0 L0.626 0.346 L0.976 0.365 L0.703 0.586 L0.8 0.933 L0.5 0.719 L0.192 0.944 L0.294 0.587 L0.003 0.359 L0.372 0.344Z";

/** A four-point sparkle with curved sides. */
export const SPARKLE_PATH = "M0.5 0Q0.56 0.44 1 0.5Q0.56 0.56 0.5 1Q0.44 0.56 0 0.5Q0.44 0.44 0.5 0Z";

/** A six-arm asterisk, for stamping as a stroke. */
export const ASTERISK_PATH = "M0.5 0.02L0.5 0.98M0.08 0.26L0.92 0.74M0.08 0.74L0.92 0.26";

export interface CollagePiece {
  id: string;
  spec: ShapeSpec;
}

const INK = "#1C1C1E";
const solid = (color: string) => ({ type: "solid" as const, color });
const path = (d: string) => ({ kind: "path" as const, d });

/** Tape, paper and tickets. */
export const PAPER_PIECES: readonly CollagePiece[] = [
  {
    id: "washi-tape",
    spec: { name: "Washi tape", geometry: path(WASHI_PATH), width: 360, height: 84, fill: solid("#E8A598"), stroke: null, opacity: 0.85, rotation: -6 },
  },
  {
    id: "masking-tape",
    spec: { name: "Masking tape", geometry: path(WASHI_PATH), width: 300, height: 78, fill: solid("#E6DCC3"), stroke: null, opacity: 0.9, rotation: 4, texture: { kind: "paper", color: "#8A7A5C", scale: 0.6 } },
  },
  {
    id: "torn-strip",
    spec: { name: "Torn paper strip", geometry: path(TORN_STRIP_PATH), width: 720, height: 170, fill: solid("#F4EFE6"), stroke: null, rotation: -2, texture: { kind: "paper", color: "#A89A82", scale: 1 } },
  },
  {
    id: "torn-scrap",
    spec: { name: "Torn paper scrap", geometry: path(TORN_SCRAP_PATH), width: 420, height: 480, fill: solid("#C9A77C"), stroke: null, rotation: 3, texture: { kind: "paper", color: "#6E5233", scale: 1 } },
  },
  {
    id: "ticket",
    spec: { name: "Ticket stub", geometry: path(TICKET_PATH), width: 440, height: 200, fill: solid("#F2E6C9"), stroke: null, rotation: -5, texture: { kind: "grain", color: "#7A6A4F", scale: 1 } },
  },
];

/**
 * Hand-drawn marks and stamps, drawn as strokes so their colour and weight can change. Like the tape, they insert with
 * a normal blend so they show on dark designs too; Multiply gives an inked look on paper.
 */
export const MARK_PIECES: readonly CollagePiece[] = [
  { id: "pen-underline", spec: { name: "Pen underline", geometry: path(SCRIBBLE_PATH), width: 520, height: 80, fill: null, stroke: { color: INK, width: 5 } } },
  { id: "pen-circle", spec: { name: "Pen circle", geometry: path(PEN_CIRCLE_PATH), width: 420, height: 260, fill: null, stroke: { color: INK, width: 6 } } },
  { id: "pen-arrow", spec: { name: "Pen arrow", geometry: path(PEN_ARROW_PATH), width: 300, height: 200, fill: null, stroke: { color: INK, width: 6 } } },
  { id: "pen-star", spec: { name: "Pen star", geometry: path(PEN_STAR_PATH), width: 200, height: 200, fill: null, stroke: { color: INK, width: 6 }, rotation: 8 } },
  { id: "sparkle", spec: { name: "Sparkle", geometry: path(SPARKLE_PATH), width: 160, height: 160, fill: solid(INK), stroke: null } },
  { id: "asterisk", spec: { name: "Asterisk", geometry: path(ASTERISK_PATH), width: 160, height: 160, fill: null, stroke: { color: INK, width: 10 } } },
  {
    id: "stamp-ring",
    spec: { name: "Stamp ring", geometry: { kind: "ellipse" }, width: 260, height: 260, fill: null, stroke: { color: "#C2362B", width: 8, dash: "dashed" }, rotation: -12 },
  },
];

/** Default opacity of each full-bleed texture layer: strong enough to read, light enough to sit behind type. */
const TEXTURE_OPACITY: Record<TextureKind, number> = {
  grain: 0.16,
  halftone: 0.12,
  paper: 0.18,
  scanlines: 0.1,
  linen: 0.14,
  stipple: 0.15,
  contour: 0.14,
  wood: 0.16,
  terrazzo: 0.14,
  "noise-heavy": 0.2,
};
const TEXTURE_NAMES: Record<TextureKind, string> = {
  grain: "Film grain",
  halftone: "Halftone",
  paper: "Paper fibre",
  scanlines: "Scan lines",
  linen: "Linen weave",
  stipple: "Stipple ink",
  contour: "Contour waves",
  wood: "Woodgrain",
  terrazzo: "Terrazzo chips",
  "noise-heavy": "Heavy noise",
};

/** Textures and washes cover the whole page, on top, and multiply into what is under them. */
export const TEXTURE_PIECES: readonly CollagePiece[] = [
  ...(["grain", "halftone", "paper", "scanlines"] as const).map((kind) => ({
    id: `texture-${kind}`,
    spec: {
      name: TEXTURE_NAMES[kind],
      geometry: { kind: "rect" as const, cornerRadius: 0 },
      width: 1000,
      height: 1000,
      fill: null,
      stroke: null,
      texture: { kind, color: INK, scale: 1 },
      opacity: TEXTURE_OPACITY[kind],
      blend: "multiply" as const,
      fullBleed: true,
    },
  })),
  {
    id: "colour-wash",
    spec: { name: "Colour wash", geometry: { kind: "rect", cornerRadius: 0 }, width: 1000, height: 1000, fill: solid("#E9C46A"), stroke: null, opacity: 0.35, blend: "multiply", fullBleed: true },
  },
];
