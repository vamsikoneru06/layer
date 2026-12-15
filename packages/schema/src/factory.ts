import { CURRENT_SCHEMA_VERSION, FORMATS, isVideoFormat, VIDEO_FORMATS } from "./constants";
import type { CaptionStyle, Doc, Filters, FormatKey, LayerFx, Scene } from "./types";

export function defaultFilters(): Filters {
  return {
    preset: null,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    tint: 0,
    highlights: 0,
    shadows: 0,
    vignette: 0,
    grain: 0,
    blur: 0,
    sharpen: 0,
  };
}

export interface EmptyDocOptions {
  id: string;
  kind: Doc["kind"];
  title: string;
  format: FormatKey;
  /** Required when format is "custom". */
  size?: { width: number; height: number };
}

export function defaultLayerFx(): LayerFx {
  return { kind: "none", intensity: 0.5, secondary: 0.5, color: "#FFFFFF" };
}

/**
 * The caption look a video starts with: bold white words with a dark outline near the bottom, the
 * spoken word in yellow. `artboardWidth` sets the size so captions read the same on every format.
 */
export function defaultCaptionStyle(artboardWidth = 1080): CaptionStyle {
  return {
    font: { family: "Montserrat", weight: 800, style: "normal" },
    size: Math.round(Math.max(24, Math.min(160, artboardWidth * 0.06))),
    color: "#FFFFFF",
    highlight: "#FFD60A",
    background: null,
    outline: { color: "#000000", width: 6 },
    shadow: true,
    uppercase: false,
    position: "bottom",
    margin: 0.14,
    maxWords: 4,
  };
}

/** A new, empty scene. `current` scenes keep their layers in the document root (see `Scene`). */
export function emptyScene(id: string, name: string, durationMs = 3000): Scene {
  return { id, name, durationMs, root: [], background: { type: "solid", color: "#FFFFFF" }, enter: { kind: "none" }, exit: { kind: "none" } };
}

/** Video formats start as a one-scene timeline; every other format is a still design. */
export function createEmptyDoc(options: EmptyDocOptions): Doc {
  const video = isVideoFormat(options.format);
  const size = options.format === "custom" ? options.size : video ? VIDEO_FORMATS[options.format as keyof typeof VIDEO_FORMATS] : FORMATS[options.format as keyof typeof FORMATS];
  if (!size) throw new Error("custom format requires a size");
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: options.id,
    kind: options.kind,
    meta: { title: options.title, category: null, tags: [], format: options.format },
    artboard: { width: size.width, height: size.height, background: { type: "solid", color: "#FFFFFF" } },
    root: [],
    nodes: {},
    assets: {},
    video: video ? { scenes: [{ ...emptyScene("scene-1", "Scene 1"), background: null }], current: 0, layers: {} } : null,
  };
}
