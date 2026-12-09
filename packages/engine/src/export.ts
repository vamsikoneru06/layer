import type { Doc } from "@vash/schema";
import type { FilterFn } from "./filters";
import { fontRequests } from "./fonts";
import { renderDoc, type Ctx, type ImageState } from "./render";
import { drawOrder } from "./scene";
import type { Measure } from "./text";

/** Browsers cap canvas sides (and memory); 8192 px keeps every major browser happy. */
export const EXPORT_MAX_SIDE = 8192;

export type ExportCheck = { ok: true; width: number; height: number } | { ok: false; reason: string; maxScale: number };

export function checkExport(doc: Doc, scale: number): ExportCheck {
  const width = Math.round(doc.artboard.width * scale);
  const height = Math.round(doc.artboard.height * scale);
  if (width <= EXPORT_MAX_SIDE && height <= EXPORT_MAX_SIDE) return { ok: true, width, height };
  const maxScale = Math.floor(EXPORT_MAX_SIDE / Math.max(doc.artboard.width, doc.artboard.height));
  return { ok: false, reason: `That's larger than ${EXPORT_MAX_SIDE} px on a side. Try ${maxScale}×.`, maxScale };
}

export type ExportFormat = "png" | "jpeg";

export interface ExportOptions {
  scale: number;
  transparent: boolean;
  /** PNG unless set. */
  format?: ExportFormat;
  /** JPEG quality from 0 to 1. */
  quality?: number;
  measure: Measure;
  /** Full-resolution images for export (not the on-screen working copies). */
  image: (assetId: string) => ImageState;
  /** Resolves once the given photos have finished loading (or failed); lets export wait for them. */
  imagesReady?: (assetIds: string[]) => Promise<void>;
  filter?: FilterFn;
}

/** Every photo and sticker the visible design draws. */
export function referencedImages(doc: Doc): string[] {
  const ids = new Set<string>();
  for (const id of drawOrder(doc)) {
    const n = doc.nodes[id];
    if (n?.type === "frame" && n.content) ids.add(n.content.assetId);
    if (n?.type === "sticker") ids.add(n.assetId);
  }
  return [...ids];
}

/** JPEG has no transparency, so it always draws the background. */
export function exportEncoding(o: Pick<ExportOptions, "transparent" | "format" | "quality">) {
  const jpeg = o.format === "jpeg";
  return { type: jpeg ? "image/jpeg" : "image/png", quality: jpeg ? (o.quality ?? 0.92) : undefined, background: jpeg || !o.transparent };
}

export const PHOTOS_NOT_READY = "Some photos haven't loaded, so the image would have empty spaces. Check your connection and try again.";

/**
 * Renders the artboard at `scale` to a PNG or JPEG once the design's fonts and photos have loaded. Refuses
 * rather than export a photo as an empty box.
 */
export async function exportImage(doc: Doc, o: ExportOptions): Promise<Blob> {
  const size = checkExport(doc, o.scale);
  if (!size.ok) throw new Error(size.reason);
  const photos = referencedImages(doc);
  await o.imagesReady?.(photos);
  if (photos.some((id) => typeof o.image(id) !== "object")) throw new Error(PHOTOS_NOT_READY);
  if (typeof document !== "undefined" && document.fonts) {
    await Promise.all(fontRequests(doc).map((f) => document.fonts.load(f).catch(() => [])));
  }
  const offscreen = typeof OffscreenCanvas !== "undefined";
  const canvas = offscreen ? new OffscreenCanvas(size.width, size.height) : Object.assign(document.createElement("canvas"), size);
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("Your browser couldn't create an image this size.");
  const { type, quality, background } = exportEncoding(o);
  renderDoc(ctx, doc, [o.scale, 0, 0, o.scale, 0, 0], { measure: o.measure, image: o.image, filter: o.filter, dpr: o.scale }, { background });
  if (canvas instanceof HTMLCanvasElement) {
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed."))), type, quality));
  }
  return canvas.convertToBlob({ type, quality });
}
