import { createEmptyDoc, type Doc, type FormatKey } from "@vash/schema";

/** Browser client for the app's own JSON API. Errors carry the problem+json detail when there is one. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Extra members of the problem response, such as `limitBytes` when storage is full. */
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: init?.json === undefined ? init?.headers : { "content-type": "application/json", ...init?.headers },
      body: init?.json === undefined ? init?.body : JSON.stringify(init.json),
    });
  } catch {
    throw new ApiError(0, "Couldn’t reach VASH. Check your connection and try again.");
  }
  if (!res.ok) {
    // Our API sends problem+json ("detail"); Better Auth's routes send { message }.
    const problem = (await res.json().catch(() => null)) as ({ detail?: string; message?: string } & Record<string, unknown>) | null;
    throw new ApiError(res.status, problem?.detail ?? problem?.message ?? "Something went wrong. Please try again.", problem ?? {});
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

type Page<T> = { items: T[]; nextCursor: string | null };

export type Me = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  handle: string | null;
  role: string;
  onboardedAt: string | null;
  /** Used for admins: two-factor on, and until when this device can use admin tools. */
  twoFactor: { enabled: boolean; unlockedUntil: string | null };
};

export type DesignItem = {
  id: string;
  title: string;
  folderId: string | null;
  thumbnailAssetId: string | null;
  version: number;
  format: string;
  width: number;
  height: number;
  createdAt: string;
  updatedAt: string;
};

export type Folder = { id: string; name: string };

/** `null` means a guest: the API answers 401 without a session. */
export async function getMe(): Promise<Me | null> {
  try {
    return await request<Me>("/api/me");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function listDesigns(q: { cursor?: string | null; folderId?: string | null; limit?: number } = {}): Promise<Page<DesignItem>> {
  const params = new URLSearchParams({ limit: String(q.limit ?? 50) });
  if (q.cursor) params.set("cursor", q.cursor);
  if (q.folderId) params.set("folderId", q.folderId);
  return request(`/api/designs?${params}`);
}

export function createDesign(format: FormatKey, size?: { width: number; height: number }): Promise<{ id: string }> {
  // The server stamps its own id onto the document.
  const doc = createEmptyDoc({ id: crypto.randomUUID(), kind: "design", title: "Untitled design", format, size });
  return request("/api/designs", { method: "POST", json: { doc } });
}

/** Saves a document made on this device to the account. With `id`, a repeat returns the design already saved. */
export const createDesignFromDoc = (doc: Doc, id?: string) => request<{ id: string; version: number; doc: Doc }>("/api/designs", { method: "POST", json: id ? { id, doc } : { doc } });

/** `role` is the caller's: the owner, or an editor the owner let in (co-editing). Designs kept in the browser have none. */
export type Design = { id: string; title: string; version: number; folderId: string | null; thumbnailAssetId?: string | null; doc: Doc; updatedAt: string; role?: "owner" | "editor" };

export const getDesign = (id: string) => request<Design>(`/api/designs/${id}`);

/**
 * Saves a new version; resolves to the version the server assigned. Rejects with status 409 on a conflict.
 * `checkpoint` marks an explicit save (Ctrl+S, File > Save), which always keeps the replaced content in the history.
 */
export async function saveDesign(id: string, doc: Doc, version: number, checkpoint = false): Promise<number> {
  // The server answers without the document (often hundreds of KB) when asked; autosave only needs the version.
  return (
    await request<{ version: number }>(`/api/designs/${id}`, {
      method: "PUT",
      json: checkpoint ? { doc, version, checkpoint } : { doc, version },
      headers: { prefer: "return=minimal" },
    })
  ).version;
}

/** An earlier version kept for restoring (see Version history). */
export type VersionItem = { id: string; version: number; title: string; createdAt: string };

/** `pageCount` is null for versions kept before pages had history; those restore page 1 only. */
export type VersionListItem = VersionItem & { pageCount: number | null };

export const listVersions = (designId: string) => request<VersionListItem[]>(`/api/designs/${designId}/versions`);

export const getVersion = (designId: string, versionId: string) =>
  request<VersionItem & { designId: string; doc: unknown }>(`/api/designs/${designId}/versions/${versionId}`);

/** Replaces the design with an earlier version (keeping the current content as a version). 409 if the design changed meanwhile. */
export const restoreVersion = (designId: string, versionId: string, version: number) =>
  request<Design>(`/api/designs/${designId}/versions/${versionId}/restore`, { method: "POST", json: { version } });

/** "Keep mine as a copy" after a conflict. */
export const saveDesignAsCopy = (doc: Doc, title: string) => request<{ id: string }>("/api/designs", { method: "POST", json: { doc, title } });

// Neither caller reads the design back, so the server can leave the document out of its answer.
const minimal = { prefer: "return=minimal" };
export const renameDesign = (id: string, title: string) => request<unknown>(`/api/designs/${id}`, { method: "PATCH", json: { title }, headers: minimal });
export const moveDesign = (id: string, folderId: string | null) => request<unknown>(`/api/designs/${id}`, { method: "PATCH", json: { folderId }, headers: minimal });

type FullDesign = Omit<DesignItem, "format" | "width" | "height"> & { doc: { meta: { format: string }; artboard: { width: number; height: number } } };

/** Single-design responses carry the whole document; cards only need its format and size. */
function toItem({ doc, ...d }: FullDesign): DesignItem {
  return { ...d, format: doc.meta.format, width: doc.artboard.width, height: doc.artboard.height };
}

/** A new design in the account from a document made here (e.g. another size of one), filed in `folderId`. */
/** Sends the document's own id, so a retry after a lost response returns the design already made, not a copy. */
export const createDesignCopy = async (doc: Doc, folderId: string | null) =>
  toItem(await request<FullDesign>("/api/designs", { method: "POST", json: folderId ? { id: doc.id, doc, folderId } : { id: doc.id, doc } }));

export const duplicateDesign = async (id: string) => toItem(await request<FullDesign>(`/api/designs/${id}/duplicate`, { method: "POST" }));
/** Moves a design to Trash, where it can be restored for 30 days. */
export const trashDesign = (id: string) => request<void>(`/api/designs/${id}`, { method: "DELETE" });

export type TrashedDesign = DesignItem & { deletedAt: string };
export const listTrash = (cursor?: string | null) => request<Page<TrashedDesign>>(`/api/designs/trash${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
export const restoreDesign = (id: string) => request<void>(`/api/designs/trash/${id}/restore`, { method: "POST" });
export const deleteDesignForGood = (id: string) => request<void>(`/api/designs/trash/${id}`, { method: "DELETE" });
/** Deletes a batch at a time; `more` says whether to call again. */
export const emptyTrash = () => request<{ deleted: number; more: boolean }>("/api/designs/trash", { method: "DELETE" });

/** A page of a design. The first page has the id "main" (its document is saved with the design); others have their own ids. */
export type PageItem = { id: string; position: number; version: number; doc: Doc };

export const listPages = (designId: string) => request<PageItem[]>(`/api/designs/${designId}/pages`);

export const getPage = (designId: string, pageId: string) => request<PageItem>(`/api/designs/${designId}/pages/${pageId}`);

/** Adds a page: blank with the design's artboard, or a copy of `doc`. Max 20 pages per design (422 beyond). */
export const createPage = (designId: string, doc?: Doc) => request<PageItem>(`/api/designs/${designId}/pages`, { method: "POST", json: doc ? { doc } : {} });

/** Saves a page you're not on the design's main page for. Resolves to the new version; 409 when the page changed meanwhile. */
export async function savePage(designId: string, pageId: string, doc: Doc, version: number, checkpoint = false): Promise<number> {
  return (await request<PageItem>(`/api/designs/${designId}/pages/${pageId}`, { method: "PUT", json: checkpoint ? { doc, version, checkpoint } : { doc, version } })).version;
}

export const deletePage = (designId: string, pageId: string) => request<void>(`/api/designs/${designId}/pages/${pageId}`, { method: "DELETE" });

export async function listAllFolders(): Promise<Folder[]> {
  const all: Folder[] = [];
  let cursor: string | null = null;
  do {
    const params: URLSearchParams = new URLSearchParams({ limit: "50", ...(cursor ? { cursor } : {}) });
    const page: Page<Folder> = await request(`/api/folders?${params}`);
    all.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return all;
}

export const createFolder = (name: string) => request<Folder>("/api/folders", { method: "POST", json: { name } });
export const renameFolder = (id: string, name: string) => request<Folder>(`/api/folders/${id}`, { method: "PATCH", json: { name } });
export const deleteFolder = (id: string) => request<void>(`/api/folders/${id}`, { method: "DELETE" });

export const updateMe = (patch: { name?: string }) => request<Me>("/api/me", { method: "PATCH", json: patch });

/** Saved colours (#RRGGBB), fonts (from the font list) and a logo (one of the user's photos). */
export type BrandKit = { colors: string[]; fonts: string[]; logoAssetId: string | null };
export const getBrandKit = () => request<BrandKit>("/api/me/brand-kit");
export const saveBrandKit = (kit: BrandKit) => request<BrandKit>("/api/me/brand-kit", { method: "PUT", json: kit });

export const deleteMe = (confirm: string) => request<void>("/api/me", { method: "DELETE", json: { confirm } });

/** A connection for an AI assistant. The token itself comes back only from createToken, once. */
export type ApiToken = { id: string; name: string; prefix: string; access: "read" | "write"; scopes: string[]; createdAt: string; expiresAt: string; lastUsedAt: string | null };
export const listTokens = () => request<ApiToken[]>("/api/me/tokens");
export const createToken = (name: string, access: "read" | "write") =>
  request<ApiToken & { token: string }>("/api/me/tokens", { method: "POST", json: { name, access } });
export const revokeToken = (id: string) => request<void>(`/api/me/tokens/${id}`, { method: "DELETE" });

/** Better Auth's two-factor routes, behind VASH's rules (server/auth/two-factor.ts). */
const twoFactorPost = <T,>(path: string, json: unknown = {}) => request<T>(`/api/auth/two-factor/${path}`, { method: "POST", json });
export const twoFactor = {
  enable: () => twoFactorPost<{ totpURI: string; backupCodes: string[] }>("enable"),
  verifyCode: (code: string) => twoFactorPost<unknown>("verify-totp", { code }),
  verifyBackupCode: (code: string) => twoFactorPost<unknown>("verify-backup-code", { code }),
  newBackupCodes: () => twoFactorPost<{ backupCodes: string[] }>("generate-backup-codes"),
  disable: () => twoFactorPost<unknown>("disable"),
};

/** A device the account is signed in on. `ipAddress` is missing where the server can't trust it. */
export type SignedInDevice = { id: string; createdAt: string; lastUsedAt: string; ipAddress: string | null; userAgent: string | null; current: boolean };
export const listDevices = () => request<SignedInDevice[]>("/api/me/sessions");
export const signOutDevice = (id: string) => request<void>(`/api/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
export const signOutOtherDevices = () => request<{ ended: number }>("/api/me/sessions", { method: "DELETE" });

export const signOut = () => request<unknown>("/api/auth/sign-out", { method: "POST", json: {} });

export type TemplateSort = "popular" | "new" | "featured";

export type TemplateItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  format: string;
  width: number;
  height: number;
  featured: boolean;
  usesCount: number;
  author: { handle: string | null; name: string | null } | null;
};

export type TemplateDetail = TemplateItem & { doc: Doc };

export function listTemplates(q: { q?: string; category?: string; format?: string; sort?: TemplateSort; cursor?: string | null; limit?: number } = {}): Promise<Page<TemplateItem>> {
  const params = new URLSearchParams({ limit: String(q.limit ?? 24), sort: q.sort ?? "popular" });
  if (q.q) params.set("q", q.q);
  if (q.category) params.set("category", q.category);
  if (q.format) params.set("format", q.format);
  if (q.cursor) params.set("cursor", q.cursor);
  return request(`/api/templates?${params}`);
}

export const getTemplate = (id: string) => request<TemplateDetail>(`/api/templates/${id}`);

/** Copies the template's current version into a new design of the signed-in user's. */
export const copyTemplate = (id: string) => request<{ id: string }>(`/api/templates/${id}/use`, { method: "POST", json: {} });

export type Photo = { id: string; kind: string; mime: string; bytes: number; width: number | null; height: number | null; durationMs?: number | null; name?: string | null; createdAt: string };

export function listPhotos(cursor?: string | null): Promise<Page<Photo>> {
  // The API pages at most 50 items.
  const params = new URLSearchParams({ kind: "photo", limit: "48" });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/assets?${params}`);
}

/** The person's own graphics: logos, cut-outs and stickers they uploaded. They go on the page as free layers, not in frames. */
export function listGraphics(cursor?: string | null): Promise<Page<Photo>> {
  const params = new URLSearchParams({ kind: "sticker", limit: "48" });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/assets?${params}`);
}

/** Short-lived URLs for showing assets (the documents and lists only ever hold ids). */
export const resolveAssets = (ids: string[]) =>
  request<{ assets: { id: string; url: string; expiresAt: string | null }[] }>("/api/assets/resolve", { method: "POST", json: { ids } });

export const deleteAsset = (id: string) => request<void>(`/api/assets/${id}`, { method: "DELETE" });

/** `upload` is null when the asset is already stored (a repeat of an upload that finished). */
type UploadTicket = { asset: Photo; upload: { url: string; method: "PUT"; headers: Record<string, string> } | null };

export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const UPLOAD_MAX_BYTES = 15 * 1024 * 1024;

/** Photos are sent at most this large; bigger ones are resized in the browser first. */
export const UPLOAD_MAX_SIDE = 2560;
/** Hosting platforms cap a request body at about 4.5 MB, so uploads stay under this. */
const DIRECT_MAX_BYTES = 4 * 1024 * 1024;

/**
 * The file to send: the original when it's small enough, otherwise a resized copy (JPEG stays JPEG;
 * PNG and WebP become WebP so transparency survives), stepping quality down until it fits.
 */
async function prepareUpload(file: File, bitmap: ImageBitmap): Promise<{ blob: Blob; width: number; height: number }> {
  const long = Math.max(bitmap.width, bitmap.height);
  if (long <= UPLOAD_MAX_SIDE && file.size <= DIRECT_MAX_BYTES) return { blob: file, width: bitmap.width, height: bitmap.height };
  const scale = Math.min(1, UPLOAD_MAX_SIDE / long);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  for (const quality of [0.88, 0.8, 0.7, 0.6]) {
    const blob = await canvas.convertToBlob({ type, quality });
    if (blob.size <= DIRECT_MAX_BYTES) return { blob, width, height };
  }
  throw new ApiError(413, `${file.name} is too detailed to upload, even resized.`);
}

/**
 * Checks a photo or graphic file and readies it for storage: the original when it's small enough, otherwise a
 * resized copy (transparency kept), with its pixel size. Throws an ApiError with a readable message for anything unusable.
 */
export async function preparePhoto(file: File, noun = "photo"): Promise<{ blob: Blob; width: number; height: number }> {
  if (!(UPLOAD_TYPES as readonly string[]).includes(file.type)) throw new ApiError(415, `${file.name}: use a JPEG, PNG or WebP ${noun}.`);
  if (file.size > UPLOAD_MAX_BYTES) throw new ApiError(413, `${file.name} is larger than 15 MB.`);
  try {
    const bitmap = await createImageBitmap(file);
    try {
      return await prepareUpload(file, bitmap);
    } finally {
      bitmap.close();
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(422, `${file.name} couldn't be read as an image.`);
  }
}

/**
 * Uploads one photo: ask the API for a short-lived upload URL, send the file straight to storage,
 * then confirm it with its pixel size. Large photos are resized first. With `id`, a repeat of an
 * upload that already reached the server returns that photo instead of storing a second copy.
 * Throws an ApiError with a readable message on any failure. `kind` "sticker" keeps it as one of the person's graphics.
 */
export async function uploadPhoto(file: File, kind: "photo" | "sticker" = "photo", id?: string): Promise<Photo> {
  const { blob, width, height } = await preparePhoto(file, kind === "sticker" ? "graphic" : "photo");
  try {
    return await uploadAsset(blob, kind, { width, height }, file.name, id);
  } catch (err) {
    // The id is taken (another account, or an upload whose object is already being removed): upload as a new asset.
    if (!id || !(err instanceof ApiError) || err.status !== 409) throw err;
    return uploadAsset(blob, kind, { width, height }, file.name);
  }
}

/** Sends a ready file to storage through a short-lived upload URL and confirms it with its pixel size. */
async function uploadAsset(blob: Blob, kind: "photo" | "sticker" | "thumbnail", size: { width: number; height: number }, name = "The file", id?: string): Promise<Photo> {
  // JSON.stringify leaves out `id` when it is undefined.
  const ticket = await request<UploadTicket>("/api/assets/uploads", { method: "POST", json: { id, kind, mime: blob.type, bytes: blob.size } });
  if (ticket.upload) {
    let put: Response;
    try {
      put = await fetch(ticket.upload.url, { method: ticket.upload.method, headers: ticket.upload.headers, body: blob });
    } catch {
      throw new ApiError(0, `${name} couldn't be uploaded. Check your connection and try again.`);
    }
    if (!put.ok) throw new ApiError(put.status, `${name} couldn't be uploaded (storage answered ${put.status}).`);
  }
  return request<Photo>(`/api/assets/${ticket.asset.id}/complete`, { method: "POST", json: size });
}

/** Uploads a design's preview image and points the design at it (the server removes the old one). */
export async function uploadDesignThumbnail(designId: string, blob: Blob, size: { width: number; height: number }): Promise<void> {
  const asset = await uploadAsset(blob, "thumbnail", size, "The preview");
  await request<void>(`/api/designs/${designId}/thumbnail`, { method: "PUT", json: { assetId: asset.id } });
}

export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_MS = 60_000;
export const VIDEO_MAX_SIDE = 3840;

export function listClips(cursor?: string | null): Promise<Page<Photo>> {
  const params = new URLSearchParams({ kind: "video", limit: "48" });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/assets?${params}`);
}

/** The clip's pixel size and length, read by the browser (the server reads the length again from the file). */
function readVideoInfo(file: File): Promise<{ width: number; height: number; durationMs: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    const done = () => URL.revokeObjectURL(url);
    const finish = () => {
      done();
      if (!video.videoWidth) reject(new Error("no picture"));
      else if (!Number.isFinite(video.duration)) reject(new Error("no length"));
      else resolve({ width: video.videoWidth, height: video.videoHeight, durationMs: Math.round(video.duration * 1000) });
    };
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) return finish();
      // Some recorders (browsers' own included) leave the length out of WebM files. Seeking past the
      // end makes the browser find it; the server still has to read it from the file.
      video.ondurationchange = () => Number.isFinite(video.duration) && finish();
      video.onseeked = finish;
      video.currentTime = Number.MAX_SAFE_INTEGER;
    };
    video.onerror = () => {
      done();
      reject(new Error("unreadable"));
    };
    video.src = url;
  });
}

/**
 * Uploads one video clip: checked in the browser first (type, size, length, resolution), then the
 * same ticket, direct upload and confirm as photos. The server reads the length from the file again.
 */
export async function uploadVideo(file: File): Promise<Photo> {
  if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) throw new ApiError(415, `${file.name}: use an MP4 or WebM video.`);
  if (file.size > VIDEO_MAX_BYTES) throw new ApiError(413, `${file.name} is larger than 50 MB.`);
  let info: { width: number; height: number; durationMs: number };
  try {
    info = await readVideoInfo(file);
  } catch (err) {
    throw new ApiError(
      422,
      err instanceof Error && err.message === "no length" ? `We couldn't read how long ${file.name} is. Try saving it again as an MP4.` : `${file.name} couldn't be played in this browser.`,
    );
  }
  if (info.durationMs > VIDEO_MAX_MS) throw new ApiError(422, `${file.name} is longer than 60 seconds. Trim it and try again.`);
  if (Math.max(info.width, info.height) > VIDEO_MAX_SIDE) throw new ApiError(422, `${file.name} is larger than 4K.`);
  const ticket = await request<UploadTicket>("/api/assets/uploads", { method: "POST", json: { kind: "video", mime: file.type, bytes: file.size } });
  // Only a repeat of a client-chosen id comes back without an upload URL, and this request sends none.
  const upload = ticket.upload!;
  let put: Response;
  try {
    put = await fetch(upload.url, { method: upload.method, headers: upload.headers, body: file });
  } catch {
    throw new ApiError(0, `${file.name} couldn't be uploaded. Check your connection and try again.`);
  }
  if (!put.ok) throw new ApiError(put.status, `${file.name} couldn't be uploaded (storage answered ${put.status}).`);
  return request<Photo>(`/api/assets/${ticket.asset.id}/complete`, { method: "POST", json: { width: info.width, height: info.height } });
}

export const AUDIO_MAX_BYTES = 20 * 1024 * 1024;
export const AUDIO_MAX_MS = 600_000;
/** What the file picker offers. Browsers name the same formats differently, so extensions are listed too. */
export const AUDIO_ACCEPT = ".mp3,.m4a,.wav,.ogg,.oga,.opus,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg";

type AudioMime = "audio/mpeg" | "audio/mp4" | "audio/wav" | "audio/ogg";
const AUDIO_TYPE_NAMES: Record<string, AudioMime> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/ogg": "audio/ogg",
  "audio/opus": "audio/ogg",
  "application/ogg": "audio/ogg",
};
const AUDIO_EXTENSIONS: Record<string, AudioMime> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg" };

/** The type the server knows a sound file by, from what the browser says or else the file's extension. */
export function audioMimeOf(file: File): AudioMime | null {
  return AUDIO_TYPE_NAMES[file.type.toLowerCase()] ?? AUDIO_EXTENSIONS[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export function listSounds(cursor?: string | null): Promise<Page<Photo>> {
  const params = new URLSearchParams({ kind: "audio", limit: "48" });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/assets?${params}`);
}

/** How long the browser says a sound file plays, or null when it can't tell (the server reads it again). */
function readAudioLength(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    const done = (ms: number | null) => {
      URL.revokeObjectURL(url);
      resolve(ms);
    };
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}

/**
 * Uploads one sound file (music, a voice-over): checked in the browser first (type, size, length), then
 * the same ticket, direct upload and confirm as photos, with the file's name to show in the editor.
 */
export async function uploadAudio(file: File): Promise<Photo> {
  const mime = audioMimeOf(file);
  if (!mime) throw new ApiError(415, `${file.name}: use an MP3, M4A, WAV or Ogg sound file.`);
  if (file.size > AUDIO_MAX_BYTES) throw new ApiError(413, `${file.name} is larger than 20 MB. Save it as an MP3 to make it smaller.`);
  const length = await readAudioLength(file);
  if (length !== null && length > AUDIO_MAX_MS) throw new ApiError(422, `${file.name} is longer than 10 minutes. Trim it and try again.`);
  const ticket = await request<UploadTicket>("/api/assets/uploads", { method: "POST", json: { kind: "audio", mime, bytes: file.size, name: file.name } });
  // Without a client-chosen id the server always makes a new pending asset, so there is always an upload URL.
  const upload = ticket.upload!;
  let put: Response;
  try {
    put = await fetch(upload.url, { method: upload.method, headers: upload.headers, body: file });
  } catch {
    throw new ApiError(0, `${file.name} couldn't be uploaded. Check your connection and try again.`);
  }
  if (!put.ok) throw new ApiError(put.status, `${file.name} couldn't be uploaded (storage answered ${put.status}).`);
  return request<Photo>(`/api/assets/${ticket.asset.id}/complete`, { method: "POST", json: {} });
}

/** A stock photo from Pexels (see server/stock/pexels.ts). */
export type StockPhoto = {
  id: number;
  width: number;
  height: number;
  alt: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
  color: string;
  thumb: string;
  full: string;
};

export function searchStock(q: string, page = 1): Promise<{ photos: StockPhoto[]; nextPage: number | null }> {
  return request(`/api/stock/search?${new URLSearchParams({ q, page: String(page) })}`);
}

/** Pexels files load through this site, so the page only ever shows its own images. */
export const stockImageUrl = (src: string) => `/api/stock/image?${new URLSearchParams({ src })}`;

/** Copies a Pexels photo into the user's photos (an ordinary upload), so designs can use it like their own. */
export async function importStockPhoto(photo: StockPhoto): Promise<Photo> {
  let res: Response;
  try {
    res = await fetch(stockImageUrl(photo.full));
  } catch {
    throw new ApiError(0, "The photo couldn't be loaded. Check your connection and try again.");
  }
  if (!res.ok) throw new ApiError(res.status, "The photo couldn't be loaded from Pexels. Try another one.");
  const blob = await res.blob();
  return uploadPhoto(new File([blob], `pexels-${photo.id}.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type }));
}

export type BugReportInput = { summary: string; expected: string; steps: string; page: string };

export function sendBugReport(report: BugReportInput): Promise<{ id: string }> {
  return request<{ id: string }>("/api/bug-reports", { method: "POST", json: report });
}

export const FONT_MAX_BYTES = 2 * 1024 * 1024;
export const FONT_ACCEPT = ".ttf,.otf,.woff2";

type FontMime = "font/ttf" | "font/otf" | "font/woff2";
const FONT_EXTENSIONS: Record<string, FontMime> = { ttf: "font/ttf", otf: "font/otf", woff2: "font/woff2" };

/** The account's font files, newest first. */
export function listFonts(cursor?: string | null): Promise<Page<Photo>> {
  const params = new URLSearchParams({ kind: "font", limit: "48" });
  if (cursor) params.set("cursor", cursor);
  return request(`/api/assets?${params}`);
}

/** Uploads one font file (TrueType, OpenType or WOFF2, up to 2 MB). The server checks the file's header. */
export async function uploadFont(file: File): Promise<Photo> {
  const mime = FONT_EXTENSIONS[file.name.split(".").pop()?.toLowerCase() ?? ""];
  if (!mime) throw new ApiError(415, `${file.name}: use a TTF, OTF or WOFF2 font.`);
  if (file.size > FONT_MAX_BYTES) throw new ApiError(413, `${file.name} is larger than 2 MB. Use a smaller font file.`);
  const ticket = await request<UploadTicket>("/api/assets/uploads", { method: "POST", json: { kind: "font", mime, bytes: file.size, name: file.name } });
  // Without a client-chosen id the server always makes a new pending asset, so there is always an upload URL.
  const upload = ticket.upload!;
  let put: Response;
  try {
    put = await fetch(upload.url, { method: upload.method, headers: upload.headers, body: file });
  } catch {
    throw new ApiError(0, `${file.name} couldn't be uploaded. Check your connection and try again.`);
  }
  if (!put.ok) throw new ApiError(put.status, `${file.name} couldn't be uploaded (storage answered ${put.status}).`);
  return request<Photo>(`/api/assets/${ticket.asset.id}/complete`, { method: "POST", json: {} });
}
