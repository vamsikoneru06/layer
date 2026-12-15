import { registerCustomFont } from "./custom-fonts";
import type { ImageState } from "@vash/engine";
import { resolveAssets } from "./api";
import { bundledStickerById } from "../../shared/stickers";

/** Photos are decoded once into a working copy no larger than this on its long side (spec §7). */
export const WORKING_MAX_SIDE = 2048;

async function decode(blob: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  const long = Math.max(full.width, full.height);
  if (long <= WORKING_MAX_SIDE) return full;
  const scale = WORKING_MAX_SIDE / long;
  const small = await createImageBitmap(full, { resizeWidth: Math.round(full.width * scale), resizeHeight: Math.round(full.height * scale), resizeQuality: "high" });
  full.close();
  return small;
}

/**
 * A clip as a muted video element on a blob: URL (fetched like photos, so canvases stay readable for
 * export and no storage host is needed in media-src). Resolves once its first frame can be drawn.
 */
function loadVideo(blob: Blob, onFrame: () => void): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.addEventListener("loadeddata", () => resolve(video), { once: true });
    video.addEventListener("error", () => reject(new Error("unplayable")), { once: true });
    // A paused clip moved to a new time shows its new frame once the seek lands.
    video.addEventListener("seeked", onFrame);
    video.src = URL.createObjectURL(blob);
  });
}

/** A sound file as a muted audio element on a blob: URL; clip-audio.ts unmutes it once it is routed. */
function loadAudio(blob: Blob): Promise<HTMLAudioElement> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement("audio");
    audio.muted = true;
    audio.preload = "auto";
    audio.addEventListener("loadedmetadata", () => resolve(audio), { once: true });
    audio.addEventListener("error", () => reject(new Error("unplayable")), { once: true });
    audio.src = URL.createObjectURL(blob);
  });
}

function loadSvgImage(url: string, width: number, height: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.width = width;
    img.height = height;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("unreadable sticker"));
    img.src = url;
  });
}

/**
 * Images by asset id for the renderer. Ids asked for in the same tick are resolved in one request,
 * each photo is fetched and decoded once, and `onChange` runs whenever photos arrive so the caller
 * can redraw. Unknown or unreachable assets become "missing"; `ready` retries those once.
 * Video clips load as video elements (see `video`), which the renderer draws like photos. Sound files
 * load as audio elements (see `audio`); the renderer never asks for those.
 * Bundled self-hosted stickers load directly from `/stickers/<slug>.svg` without an API round trip.
 * `onLoaded` runs only when a batch of assets has arrived (not on every clip frame), for stills that
 * draw once, like scene thumbnails. `local` finds photos kept on this device, which are tried before the API.
 */
/** Where photo urls come from: the signed-in asset lookup by default, or a list the page already has (a shared design). */
export type PhotoLookup = (ids: string[]) => Promise<{ assets: { id: string; url: string }[] }>;

export function createImageLoader(onChange: () => void, onLoaded?: () => void, lookup: PhotoLookup = resolveAssets, local?: (id: string) => Promise<Blob | undefined>) {
  // "audio": a sound file, loaded into `audios`.
  const states = new Map<string, ImageState | "audio" | "font">();
  const videos = new Map<string, HTMLVideoElement>();
  const audios = new Map<string, HTMLAudioElement>();
  // Each clip's file stays reachable (its blob: URL already keeps it in memory) so captions can read its sound.
  const clipFiles = new Map<string, Blob>();
  const waiters: { ids: string[]; done: () => void }[] = [];
  let queued = new Set<string>();
  let scheduled = false;

  const settle = () => {
    for (const w of [...waiters]) {
      if (w.ids.some((id) => states.get(id) === "loading")) continue;
      waiters.splice(waiters.indexOf(w), 1);
      w.done();
    }
  };

  async function flush() {
    scheduled = false;
    const ids = [...queued];
    queued = new Set();
    const found = new Set<string>();
    const onDevice: string[] = [];
    for (const id of ids) {
      const sticker = bundledStickerById(id);
      if (sticker) {
        found.add(id);
        try {
          const img = await loadSvgImage(`/stickers/${sticker.slug}.svg`, sticker.width * sticker.frames, sticker.height);
          states.set(id, sticker.frames > 1 ? { source: img, width: sticker.width, height: sticker.height, frames: sticker.frames, fps: sticker.fps } : { source: img, width: sticker.width, height: sticker.height });
        } catch {
          states.set(id, "missing");
        }
      } else {
        onDevice.push(id);
      }
    }
    // Photos kept on this device (guest photos) decode straight from their stored file.
    const remoteIds: string[] = [];
    await Promise.all(
      onDevice.map(async (id) => {
        const blob = await local?.(id).catch(() => undefined);
        if (!blob) return void remoteIds.push(id);
        found.add(id);
        try {
          const bitmap = await decode(blob);
          states.set(id, { source: bitmap, width: bitmap.width, height: bitmap.height });
        } catch {
          states.set(id, "missing");
        }
      }),
    );
    if (remoteIds.length > 0) {
      try {
        const { assets } = await lookup(remoteIds);
        await Promise.all(
          assets.map(async (a) => {
            found.add(a.id);
            try {
              const res = await fetch(a.url);
              if (!res.ok) throw new Error(String(res.status));
              const blob = await res.blob();
              if (blob.type.startsWith("font/")) {
                await registerCustomFont(a.id, blob);
                states.set(a.id, "font");
                return;
              }
              if (blob.type.startsWith("audio/")) {
                audios.set(a.id, await loadAudio(blob));
                states.set(a.id, "audio");
                return;
              }
              if (blob.type.startsWith("video/")) {
                const video = await loadVideo(blob, onChange);
                videos.set(a.id, video);
                clipFiles.set(a.id, blob);
                states.set(a.id, { source: video, width: video.videoWidth, height: video.videoHeight });
                return;
              }
              const bitmap = await decode(blob);
              states.set(a.id, { source: bitmap, width: bitmap.width, height: bitmap.height });
            } catch {
              states.set(a.id, "missing");
            }
          }),
        );
      } catch {
        // The lookup itself failed (offline, or no storage for these photos).
      }
    }
    for (const id of ids) if (!found.has(id)) states.set(id, "missing");
    onChange();
    onLoaded?.();
    settle();
  }

  function image(assetId: string): ImageState {
    const state = states.get(assetId);
    if (state === "audio" || state === "font") return "missing";
    if (state) return state;
    states.set(assetId, "loading");
    queued.add(assetId);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => void flush());
    }
    return "loading";
  }

  return {
    image,
    /** The element playing a loaded clip, for playback to start, stop and seek. */
    video: (assetId: string): HTMLVideoElement | undefined => videos.get(assetId),
    /** A loaded clip's file, to read its sound. */
    clipFile: (assetId: string): Blob | undefined => clipFiles.get(assetId),
    /** The element playing a sound file, once loaded. Asking for one that isn't starts loading it. */
    audio(assetId: string): HTMLAudioElement | undefined {
      if (!states.has(assetId)) image(assetId);
      return audios.get(assetId);
    },
    /** Stops every clip and frees its memory. */
    dispose() {
      for (const v of [...videos.values(), ...audios.values()]) {
        v.pause();
        URL.revokeObjectURL(v.src);
        v.removeAttribute("src");
        v.load();
      }
      videos.clear();
      clipFiles.clear();
      audios.clear();
    },
    /** Resolves once every id has loaded or failed; ids that failed before are tried once more. */
    ready(ids: string[]): Promise<void> {
      for (const id of ids) {
        if (states.get(id) === "missing") states.delete(id);
        image(id);
      }
      return new Promise((done) => {
        waiters.push({ ids, done });
        settle();
      });
    },
  };
}
