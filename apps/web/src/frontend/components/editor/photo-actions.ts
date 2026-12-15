import { applyCommand, fillPhotos, fitSceneToClips, type Command, type Editor } from "@vash/engine";
import { LIMITS, type ImageMime, type NodeId, type VideoMime, type VisualAssetRef } from "@vash/schema";
import { ApiError, uploadPhoto, type Photo } from "@/frontend/lib/api";
import { addLocalPhoto } from "@/frontend/lib/local-photos";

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

/**
 * Places photos (see `fillPhotos`) as one undo step and selects the last one placed. In a video, the scene's
 * length changes to fit the clip in the same step (see `fitSceneToClips`).
 */
export function placePhotos(editor: Editor, photos: readonly VisualAssetRef[], target?: NodeId | null): boolean {
  if (photos.length === 0) return false;
  const core = editor.core;
  const { command, filled } = fillPhotos(core.doc, photos, { target, selected: core.getState().selection });
  if (filled.length === 0) {
    core.setChrome({ notice: "This design can't hold any more photos." });
    return false;
  }
  // A clip fits its scene: an empty scene takes the clip's length, a fuller one only grows to fit it.
  const placed = photos.slice(0, filled.length);
  const doc = core.doc;
  const exact = !!doc.video && doc.root.length === 0;
  const stretch = doc.video ? fitSceneToClips(applyCommand(doc, command).doc, placed, { exact }) : null;
  const step: Command = stretch ? { type: "batch", commands: [command, stretch] } : command;
  if (!core.dispatch(step)) return false;
  core.select([filled.at(-1)!]);
  if (stretch) {
    const video = core.doc.video!;
    const seconds = (video.scenes[video.current]!.durationMs / 1000).toFixed(1).replace(/\.0$/, "");
    core.setChrome({ notice: `Scene ${video.current + 1} is now ${seconds} s long to fit the clip. You can change it under Length.` });
  }
  return true;
}

export type UploadResult = {
  photos: VisualAssetRef[];
  /** Why files didn't upload, each reason once (one for the rest once storage is full). */
  errors: string[];
  /** Files that failed for a reason that may pass on a second try (connection, server trouble). */
  retry: File[];
  /** Storage is full: the rest weren't tried, and trying again won't help until photos are deleted. */
  full: boolean;
};

/** A dropped connection, a busy server or a rate limit; not a file the server refused. */
const retryable = (err: unknown) => !(err instanceof ApiError) || err.status === 0 || err.status === 429 || err.status >= 500;
const overQuota = (err: unknown) => err instanceof ApiError && err.status === 422 && typeof err.details.limitBytes === "number";

/**
 * Uploads files one at a time, reporting progress; returns what uploaded and what didn't, and why.
 * With `local` (a design kept in this browser, made without an account) photos stay on the device instead.
 */
export async function uploadAll(files: readonly File[], onProgress: (done: number, total: number) => void, local = false): Promise<UploadResult> {
  const result: UploadResult = { photos: [], errors: [], retry: [], full: false };
  for (const [i, file] of files.entries()) {
    onProgress(i, files.length);
    try {
      const ref = local ? await addLocalPhoto(file) : toAssetRef(await uploadPhoto(file));
      if (ref) result.photos.push(ref);
    } catch (err) {
      // Keeping a photo in this browser failed (storage full, private browsing). Retrying the same file won't help.
      if (local && !(err instanceof ApiError)) {
        result.errors.push("This browser couldn't keep the photos. Check that it has room for them and that site storage is allowed.");
        break;
      }
      if (overQuota(err)) {
        const left = files.length - i;
        result.errors.push(`${(err as Error).message}${left > 1 ? ` ${left} photos weren't uploaded.` : ""}`);
        result.full = true;
        break;
      }
      // A lost connection fails every file with the same words; say it once.
      const message = err instanceof ApiError ? err.message : `${file.name} couldn't be uploaded.`;
      if (!result.errors.includes(message)) result.errors.push(message);
      if (retryable(err)) result.retry.push(file);
    }
  }
  onProgress(files.length, files.length);
  if (result.photos.length) window.dispatchEvent(new Event(PHOTOS_UPLOADED));
  return result;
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
