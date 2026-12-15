import { createEmptyDoc, defaultFilters, type Doc, type ImageAssetRef } from "@vash/schema";

export function emptyDoc(title = "Birthday card"): Doc {
  return createEmptyDoc({ id: "draft", kind: "design", title, format: "ig-post" });
}

export function docWithPhoto(assetId: string): Doc {
  const doc = emptyDoc();
  doc.nodes.photo1 = {
    id: "photo1",
    type: "frame",
    name: "Photo",
    transform: { x: 540, y: 540, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 800,
    height: 600,
    opacity: 1,
    visible: true,
    lock: "free",
    shape: { kind: "rect", cornerRadius: 0 },
    content: { assetId, offsetX: 0, offsetY: 0, scale: 1 },
    filters: defaultFilters(),
    placeholder: false,
  };
  doc.root.push("photo1");
  doc.assets[assetId] = { id: assetId, kind: "photo", mime: "image/jpeg", width: 1200, height: 900 };
  return doc;
}

/** A design with one sticker layer showing sticker asset `ref`. */
export function docWithSticker(ref: ImageAssetRef): Doc {
  const doc = emptyDoc();
  doc.nodes.sticker1 = {
    id: "sticker1",
    type: "sticker",
    name: "Sticker",
    transform: { x: 540, y: 540, rotation: 0, scaleX: 1, scaleY: 1 },
    width: ref.width,
    height: ref.height,
    opacity: 1,
    visible: true,
    lock: "free",
    assetId: ref.id,
  };
  doc.root.push("sticker1");
  doc.assets[ref.id] = ref;
  return doc;
}

/** A landscape video design whose one frame holds video clip `assetId`. */
export function docWithClip(assetId: string): Doc {
  const doc = docWithPhoto(assetId);
  const video = createEmptyDoc({ id: "draft", kind: "design", title: "Clip", format: "video-landscape" });
  doc.artboard = video.artboard;
  doc.video = video.video;
  doc.assets[assetId] = { id: assetId, kind: "video", mime: "video/mp4", width: 1280, height: 720, durationMs: 4000 };
  return doc;
}

/** A vertical video design (no layers) with one audio track playing sound file `assetId`. */
export function docWithSound(assetId: string): Doc {
  const doc = createEmptyDoc({ id: "draft", kind: "design", title: "Reel", format: "video-vertical" });
  doc.assets[assetId] = { id: assetId, kind: "audio", mime: "audio/mpeg", durationMs: 30_000 };
  doc.video!.audio = [{ id: "track1", assetId, name: "Song.mp3", startMs: 0, trimStartMs: 0, trimEndMs: null, volume: 0.8, loop: false }];
  return doc;
}

/** A valid, lint-clean template: an editable heading and one frame (a placeholder unless it holds `photoAssetId`). */
export function templateDoc(opts: { title?: string; heading?: string; photoAssetId?: string } = {}): Doc {
  const doc = createEmptyDoc({ id: "draft", kind: "template", title: opts.title ?? "Birthday post", format: "ig-post" });
  doc.nodes.heading = {
    id: "heading",
    type: "text",
    name: "Heading",
    transform: { x: 540, y: 900, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 900,
    height: 120,
    opacity: 1,
    visible: true,
    lock: "content-only",
    content: opts.heading ?? "Happy birthday!",
    font: { family: "Poppins", weight: 700, style: "normal" },
    size: 72,
    color: "#16161A",
    align: "center",
    lineHeight: 1.2,
    letterSpacing: 0,
    fit: "shrink",
    maxChars: 200,
  };
  doc.nodes.photo1 = {
    id: "photo1",
    type: "frame",
    name: "Photo",
    transform: { x: 540, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 800,
    height: 600,
    opacity: 1,
    visible: true,
    lock: "content-only",
    shape: { kind: "rect", cornerRadius: 0 },
    content: opts.photoAssetId ? { assetId: opts.photoAssetId, offsetX: 0, offsetY: 0, scale: 1 } : null,
    filters: defaultFilters(),
    placeholder: !opts.photoAssetId,
  };
  doc.root.push("photo1", "heading");
  if (opts.photoAssetId) doc.assets[opts.photoAssetId] = { id: opts.photoAssetId, kind: "photo", mime: "image/jpeg", width: 1200, height: 900 };
  return doc;
}
