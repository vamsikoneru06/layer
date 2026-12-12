/**
 * Building blocks for seed templates: boxes are authored by their top-left corner, layers are created locked or
 * content-only as a template needs, and `template` attaches the bundled sample photos.
 */
import { defaultFilters, FORMATS, type AssetRef, type BlendMode, type Doc, type Fill, type Filters, type FrameNode, type Lock, type Node, type ShapeNode, type StaticFormatKey, type TextNode, type Texture } from "@vash/schema";
import { sampleAssetRef } from "./samples";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  opacity?: number;
}

export const round = (n: number) => Math.round(n * 100) / 100;

/** Boxes are authored by top-left corner; the format stores the centre. */
export function base(id: string, name: string, b: Box, lock: Lock) {
  return {
    id,
    name,
    transform: { x: round(b.x + b.w / 2), y: round(b.y + b.h / 2), rotation: b.rotation ?? 0, scaleX: 1, scaleY: 1 },
    width: b.w,
    height: b.h,
    opacity: b.opacity ?? 1,
    visible: true,
    lock,
  };
}

export const solid = (color: string): Fill => ({ type: "solid", color });
export const linear = (angle: number, ...colors: string[]): Fill => ({
  type: "linear",
  angle,
  stops: colors.map((color, i) => ({ offset: round(i / (colors.length - 1)), color })),
});

/** Unit-box arch: straight sides, semicircular top. */
export const ARCH = "M0 1 L0 0.5 A0.5 0.5 0 0 1 1 0.5 L1 1 Z";

export function photo(id: string, name: string, b: Box, shape: "rect" | "ellipse" | "arch" = "rect", radius = 0): FrameNode {
  return {
    ...base(id, name, b, "content-only"),
    type: "frame",
    shape: shape === "arch" ? { kind: "path", d: ARCH } : shape === "ellipse" ? { kind: "ellipse" } : { kind: "rect", cornerRadius: radius },
    content: null,
    filters: defaultFilters(),
    placeholder: true,
  };
}

export interface TextStyle {
  family: string;
  weight?: number;
  italic?: boolean;
  size: number;
  color: string;
  align?: TextNode["align"];
  lineHeight?: number;
  letterSpacing?: number;
  maxChars?: number;
}

export function text(id: string, name: string, content: string, b: Box, s: TextStyle): TextNode {
  return {
    ...base(id, name, b, "content-only"),
    type: "text",
    content,
    font: { family: s.family, weight: s.weight ?? 400, style: s.italic ? "italic" : "normal" },
    size: s.size,
    color: s.color,
    align: s.align ?? "left",
    lineHeight: s.lineHeight ?? 1.2,
    letterSpacing: s.letterSpacing ?? 0,
    fit: "shrink",
    maxChars: s.maxChars ?? Math.max(24, content.length * 2),
  };
}

export type ShapeOpts = { radius?: number; stroke?: { color: string; width: number } };

export function shape(id: string, name: string, b: Box, geometry: ShapeNode["geometry"], fill: Fill | null, stroke: ShapeOpts["stroke"] = undefined): ShapeNode {
  return { ...base(id, name, b, "locked"), type: "shape", geometry, fill, stroke: stroke ?? null };
}
export const rect = (id: string, name: string, b: Box, fill: Fill | null, o: ShapeOpts = {}) =>
  shape(id, name, b, { kind: "rect", cornerRadius: o.radius ?? 0 }, fill, o.stroke);
export const ellipse = (id: string, name: string, b: Box, fill: Fill | null, o: ShapeOpts = {}) => shape(id, name, b, { kind: "ellipse" }, fill, o.stroke);
export const polygon = (id: string, name: string, b: Box, sides: number, fill: Fill | null) => shape(id, name, b, { kind: "polygon", sides }, fill);

/**
 * Collage pieces for the 4:5 collage set: a locked shape with an optional blend mode, texture and stroke.
 * `flip` mirrors it left to right (a negative scaleX).
 */
export function piece(
  id: string,
  name: string,
  b: Box,
  geometry: ShapeNode["geometry"],
  fill: Fill | null,
  o: { stroke?: ShapeNode["stroke"]; blend?: BlendMode; texture?: Texture; flip?: boolean } = {},
): ShapeNode {
  const node = shape(id, name, b, geometry, fill);
  return {
    ...node,
    ...(o.flip ? { transform: { ...node.transform, scaleX: -1 } } : {}),
    stroke: o.stroke ?? null,
    ...(o.blend ? { blend: o.blend } : {}),
    ...(o.texture ? { texture: o.texture } : {}),
  };
}
export const path = (d: string): ShapeNode["geometry"] => ({ kind: "path", d });

/** The full-page texture every collage design ends with: on top, multiplied (or screened on dark grounds), 10 to 20%. */
export function textureLayer(id: string, kind: Texture["kind"], color: string, opacity: number, size: { w: number; h: number }, blend: BlendMode = "multiply"): ShapeNode {
  return piece(id, "Texture", { x: 0, y: 0, w: size.w, h: size.h, opacity }, { kind: "rect", cornerRadius: 0 }, null, { blend, texture: { kind, color, scale: 1 } });
}

/** A photo frame with a film or print treatment. */
export function treated(node: FrameNode, filters: Partial<Filters>): FrameNode {
  return { ...node, filters: { ...defaultFilters(), ...filters } };
}

export interface Definition {
  id: string;
  title: string;
  format: StaticFormatKey;
  category: string;
  tags: string[];
  background: Fill;
  nodes: Node[];
  /** Sample photo keys (templates/samples.json), one per photo frame in the order they appear. */
  photos?: string[];
}

export function template(d: Definition): Doc {
  const size = FORMATS[d.format];
  const frames = d.nodes.filter((n): n is FrameNode => n.type === "frame");
  const photos = d.photos ?? [];
  if (photos.length !== frames.length) throw new Error(`${d.id}: ${frames.length} photo frames but ${photos.length} sample photos`);
  const assets: Record<string, AssetRef> = {};
  const nodes = d.nodes.map((n) => {
    if (n.type !== "frame") return n;
    const ref = sampleAssetRef(photos[frames.indexOf(n)]!);
    assets[ref.id] = ref;
    return { ...n, content: { assetId: ref.id, offsetX: 0, offsetY: 0, scale: 1 } };
  });
  return {
    schemaVersion: 3,
    id: d.id,
    kind: "template",
    meta: { title: d.title, category: d.category, tags: d.tags, format: d.format },
    artboard: { width: size.width, height: size.height, background: d.background },
    root: nodes.map((n) => n.id),
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
    assets,
    video: null,
  };
}
