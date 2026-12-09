import { fillPhotos, type Editor } from "@vash/engine";
import { LIMITS, type ImageMime, type NodeId, type VideoMime, type VisualAssetRef } from "@vash/schema";
import { ApiError, uploadPhoto, type Photo } from "@/frontend/lib/api";

/** Fired on window after photos are uploaded, so an open Photos panel can show them. */
export const PHOTOS_UPLOADED = "vash:photos-uploaded";

/** Drag data for a photo dragged from the Photos panel onto the canvas. */
export const PHOTO_DRAG_TYPE = "application/x-vash-photo";

const MIMES: readonly string[] = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const VIDEO_MIMES: readonly string[] = ["video/mp4", "video/webm"];

/** The document's record of an uploaded photo, or null while its size isn't known yet. */
export function toAssetRef(p: Photo): VisualAssetRef | null {
  if (!p.width || !p.height || !MIMES.includes(p.mime)) return null;
  return { id: p.id, kind: "photo", mime: p.mime as ImageMime, width: p.width, height: p.height };
}

/** The document's record of an uploaded video clip, or null while its size or length isn't known. */
export function toVideoRef(p: Photo): VisualAssetRef | null {
  if (!p.width || !p.height || !p.durationMs || !VIDEO_MIMES.includes(p.mime)) return null;
  return { id: p.id, kind: "video", mime: p.mime as VideoMime, width: p.width, height: p.height, durationMs: p.durationMs };
}

/** Places photos (see `fillPhotos`) as one undo step and selects the last one placed. */
export function placePhotos(editor: Editor, photos: readonly VisualAssetRef[], target?: NodeId | null): boolean {
  if (photos.length === 0) return false;
  const core = editor.core;
  const { command, filled } = fillPhotos(core.doc, photos, { target, selected: core.getState().selection });
  if (filled.length === 0) {
    core.setChrome({ notice: "This design can't hold any more photos." });
    return false;
  }
  if (!core.dispatch(command)) return false;
  core.select([filled.at(-1)!]);
  return true;
}

/** Uploads files one at a time, reporting progress; returns what uploaded and a message per failure. */
export async function uploadAll(files: readonly File[], onProgress: (done: number, total: number) => void): Promise<{ photos: VisualAssetRef[]; errors: string[] }> {
  const photos: VisualAssetRef[] = [];
  const errors: string[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(i, files.length);
    try {
      const ref = toAssetRef(await uploadPhoto(file));
      if (ref) photos.push(ref);
    } catch (err) {
      errors.push(err instanceof ApiError ? err.message : `${file.name} couldn't be uploaded.`);
    }
  }
  onProgress(files.length, files.length);
  if (photos.length) window.dispatchEvent(new Event(PHOTOS_UPLOADED));
  return { photos, errors };
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Reads a photo (or video clip) dragged from the Photos or Videos panel. Drag data can come from any page, so it's checked
 * field by field; anything else is ignored.
 */
export function parseDraggedPhoto(data: string): VisualAssetRef | null {
  try {
    const v = JSON.parse(data) as Partial<VisualAssetRef>;
    const size = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n > 0;
    if (typeof v.id !== "string" || !ID.test(v.id) || !size(v.width) || !size(v.height)) return null;
    if (v.kind === "photo" && MIMES.includes(v.mime as string)) return { id: v.id, kind: "photo", mime: v.mime as ImageMime, width: v.width!, height: v.height! };
    const ms = (v as { durationMs?: unknown }).durationMs;
    if (v.kind === "video" && VIDEO_MIMES.includes(v.mime as string) && size(ms) && (ms as number) <= LIMITS.clipMsMax) {
      return { id: v.id, kind: "video", mime: v.mime as VideoMime, width: v.width!, height: v.height!, durationMs: ms as number };
    }
    return null;
  } catch {
    return null;
  }
}
