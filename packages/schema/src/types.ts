/**
 * The VASH document format (schemaVersion 3).
 *
 * Rules that keep the format safe and predictable:
 * - Every key is required; "absent" is expressed as `null`. The optional keys (`shadow`, `alt`, `blend`, `stroke.dash`,
 *   the shape `texture`, the filter `duotone` and `pixelate`, and the text `outline`, `highlight`, `list`, `curve`) may be
 *   omitted; designs and templates written before they existed stay valid.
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
export type Fill =
  | { type: "solid"; color: Color }
  | { type: "linear"; angle: number; stops: Array<{ offset: number; color: Color }> }
  | { type: "image"; assetId: AssetId; fit: "cover" };

export interface Transform {
  x: number;
  y: number;
  /** Degrees, clockwise, about the node centre. */
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export interface Shadow {
  color: Color;
  /** Blur radius in document pixels. */
  blur: number;
  offsetX: number;
  offsetY: number;
}

/** How a layer mixes with what is under it (Canvas2D composite operations). Omit for `normal`. */
export type BlendMode = "normal" | "multiply" | "screen" | "overlay" | "darken" | "lighten";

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
}

/** Path data is in unit-box coordinates (0..1 on both axes) and scaled to the node size. */
export type FrameShape =
  | { kind: "rect"; cornerRadius: number }
  | { kind: "ellipse" }
  | { kind: "path"; d: string };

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
}

export interface FontSpec {
  family: string;
  weight: number;
  style: "normal" | "italic";
  /** Optional: a font file the owner uploaded (an asset of kind "font"), used instead of the built-in family. */
  assetId?: AssetId;
}

export type TextList = "none" | "bullet" | "number";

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
  highlight?: { color: Color } | null;
  /** Optional: list markers per line. Omit for none. */
  list?: TextList;
  /** Optional: arch (positive) or smile (negative) curve, -100 to 100. Omit for straight text. */
  curve?: number;
}

export type ShapeGeometry =
  | { kind: "rect"; cornerRadius: number }
  | { kind: "ellipse" }
  | { kind: "polygon"; sides: number }
  | { kind: "path"; d: string };

export type StrokeDash = "solid" | "dashed" | "dotted";

export type TextureKind = "grain" | "halftone" | "paper" | "scanlines";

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
  /** `dash` is optional and defaults to solid. */
  stroke: { color: Color; width: number; dash?: StrokeDash } | null;
  /** Optional: a texture over the fill. Omit or `null` for none. */
  texture?: Texture | null;
}

export interface StickerNode extends BaseNode {
  type: "sticker";
  assetId: AssetId;
}

export interface GroupNode extends BaseNode {
  type: "group";
  children: NodeId[];
}

export type Node = FrameNode | TextNode | ShapeNode | StickerNode | GroupNode;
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
  | { kind: "zoom"; direction: "in" | "out"; durationMs: number };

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

export interface Doc {
  schemaVersion: 3;
  id: string;
  kind: "design" | "template";
  meta: DocMeta;
  artboard: { width: number; height: number; background: Fill };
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
