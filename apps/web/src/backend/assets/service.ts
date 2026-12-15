import { randomUUID } from "node:crypto";
import { LIMITS } from "@vash/schema";
import { eq } from "drizzle-orm";
import { isUniqueViolation } from "../../database/errors";
import { assets, storageDeletions, user } from "../../database/schema";
import type { Db } from "../../database/types";
import { conflict, notFound, unprocessable } from "../http/problem";
import { processStorageDeletions } from "../storage/outbox";
import type { ObjectStorage } from "../storage/types";
import {
  findAssetById,
  findResolvableAssets,
  getOwnedAsset,
  insertPendingAsset,
  isAssetInDesigns,
  markAssetReady,
  objectDeletion,
  stagingKey,
  storageUsedBytes,
  type AssetRow,
} from "./repository";
import { bundledUrl, isBundled } from "./bundled";
import { SNIFF_BYTES, sniffFontMime, sniffImageMime } from "./sniff";
import { AUDIO_SNIFF_BYTES, probeAudioDuration, sniffAudioMime } from "./audio-probe";
import { probeVideoDuration, sniffVideoMime, VIDEO_SNIFF_BYTES } from "./video-probe";

const MB = 1024 * 1024;

/** Spec §9.4. */
export const UPLOAD_LIMITS = {
  maxBytes: 15 * MB,
  storageQuotaBytes: 500 * MB,
  uploadUrlSeconds: 300,
  downloadUrlSeconds: 3600,
  maxDimension: 16_384,
} as const;

/**
 * The staging object is deleted this long after the upload URL is issued: the URL only has to be
 * used before it expires, and a slow upload can keep writing after that.
 */
const STAGING_LINGER_MS = (UPLOAD_LIMITS.uploadUrlSeconds + 3600) * 1000;

export const UPLOAD_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const VIDEO_MIMES = ["video/mp4", "video/webm"] as const;
export const AUDIO_MIMES = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg"] as const;
export const FONT_MIMES = ["font/ttf", "font/otf", "font/woff2"] as const;
export type UploadMime = (typeof UPLOAD_MIMES)[number] | (typeof VIDEO_MIMES)[number] | (typeof AUDIO_MIMES)[number] | (typeof FONT_MIMES)[number];
export type UploadKind = "photo" | "thumbnail" | "sticker" | "video" | "audio" | "font";

/** Short clips for video designs. The length is read from the file itself when the upload completes. */
export const VIDEO_LIMITS = {
  maxBytes: 50 * MB,
  maxDurationMs: LIMITS.clipMsMax,
  /** 4K on the long side. */
  maxDimension: 3840,
} as const;

/** Music and other sound for video designs. The length is read from the file itself when the upload completes. */
export const AUDIO_LIMITS = {
  maxBytes: 20 * MB,
  maxDurationMs: LIMITS.audioMsMax,
  nameChars: 120,
} as const;

/** Custom fonts for text layers. Only the file's header is checked here; the browser parses the rest when a design uses it. */
export const FONT_LIMITS = {
  maxBytes: 2 * MB,
  nameChars: 120,
} as const;

/** The per-user allowance: the spec's 500 MB, or less on a storage backend with little room. */
export const quotaFor = (storage: ObjectStorage) => Math.min(UPLOAD_LIMITS.storageQuotaBytes, storage.quotaBytes ?? Infinity);
export const quotaMessage = (quota: number, action: string) =>
  `${action} would go over your ${Math.round(quota / MB)} MB of storage. Delete some photos to make room.`;

export interface AssetContext {
  db: Db;
  now: () => Date;
  storage: ObjectStorage;
}

export const toAssetJson = (a: AssetRow) => ({
  id: a.id,
  kind: a.kind,
  mime: a.mime,
  bytes: a.bytes,
  width: a.width,
  height: a.height,
  durationMs: a.durationMs,
  name: a.name,
  status: a.status,
  visibility: a.visibility,
  createdAt: a.createdAt.toISOString(),
});

/** A client may choose the asset id (a device photo's id) so that a retry after a lost response finds the same asset. */
export interface UploadRequest {
  id?: string;
  kind: UploadKind;
  mime: UploadMime;
  bytes: number;
  /** A sound or font file's name as uploaded. */
  name?: string;
}

const UPLOAD_ID_TAKEN = "That upload id is already in use.";

/** The row a repeat of a client-chosen id gets back. Only the owner's own request for the same file matches. */
function sameUpload(row: AssetRow, ownerId: string, input: UploadRequest): AssetRow {
  if (row.ownerId !== ownerId) throw conflict(UPLOAD_ID_TAKEN);
  if (row.kind !== input.kind || row.mime !== input.mime || row.bytes !== input.bytes) {
    throw conflict("That upload id was already used for a different file.");
  }
  return row;
}

/**
 * Inserts the pending asset and queues its staging object. With a client-chosen id, a repeat returns the row an
 * earlier identical request made, without checking the quota or queueing anything again.
 */
async function claimUpload(ctx: AssetContext, ownerId: string, input: UploadRequest, now: Date): Promise<{ asset: AssetRow; created: boolean }> {
  try {
    // Lowercase like parseId, so the storage keys match the ones made from ids in paths.
    const id = input.id?.toLowerCase();
    return await ctx.db.transaction(async (tx) => {
      // Same row lock as quotas.ts, so two concurrent requests can't both fit under the quota.
      await tx.select({ id: user.id }).from(user).where(eq(user.id, ownerId)).for("no key update");
      if (id) {
        const existing = await findAssetById(tx, id);
        if (existing) return { asset: sameUpload(existing, ownerId, input), created: false };
      }
      // An id whose object is still queued for deletion can't be reused: that delete would remove the new object.
      if (id && (await tx.select({ id: storageDeletions.id }).from(storageDeletions).where(eq(storageDeletions.assetId, id)).limit(1)).length) {
        throw conflict(UPLOAD_ID_TAKEN);
      }
      const used = await storageUsedBytes(tx, ownerId);
      const quota = quotaFor(ctx.storage);
      if (used + input.bytes > quota) {
        throw unprocessable(quotaMessage(quota, "This upload"), {
          limitBytes: quota,
          usedBytes: used,
        });
      }
      const row = await insertPendingAsset(tx, { id: id ?? randomUUID(), ownerId, kind: input.kind, mime: input.mime, bytes: input.bytes, name: input.name ?? null, now });
      // Queued up front, so the staging object is always cleaned up and counts toward the quota once the asset is gone.
      await tx.insert(storageDeletions).values({
        bucket: "private",
        storageKey: stagingKey(ownerId, row.id),
        ownerId,
        assetId: row.id,
        bytes: input.bytes,
        createdAt: now,
        notBefore: new Date(now.getTime() + STAGING_LINGER_MS),
      });
      return { asset: row, created: true };
    });
  } catch (err) {
    // Only a concurrent insert of this id by another owner gets here. Say nothing about whose it is.
    if (input.id && isUniqueViolation(err)) throw conflict(UPLOAD_ID_TAKEN);
    throw err;
  }
}

export async function requestUpload(ctx: AssetContext, ownerId: string, input: UploadRequest) {
  const now = ctx.now();
  const { asset, created } = await claimUpload(ctx, ownerId, input, now);
  // A ready asset needs no bytes. A pending one (a repeat of an unfinished upload) gets a fresh URL for its staging key.
  if (asset.status === "ready") return { asset, upload: null, created };
  const url = await ctx.storage.presignUpload("private", stagingKey(ownerId, asset.id), {
    contentType: input.mime,
    contentLength: input.bytes,
    expiresInSeconds: UPLOAD_LIMITS.uploadUrlSeconds,
  });
  return {
    asset,
    created,
    upload: {
      url,
      method: "PUT" as const,
      headers: { "content-type": input.mime },
      expiresAt: new Date(now.getTime() + UPLOAD_LIMITS.uploadUrlSeconds * 1000).toISOString(),
    },
  };
}

/**
 * Deletes the row and queues its object. Run it inside the caller's transaction, then call
 * flushAssetDeletion once that transaction has committed.
 */
export async function queueAssetDeletion(db: Db, asset: AssetRow, now: Date): Promise<void> {
  await db.delete(assets).where(eq(assets.id, asset.id));
  await db.insert(storageDeletions).values(objectDeletion(asset, now));
}

/**
 * Removes whatever of this asset is already due. Anything storage refuses, and a staging object whose
 * URL may still be live, is left for the cron. Call it outside any transaction.
 */
export async function flushAssetDeletion(ctx: AssetContext, assetId: string, now: Date): Promise<void> {
  await processStorageDeletions(ctx.db, ctx.storage, now, { assetId });
}

/** Deletes the row and queues its object in one transaction, then removes whatever of this asset is already due. */
export async function discardAsset(ctx: AssetContext, asset: AssetRow): Promise<void> {
  const now = ctx.now();
  await ctx.db.transaction((tx) => queueAssetDeletion(tx, asset, now));
  await flushAssetDeletion(ctx, asset.id, now);
}

/** A photo still on any page of the owner's designs can't be deleted: that would leave an empty frame. */
export async function removeAsset(ctx: AssetContext, ownerId: string, asset: AssetRow): Promise<void> {
  if (await isAssetInDesigns(ctx.db, ownerId, asset.id)) {
    const noun = asset.kind === "sticker" ? "graphic" : asset.kind === "video" ? "video" : asset.kind === "audio" ? "sound file" : asset.kind === "font" ? "font" : "photo";
    throw conflict(`This ${noun} is used in a design you own or edit. Remove it from every page first, then delete it.`);
  }
  await discardAsset(ctx, asset);
}

/** `dims` is the picture's size; a sound file has none. */
export async function completeUpload(ctx: AssetContext, ownerId: string, id: string, dims: { width: number; height: number } | null): Promise<AssetRow> {
  const asset = await getOwnedAsset(ctx.db, ownerId, id);
  if (!asset) throw notFound();
  if (asset.status === "ready") return asset;

  const staged = await ctx.storage.head("private", stagingKey(ownerId, id));
  if (!staged) throw conflict("The file hasn't been uploaded yet. Upload it with the URL you were given, then try again.");
  const sizeMismatch = "The uploaded file's size doesn't match what was declared. Start the upload again.";
  if (staged.contentLength !== asset.bytes) {
    await discardAsset(ctx, asset);
    throw unprocessable(sizeMismatch);
  }

  // Check a copy the browser can't write to: the upload URL stays valid for a few minutes and
  // could replace the staging object after any check made on it.
  await ctx.storage.copy({ bucket: "private", key: stagingKey(ownerId, id) }, { bucket: "private", key: asset.storageKey });
  const head = await ctx.storage.head("private", asset.storageKey);
  if (head?.contentLength !== asset.bytes) {
    await discardAsset(ctx, asset);
    throw unprocessable(sizeMismatch);
  }
  let ready: AssetRow | undefined;
  if (asset.kind === "audio") {
    const durationMs = await checkAudio(ctx, asset);
    ready = await markAssetReady(ctx.db, ownerId, id, { width: null, height: null, durationMs }, ctx.now());
  } else if (asset.kind === "font") {
    await checkFont(ctx, asset);
    ready = await markAssetReady(ctx.db, ownerId, id, { width: null, height: null }, ctx.now());
  } else if (!dims) {
    await discardAsset(ctx, asset);
    throw unprocessable("A photo or video needs its width and height.");
  } else if (asset.kind === "video") {
    const durationMs = await checkVideo(ctx, asset, dims);
    ready = await markAssetReady(ctx.db, ownerId, id, { ...dims, durationMs }, ctx.now());
  } else {
    const sniffed = sniffImageMime(await ctx.storage.readPrefix("private", asset.storageKey, SNIFF_BYTES));
    if (sniffed !== asset.mime) {
      await discardAsset(ctx, asset);
      throw unprocessable("That file isn't the JPEG, PNG or WebP image it claimed to be.");
    }
    ready = await markAssetReady(ctx.db, ownerId, id, dims, ctx.now());
  }
  if (ready) return ready;
  // A concurrent complete may have won the update; the asset is ready either way.
  const current = await getOwnedAsset(ctx.db, ownerId, id);
  if (current) return current;
  // Deleted while we copied: nothing else would remove the copy.
  await discardAsset(ctx, asset);
  throw notFound();
}

/**
 * A clip must be the MP4 or WebM it claimed to be, small enough on screen, and at most a minute long
 * by its own headers. Returns its length; discards the asset and throws otherwise.
 */
async function checkVideo(ctx: AssetContext, asset: AssetRow, dims: { width: number; height: number }): Promise<number> {
  const refuse = async (message: string): Promise<never> => {
    await discardAsset(ctx, asset);
    throw unprocessable(message);
  };
  if (Math.max(dims.width, dims.height) > VIDEO_LIMITS.maxDimension) await refuse("Videos can be at most 3840 pixels on their longest side (4K).");
  const sniffed = sniffVideoMime(await ctx.storage.readPrefix("private", asset.storageKey, VIDEO_SNIFF_BYTES));
  if (sniffed !== asset.mime) await refuse("That file isn't the MP4 or WebM video it claimed to be.");
  const read = (offset: number, length: number) => ctx.storage.readRange("private", asset.storageKey, offset, length);
  const durationMs = await probeVideoDuration(sniffed!, read, asset.bytes);
  if (durationMs === null) return refuse("We couldn't read how long this video is. Try saving it again as an MP4.");
  if (durationMs > VIDEO_LIMITS.maxDurationMs) await refuse(`Videos can be at most ${VIDEO_LIMITS.maxDurationMs / 1000} seconds long. Trim it and try again.`);
  return durationMs;
}

/**
 * A sound file must be the MP3, M4A, WAV or Ogg file it claimed to be and at most ten minutes long by
 * its own headers. Returns its length; discards the asset and throws otherwise.
 */
async function checkAudio(ctx: AssetContext, asset: AssetRow): Promise<number> {
  const refuse = async (message: string): Promise<never> => {
    await discardAsset(ctx, asset);
    throw unprocessable(message);
  };
  const sniffed = sniffAudioMime(await ctx.storage.readPrefix("private", asset.storageKey, AUDIO_SNIFF_BYTES));
  if (sniffed !== asset.mime) await refuse("That file isn't the MP3, M4A, WAV or Ogg sound file it claimed to be.");
  const read = (offset: number, length: number) => ctx.storage.readRange("private", asset.storageKey, offset, length);
  const durationMs = await probeAudioDuration(sniffed!, read, asset.bytes);
  if (durationMs === null) return refuse("We couldn't read how long this sound file is. Try saving it again as an MP3.");
  if (durationMs > AUDIO_LIMITS.maxDurationMs) await refuse(`Sound files can be at most ${AUDIO_LIMITS.maxDurationMs / 60_000} minutes long. Trim it and try again.`);
  return durationMs;
}

/**
 * Short-lived URLs for the assets the viewer may see. Bundled assets (sample photos) resolve to the
 * site's own files and need no storage; without storage, other assets are left out.
 */
export async function resolveAssets(
  ctx: Omit<AssetContext, "storage"> & { storage: ObjectStorage | null },
  viewerId: string | null,
  ids: string[],
  opts: { admin?: boolean } = {},
) {
  return signAssets(ctx, await findResolvableAssets(ctx.db, viewerId, [...new Set(ids)], opts));
}

/** Short-lived links for asset rows the caller has already decided the viewer may see. */
export async function signAssets(ctx: Omit<AssetContext, "storage" | "db"> & { storage: ObjectStorage | null }, rows: AssetRow[]) {
  const expiresAt = new Date(ctx.now().getTime() + UPLOAD_LIMITS.downloadUrlSeconds * 1000).toISOString();
  const { storage } = ctx;
  const resolved = await Promise.all(
    rows.map(async (a) => {
      if (isBundled(a.storageKey)) return { id: a.id, url: bundledUrl(a.storageKey), expiresAt: null };
      if (!storage) return null;
      return a.visibility === "public"
        ? { id: a.id, url: storage.publicUrl(a.storageKey), expiresAt: null }
        : { id: a.id, url: await storage.presignDownload("private", a.storageKey, UPLOAD_LIMITS.downloadUrlSeconds), expiresAt };
    }),
  );
  return resolved.filter((r) => r !== null);
}

/** The font's format must match what was declared. */
async function checkFont(ctx: AssetContext, asset: AssetRow): Promise<void> {
  const sniffed = sniffFontMime(await ctx.storage.readPrefix("private", asset.storageKey, SNIFF_BYTES));
  if (sniffed !== asset.mime) {
    await discardAsset(ctx, asset);
    throw unprocessable("That file isn't the TTF, OTF or WOFF2 font it claimed to be.");
  }
}
