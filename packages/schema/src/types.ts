/**
 * The VASH document format (schemaVersion 3).
 *
 * Rules that keep the format safe and predictable:
 * - Every key is required; "absent" is expressed as `null`. The optional keys (`shadow`, `alt`, `blend`, `glow`, `innerShadow`,
 *   `stroke.dash`, `stroke.cap`, the shape `texture`, the filter `duotone` and `pixelate`, the text `outline`, `highlight`,
 *   `list`, `curve` and `fill`, the group `mask`, the frame and sticker `dieCut`, and the frame `erase`) may be omitted;
 *   designs and templates written before they existed stay valid.
 * - Layers live in a flat `nodes` map; `root` and `group.children` hold IDs.
 * - Assets are referenced by ID only. The document never contains a URL.
 * - Filters are parameters; pixels are never baked into the document.
 */

export type NodeId = string;
export type AssetId = string;

/** `#RRGGBB` or `#RRGGBBAA`. */
export type Color = string;

export type StaticFormatKey =
  | "ig-post"
  | "ig-portrait"
  | "ig-story"
  | "yt-thumbnail"
  | "poster"
  | "invitation"
  | "presentation"
  | "yt-banner"
  | "linkedin-banner"
  | "x-header"
  | "fb-cover"
  | "document";
export type VideoFormatKey = "video-vertical" | "video-landscape";
export type FormatKey = StaticFormatKey | VideoFormatKey | "custom";

export type Lock = "free" | "content-only" | "locked";

/**
 * A fill. `image` is a photo covering the artboard (cover fit, centred); only the artboard background may hold one.
 * It refers to a photo in `Doc.assets`, like a frame does.
 */
export type GradientStop = { offset: number; color: Color };

/** A repeating pattern drawn in vectors, so it stays sharp at every size. */
export type PatternKind =
  | "stripes"
  | "dots"
  | "checks"
  | "grid"
  | "waves"
  | "chevron"
  | "crosshatch"
  | "polka"
  | "bricks"
  | "diagonal";

/**
 * `radial` spreads from the centre to the farthest corner; `conic` sweeps round the centre starting at `angle`
 * (0° up, clockwise). A pattern repeats `color` marks every `scale` × 24 px over `background`, turned by `angle`.
 */
export type Fill =
  | { type: "solid"; color: Color }
  | { type: "linear"; angle: number; stops: GradientStop[] }
  | { type: "radial"; stops: GradientStop[] }
  | { type: "conic"; angle: number; stops: GradientStop[] }
  | { type: "pattern"; pattern: PatternKind; color: Color; background: Color; scale: number; angle: number }
  | { type: "image"; assetId: AssetId; fit: "cover" };

export interface Transform {
  x: number;
  y: number;
  /** Degrees, clockwise, about the node centre. */
  rotation: number;
  scaleX: number;
  scaleY: number;
  /** Optional: skew angles in degrees (-75 to 75). Omit or 0 for none. */
  skewX?: number;
  skewY?: number;
}

export interface Shadow {
  color: Color;
  /** Blur radius in document pixels. */
  blur: number;
  offsetX: number;
  offsetY: number;
}

/** How a layer mixes with what is under it (Canvas2D composite operations). Omit for `normal`. */
export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity";

interface BaseNode {
  id: NodeId;
  name: string;
  transform: Transform;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  lock: Lock;
  /** Optional: omit or `null` for no shadow. */
  shadow?: Shadow | null;
  /** Optional: alt text for the node, plain text without control characters. */
  alt?: string;
  /** Optional: blend mode. Omit for `normal`. */
  blend?: BlendMode;
  /** Optional: a soft coloured light around the layer. Omit or `null` for none. */
  glow?: { color: Color; blur: number } | null;
  /** Optional: a shadow cast inside the layer's outline (shapes and photo frames). Omit or `null` for none. */
  innerShadow?: Shadow | null;
}

/** An outline that follows a sticker's or photo's see-through edge, like a die-cut sticker. */
export interface DieCut {
  color: Color;
  /** Width in document pixels. */
  width: number;
}

/**
 * One brush stroke of the photo eraser. `points` are x, y pairs as fractions of the photo's own size (so the stroke
 * stays on the photo when it is moved or zoomed in its frame); `size` is the brush width as a fraction of the photo's
 * width. A `restore` stroke paints back what earlier strokes erased.
 */
export interface EraseStroke {
  restore: boolean;
  size: number;
  points: number[];
}

export type RetouchKind = "blur" | "pixelate" | "restore";

/**
 * One brush stroke painting blur or pixelate over a photo (`restore` clears both back to sharp).
 * `points` are x, y pairs as fractions of the photo's own size; `size` is brush width as a fraction of photo width.
 */
export interface RetouchStroke {
  kind: RetouchKind;
  size: number;
  points: number[];
}

/** Path data is in unit-box coordinates (0..1 on both axes) and scaled to the node size. */
export type FrameShape =
  | { kind: "rect"; cornerRadius: number; corners?: [number, number, number, number] }
  | { kind: "ellipse" }
  | { kind: "path"; d: string };

export type SelectiveRange = "reds" | "yellows" | "greens" | "cyans" | "blues" | "magentas";

export interface SelectiveAdjust {
  hue: number;
  saturation: number;
  lightness: number;
}

/** Removes a solid screen colour (green/blue screen) from a photo or video clip. */
export interface ChromaKey {
  color: Color;
  tolerance: number;
  softness: number;
}

/** Optional split toning: independent shadow and highlight colour tints with balance (`-1..1`). */
export interface SplitTone {
  highlights: Color;
  shadows: Color;
  balance: number;
}

export interface Filters {
  preset: string | null;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  highlights: number;
  shadows: number;
  vignette: number;
  grain: number;
  blur: number;
  sharpen: number;
  /** Optional: maps light and dark tones to two colours, or omit / `null` for off. */
  duotone?: { light: Color; dark: Color } | null;
  /** Optional: block size slider from 0 (off) to 100. Omit for off. */
  pixelate?: number;
  /** Optional: per-colour-range hue/saturation/lightness tweaks (-1..1). */
  selective?: Partial<Record<SelectiveRange, SelectiveAdjust>> | null;
  /** Optional: chroma key colour removal. */
  chromaKey?: ChromaKey | null;
  /** Optional: split toning for highlights and shadows. */
  splitTone?: SplitTone | null;
  /** Optional: chromatic aberration RGB shift (0..1). */
  chromatic?: number;
  /** Optional: posterize colour levels (0 = off, or 2..16). */
  posterize?: number;
  /** Optional: black/white ink threshold cutoff (0..1) or null for off. */
  threshold?: number | null;
  /** Optional: invert photo colours. */
  invert?: boolean;
  /** Optional: sepia tone strength (0..1). */
  sepia?: number;
  /** Optional: input levels (black point 0..0.9, gamma 0.2..3, white point 0.1..1). */
  levels?: { black: number; gamma: number; white: number } | null;
  /** Optional: horizontal miniature tilt-shift blur strip (`y` 0..1, `band` 0.05..0.8, `blur` 0..1). */
  tiltShift?: { y: number; band: number; blur: number } | null;
  /** Optional: Risograph halftone dot density (`0` off, `4..64`). */
  halftone?: number;
  /** Optional: horizontal RGB glitch slice displacement (`0..1`). */
  glitch?: number;
  /** Optional: hue rotation in degrees (`-180..180`). */
  hueRotate?: number;
  /** Optional: soft vignette edge transparency fade (`0..1`). */
  edgeFade?: number;
  /** Optional: custom colour for vignette darkening/tinting. */
  vignetteColor?: Color | null;
  /** Optional: fade film black point lift (0..1). */
  matteLift?: number;
  /** Optional: skin-safe saturation boost (-1..1). */
  vibrance?: number;
  /** Optional: monochrome colour wash overlay or null for off. */
  tintWash?: Color | null;
  /** Optional: radial zoom/spotlight focus vignette (0..1). */
  radialFocus?: number;
}

export interface FrameContent {
  assetId: AssetId;
  /** Offset of the photo centre from the frame centre, in frame pixels. */
  offsetX: number;
  offsetY: number;
  /** Photo scale relative to "cover" fit (1 = exactly covers the frame). */
  scale: number;
}

export interface FrameNode extends BaseNode {
  type: "frame";
  shape: FrameShape;
  content: FrameContent | null;
  filters: Filters;
  placeholder: boolean;
  /** Optional: stroke border around the frame edge. Omit or `null` for none. */
  border?: { color: Color; width: number } | null;
  /** Optional: die-cut outline around the photo's see-through edge. Omit or `null` for none. */
  dieCut?: DieCut | null;
  /** Optional: eraser and restore strokes over the photo, in order. Omit for none. */
  erase?: EraseStroke[];
  /** Optional: blur and pixelate brush strokes over the photo, in order. Omit for none. */
  retouch?: RetouchStroke[];
}

export interface FontSpec {
  family: string;
  weight: number;
  style: "normal" | "italic";
  /** Optional: a font file the owner uploaded (an asset of kind "font"), used instead of the built-in family. */
  assetId?: AssetId;
}

export type TextList = "none" | "bullet" | "number" | "check";
export type TextCase = "none" | "uppercase" | "lowercase" | "capitalize";
export type TextDecoration = "none" | "underline" | "strike";

export interface AutoLayout {
  direction: "row" | "column";
  gap: number;
  padding: number;
  align: "start" | "center" | "end";
}

/** 3D block extrusion behind a shape or text layer. */
export interface Extrude {
  depth: number;
  angle: number;
  color: Color;
}

export interface TextNode extends BaseNode {
  type: "text";
  content: string;
  font: FontSpec;
  size: number;
  color: Color;
  align: "left" | "center" | "right" | "justify";
  lineHeight: number;
  letterSpacing: number;
  fit: "none" | "shrink";
  maxChars: number | null;
  /** Optional: text outline, or omit / `null` for none. */
  outline?: { color: Color; width: number } | null;
  /** Optional: background highlight behind the text, or omit / `null` for none. */
  highlight?: { color: Color; padding?: number; radius?: number } | null;
  /** Optional: list markers per line. Omit for none. */
  list?: TextList;
  /** Optional: non-destructive case transform applied at render time. */
  transformCase?: TextCase;
  /** Optional: underline or strikethrough text decoration. */
  decoration?: TextDecoration;
  /** Optional: arch (positive) or smile (negative) curve, -100 to 100. Omit for straight text. */
  curve?: number;
  /** Optional: a gradient or pattern for the letters, used instead of `color`. Omit or `null` for the plain colour. */
  fill?: Fill | null;
  /** Optional: 3D extrusion behind letters. Omit or `null` for none. */
  extrude?: Extrude | null;
  /** Optional: extra vertical spacing (px) between paragraphs separated by newlines. */
  paraGap?: number;
  /** Optional: renders lowercase letters in small capitals. */
  smallCaps?: boolean;
}

export type ShapeGeometry =
  | { kind: "rect"; cornerRadius: number; corners?: [number, number, number, number] }
  | { kind: "ellipse" }
  | { kind: "polygon"; sides: number }
  | { kind: "path"; d: string };

export type StrokeDash = "solid" | "dashed" | "dotted" | "long-dash" | "dash-dot" | "morse";

/** Arrowhead or marker rendered at the start or end of a shape path stroke. */
export type StrokeArrow = "none" | "arrow" | "triangle" | "dot" | "diamond";

/** How corners look where two stroke segments meet. */
export type StrokeJoin = "miter" | "round" | "bevel";

/** How a stroke's ends and corners look: square-cut (`butt`, the default) or rounded, as a pen draws. */
export type StrokeCap = "butt" | "round";

export type TextureKind = "grain" | "halftone" | "paper" | "scanlines" | "linen" | "stipple" | "contour" | "wood" | "terrazzo" | "noise-heavy";

/**
 * A printed-matter texture painted inside the shape's outline, over its fill. Generated from a fixed seed, so it looks
 * the same every time and needs no image. `scale` sizes the pattern (1 = default grain size).
 */
export interface Texture {
  kind: TextureKind;
  color: Color;
  scale: number;
}

export interface ShapeNode extends BaseNode {
  type: "shape";
  geometry: ShapeGeometry;
  fill: Fill | null;
  /** `dash` is optional and defaults to solid; `cap` to butt; `startArrow`/`endArrow` to none. */
  stroke: { color: Color; width: number; dash?: StrokeDash; cap?: StrokeCap; join?: StrokeJoin; dashOffset?: number; startArrow?: StrokeArrow; endArrow?: StrokeArrow } | null;
  /** Optional: a texture over the fill. Omit or `null` for none. */
  texture?: Texture | null;
  /** Optional: 3D extrusion behind the shape. Omit or `null` for none. */
  extrude?: Extrude | null;
}

export interface StickerNode extends BaseNode {
  type: "sticker";
  assetId: AssetId;
  /** Optional: die-cut outline around the sticker. Omit or `null` for none. */
  dieCut?: DieCut | null;
}

export interface GroupNode extends BaseNode {
  type: "group";
  children: NodeId[];
  /** Optional: the bottom child is a mask, and the other children show only inside it. Omit for a plain group. */
  mask?: boolean;
  /** Optional: stacks children along a row or column automatically. */
  layout?: AutoLayout | null;
}

export type ChartKind = "bar" | "line" | "pie" | "donut";

/** A chart drawn from its data, so it stays editable. Colours repeat when there are more values than colours. */
export interface ChartNode extends BaseNode {
  type: "chart";
  chart: ChartKind;
  data: Array<{ label: string; value: number }>;
  colors: Color[];
  /** Colour of the labels, values and axis. */
  textColor: Color;
  font: FontSpec;
  /** Show each value's label (under a bar or point, beside a slice). */
  labels: boolean;
  /** Show each value as a number. */
  values: boolean;
}

/** An editable grid of text cells with optional header styling and alternating row fills. */
export interface TableNode extends BaseNode {
  type: "table";
  rows: string[][];
  headerRow: boolean;
  headerFill: Color;
  headerTextColor: Color;
  cellFill: Color;
  altRowFill: Color | null;
  textColor: Color;
  borderColor: Color;
  borderWidth: number;
  font: FontSpec;
  fontSize: number;
  align: "left" | "center" | "right";
}

export type Node = FrameNode | TextNode | ShapeNode | StickerNode | GroupNode | ChartNode | TableNode;
export type NodeType = Node["type"];

export type ImageMime = "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/svg+xml";
export type VideoMime = "video/mp4" | "video/webm";
/** MP3, M4A (AAC), WAV and Ogg (Vorbis or Opus). */
export type AudioMime = "audio/mpeg" | "audio/mp4" | "audio/wav" | "audio/ogg";
/** A font file: TrueType, OpenType or WOFF2. */
export type FontMime = "font/ttf" | "font/otf" | "font/woff2";
export type AssetMime = ImageMime | VideoMime | AudioMime | FontMime;

export interface ImageAssetRef {
  id: AssetId;
  kind: "photo" | "sticker";
  mime: ImageMime;
  width: number;
  height: number;
}

/** A short video clip. It fills a frame like a photo and plays while its scene is on screen. */
export interface VideoAssetRef {
  id: AssetId;
  kind: "video";
  mime: VideoMime;
  width: number;
  height: number;
  /** Length of the clip, in milliseconds. */
  durationMs: number;
}

/** An uploaded sound file (music, a voice-over) that an audio track of a video design plays. */
export interface AudioAssetRef {
  id: AssetId;
  kind: "audio";
  mime: AudioMime;
  /** Length of the file, in milliseconds. */
  durationMs: number;
}

/** An uploaded font file. It has no picture or length; a text layer uses it by id. */
export interface FontAssetRef {
  id: AssetId;
  kind: "font";
  mime: FontMime;
}

export type AssetRef = ImageAssetRef | VideoAssetRef | AudioAssetRef | FontAssetRef;
/** An asset with a picture: what frames, stickers and backgrounds show. */
export type VisualAssetRef = ImageAssetRef | VideoAssetRef;

/**
 * How a scene comes in or goes out. Transitions play against black (or dissolve/wipe/zoom/blur):
 * "fade" fades from or to black, "slide" moves the scene in/out, "dissolve" cross-blends opacity,
 * "wipe" reveals/hides with an edge sweep, "zoom" scales from/to a focal point, "blur" fades with blur.
 */
export type Transition =
  | { kind: "none" }
  | { kind: "fade"; durationMs: number }
  | { kind: "dissolve"; durationMs: number }
  | { kind: "blur"; durationMs: number }
  | { kind: "slide"; direction: "left" | "right" | "up" | "down"; durationMs: number }
  | { kind: "wipe"; direction: "left" | "right" | "up" | "down"; durationMs: number }
  | { kind: "zoom"; direction: "in" | "out"; durationMs: number }
  | { kind: "iris"; durationMs: number }
  | { kind: "flip"; direction: "horizontal" | "vertical"; durationMs: number };

/**
 * One scene of a video: a page-like canvas shown for `durationMs`.
 * The scene being edited (`VideoTimeline.current`) keeps its layers in `Doc.root` and its
 * background in `Doc.artboard.background`, so every editing tool works on it unchanged; for that
 * scene `root` is empty and `background` is null. Every other scene holds its own.
 */
export interface Scene {
  id: string;
  name: string;
  durationMs: number;
  root: NodeId[];
  background: Fill | null;
  enter: Transition;
  exit: Transition;
  /** Optional director script or stage notes for the scene. */
  notes?: string;
}

/**
 * How a layer moves when it appears in its scene ("in") or before the scene ends ("out").
 * "typewriter" is for text: the letters appear one by one (and, as "out", disappear from the end).
 */
export type MotionKind =
  | "none"
  | "fade"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "zoom-in"
  | "zoom-out"
  | "pop"
  | "typewriter"
  | "blur"
  | "flip"
  | "bounce"
  | "wipe";

/** A motion that repeats for the whole scene, on top of the in and out motions. */
export type LoopKind = "pulse" | "float" | "spin" | "wiggle" | "swing" | "heartbeat";

export type EasingKind = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "spring";

export interface LayerMotion {
  kind: MotionKind;
  durationMs: number;
  /** "in": wait this long after the layer appears. "out": finish this long before the layer ends. */
  delayMs: number;
  /** Easing curve for the motion. Absent defaults to ease-out. */
  easing?: EasingKind;
}

export interface LayerAnimation {
  in: LayerMotion;
  out: LayerMotion;
  /** Absent means no loop. */
  loop?: LoopKind;
}

/** When a layer is visible inside its scene, in scene-local milliseconds. */
export interface LayerTiming {
  startMs: number;
  /** Null means visible until the end of the scene. */
  endMs: number | null;
}

/** A keyframed property snapshot at `timeMs` inside the layer's scene. */
export interface LayerKeyframe {
  id: string;
  timeMs: number;
  x?: number;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  opacity?: number;
  easing?: EasingKind;
}

/** How a video clip in a frame plays. */
export interface ClipSettings {
  /** Where in the clip playback starts. */
  trimStartMs: number;
  /** Where playback stops (or loops back); null for the clip's end. */
  trimEndMs: number | null;
  /** 1 is normal speed. */
  speed: number;
  /** Start again from `trimStartMs` when the clip ends before the scene does; otherwise hold the last frame. */
  loop: boolean;
  /** The clip's own sound, 0 (muted) to 1. Absent means 1. */
  volume?: number;
  /** Play the trimmed window backwards from end to start. */
  reversed?: boolean;
  /** When set, hold this frame timestamp (in source media ms) for the scene. */
  freezeAtMs?: number | null;
}

/** A slow move across a frame's photo or clip over its whole scene (the "Ken Burns" look). */
export type CameraKind = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "pan-up" | "pan-down";

export interface CameraMove {
  kind: CameraKind;
  /** How far it goes: extra zoom as a fraction (0.2 is 20% closer), which pans also use as room to move. */
  amount: number;
}

/** A smooth path in artboard pixel offsets that a layer travels along during its scene. */
export interface MotionPath {
  points: Array<{ x: number; y: number }>;
  durationMs: number;
  delayMs: number;
  orient: boolean;
  ease: EasingKind;
}

/** Video-only settings of one layer (keyed by node id in `VideoTimeline.layers`). */
export interface LayerSettings {
  animation: LayerAnimation | null;
  clip: ClipSettings | null;
  /** For frames with a photo or clip. Absent means none. */
  camera?: CameraMove | null;
  /** When the layer enters/exits inside its scene. Absent means the full scene. */
  timing?: LayerTiming | null;
  /** Keyframe animation points in scene-local ms. */
  keyframes?: LayerKeyframe[];
  /** Optional motion path the layer follows. */
  motionPath?: MotionPath | null;
}

/** Optical, lens, glitch and stylize effects (keyed by node id or scene id). */
export type FxKind =
  | "none"
  | "glow"
  | "halation"
  | "streak"
  | "prism"
  | "rays"
  | "glitch"
  | "scanlines"
  | "kaleido"
  | "shake"
  | "film"
  | "duotone"
  | "mosaic"
  | "halftone"
  | "leak"
  | "vhs"
  | "vignette"
  | "zoomblur"
  | "neon"
  | "snow"
  | "rain"
  | "confetti"
  | "chromakey"
  | "pixelate"
  | "sepia"
  | "invert"
  | "posterize"
  | "letterbox"
  | "rgb-split"
  | "vignette-pulse";

export interface LayerFx {
  kind: FxKind;
  intensity: number;
  secondary: number;
  color: Color;
}

export type SfxPresetId =
  | "whoosh"
  | "pop"
  | "click"
  | "shutter"
  | "chime"
  | "ding"
  | "riser"
  | "impact"
  | "bass-drop"
  | "swipe"
  | "sparkle"
  | "glitch-zap"
  | "typewriter"
  | "notify"
  | "swoosh-out"
  | "drum-hit"
  | "heartbeat"
  | "coin"
  | "camera-flash"
  | "error"
  | "level-up"
  | "tick-tock";

export interface SfxCue {
  id: string;
  preset: SfxPresetId;
  name: string;
  timeMs: number;
  volume: number;
}

/** One spoken word of a caption, timed in video milliseconds. */
export interface CaptionWord {
  text: string;
  startMs: number;
  endMs: number;
}

/** One caption on screen from `startMs` to `endMs` (video time, across scenes). */
export interface CaptionCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  /**
   * When each word is spoken, from speech recognition, for the "highlight the word being spoken"
   * look. Absent after the text is edited by hand; the words are then timed evenly across the cue.
   */
  words?: CaptionWord[];
}

/** Where captions sit: near the top, in the middle or near the bottom of the video. */
export type CaptionPosition = "top" | "middle" | "bottom";

/** The look of every caption in a video. Sizes are in artboard pixels. */
export interface CaptionStyle {
  font: FontSpec;
  size: number;
  color: Color;
  /** Colour of the word being spoken, or null to keep every word in `color`. */
  highlight: Color | null;
  /** A rounded box behind each line, or null for none. */
  background: Color | null;
  /** An outline around the letters, or null for none. */
  outline: { color: Color; width: number } | null;
  shadow: boolean;
  uppercase: boolean;
  position: CaptionPosition;
  /** Space between the captions and the top or bottom edge, as a fraction of the video's height. */
  margin: number;
  /** Most words shown at once. Used when captions are made or re-split. */
  maxWords: number;
}

export interface Captions {
  style: CaptionStyle;
  cues: CaptionCue[];
}

/**
 * A sound file playing under the whole video, independent of scenes: from `startMs` on the timeline it
 * plays the file from `trimStartMs` to `trimEndMs`, then stops or (with `loop`) starts that part again.
 */
export interface AudioTrack {
  id: string;
  assetId: AssetId;
  /** Shown in the editor; usually the file's name. */
  name: string;
  startMs: number;
  trimStartMs: number;
  /** null for the file's end. */
  trimEndMs: number | null;
  /** 0 (silent) to 1. */
  volume: number;
  loop: boolean;
  /** Optional: automatically lower this track's volume when a clip or caption speaks. */
  duck?: boolean;
  /** Optional fade-in duration in ms. */
  fadeInMs?: number;
  /** Optional fade-out duration in ms. */
  fadeOutMs?: number;
  /** Optional mute toggle. */
  muted?: boolean;
  /** Optional playback speed multiplier (`0.5` to `2`). */
  speed?: number;
  /** Optional parametric EQ tone preset during playback. */
  eqPreset?: "flat" | "voice-clarity" | "warm-podcast" | "radio-cut" | "bass-boost";
}

export interface TimelineMarker {
  id: string;
  timeMs: number;
  label: string;
  color?: Color;
}

export interface VideoTimeline {
  scenes: Scene[];
  /** Index of the scene being edited. */
  current: number;
  /**
   * Animation and clip settings by node id. Ids are unique across scenes, so one map serves every
   * scene. An entry whose node was deleted is ignored.
   */
  layers: Record<NodeId, LayerSettings>;
  /** Optical and stylize effects, keyed by node id or scene id. */
  fx?: Record<string, LayerFx>;
  /** Synthesized sound-effect cues placed on the timeline. */
  sfx?: SfxCue[];
  /** Named timeline chapter markers / cue flags. */
  markers?: TimelineMarker[];
  /** Captions shown over every scene, made from the clips' speech or typed. Absent means none. */
  captions?: Captions;
  /** Music and other sound files playing under the video. */
  audio?: AudioTrack[];
}

export interface DocMeta {
  title: string;
  category: string | null;
  tags: string[];
  format: FormatKey;
}

/** Optional column/row layout grid drawn over the artboard as a design guide. */
export interface LayoutGrid {
  columns: number;
  gutter: number;
  margin: number;
  rows?: number;
  rowGutter?: number;
  color?: Color;
  opacity?: number;
  visible: boolean;
}

export interface Doc {
  schemaVersion: 3;
  id: string;
  kind: "design" | "template";
  meta: DocMeta;
  artboard: { width: number; height: number; background: Fill; layoutGrid?: LayoutGrid | null };
  root: NodeId[];
  nodes: Record<NodeId, Node>;
  assets: Record<AssetId, AssetRef>;
  /** The timeline of a video design; null for a still design. */
  video: VideoTimeline | null;
}

export interface ValidationIssue {
  /** Dotted path to the offending value, e.g. `nodes.abc.transform.rotation`. */
  path: string;
  message: string;
}

export type ValidationResult = { ok: true; doc: Doc } | { ok: false; issues: ValidationIssue[] };
