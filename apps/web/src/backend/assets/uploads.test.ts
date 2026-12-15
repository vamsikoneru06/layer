import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { createAsset, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { assets, storageDeletions } from "../../database/schema";
import { processStorageDeletions } from "../storage/outbox";
import type { ObjectRef } from "../storage/types";
import { assetHandlers } from "./handlers";
import { storageUsedBytes } from "./repository";
import { UPLOAD_LIMITS } from "./service";

let t: TestDb;
let storage: ReturnType<typeof memoryStorage>;
let h: ReturnType<typeof assetHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  storage = memoryStorage();
  h = assetHandlers(testDeps(t.db), storage);
});
afterAll(() => t.close());

const MB = 1024 * 1024;
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
function file(length: number, signature: number[] = PNG_SIG): Uint8Array {
  const bytes = new Uint8Array(length);
  bytes.set(signature.slice(0, length));
  return bytes;
}

async function requestUpload(owner: { id: string }, body: Record<string, unknown> = { kind: "photo", mime: "image/png", bytes: 64 }) {
  return call(h.requestUpload, { method: "POST", as: owner, body });
}
const stagingOf = (ownerId: string, assetId: string) => `staging/${ownerId}/${assetId}`;
const finalOf = (ownerId: string, assetId: string) => `u/${ownerId}/${assetId}`;
const complete = (owner: { id: string }, id: string) => call(h.complete, { method: "POST", as: owner, params: { id }, body: { width: 1200, height: 900 } });

describe("POST /api/assets/uploads", () => {
  it("creates a pending asset and a presigned PUT to a staging key, bound to the declared type and size", async () => {
    const alice = await createUser(t.db);
    const res = await requestUpload(alice);
    expect(res.status).toBe(201);
    expect(res.body.asset).toMatchObject({ kind: "photo", mime: "image/png", bytes: 64, status: "pending", visibility: "private" });
    const url = new URL(res.body.upload.url);
    expect(url.pathname).toBe(`/private/${stagingOf(alice.id, res.body.asset.id)}`);
    expect(url.searchParams.get("type")).toBe("image/png");
    expect(url.searchParams.get("length")).toBe("64");
    expect(url.searchParams.get("expires")).toBe("300");
    expect(res.body.upload).toMatchObject({ method: "PUT", headers: { "content-type": "image/png" } });
    // The staging object is deleted only after the URL has expired, and counts toward the quota until then.
    const queued = await t.db.select().from(storageDeletions).where(eq(storageDeletions.assetId, res.body.asset.id));
    expect(queued).toMatchObject([{ bucket: "private", storageKey: stagingOf(alice.id, res.body.asset.id), ownerId: alice.id, bytes: 64 }]);
    const createdAt = new Date(res.body.asset.createdAt).getTime();
    expect(queued[0]!.notBefore.getTime() - createdAt).toBe((UPLOAD_LIMITS.uploadUrlSeconds + 3600) * 1000);
  });

  it.each([
    { kind: "photo", mime: "image/svg+xml", bytes: 10 },
    { kind: "sticker", mime: "image/svg+xml", bytes: 10 },
    { kind: "sticker", mime: "video/mp4", bytes: 10 },
    { kind: "photo", mime: "image/png", bytes: 0 },
    { kind: "photo", mime: "image/png", bytes: 15 * MB + 1 },
    { kind: "photo", mime: "image/png", bytes: 10, storageKey: "u/someone-else/x" },
  ])("rejects %j with 400", async (body) => {
    const alice = await createUser(t.db);
    expect((await requestUpload(alice, body)).status).toBe(400);
  });

  it("enforces the 500 MB quota, counting pending uploads", async () => {
    const alice = await createUser(t.db);
    await createAsset(t.db, { ownerId: alice.id, bytes: UPLOAD_LIMITS.storageQuotaBytes - 100 });
    expect((await requestUpload(alice, { kind: "photo", mime: "image/png", bytes: 60 })).status).toBe(201);
    const over = await requestUpload(alice, { kind: "photo", mime: "image/png", bytes: 60 });
    expect(over.status).toBe(422);
    expect(over.body).toMatchObject({ limitBytes: UPLOAD_LIMITS.storageQuotaBytes, usedBytes: UPLOAD_LIMITS.storageQuotaBytes - 40 });
  });

  it("keeps counting a deleted upload toward the quota until its URL has expired and the staging object is gone", async () => {
    const alice = await createUser(t.db);
    await createAsset(t.db, { ownerId: alice.id, bytes: UPLOAD_LIMITS.storageQuotaBytes - 100 });
    const first = await requestUpload(alice, { kind: "photo", mime: "image/png", bytes: 60 });
    expect(first.status).toBe(201);
    expect((await call(h.remove, { method: "DELETE", as: alice, params: { id: first.body.asset.id } })).status).toBe(204);
    // The deleted upload's URL could still write its staging object, so its bytes still count.
    expect((await requestUpload(alice, { kind: "photo", mime: "image/png", bytes: 60 })).status).toBe(422);
    const afterExpiry = new Date(Date.now() + (UPLOAD_LIMITS.uploadUrlSeconds + 3600) * 1000 + 1000);
    await processStorageDeletions(t.db, storage, afterExpiry, { assetId: first.body.asset.id });
    expect((await requestUpload(alice, { kind: "photo", mime: "image/png", bytes: 60 })).status).toBe(201);
  });

  it("allows 60 upload URLs per hour", async () => {
    const bob = await createUser(t.db);
    const fixed = new Date("2026-09-26T10:00:00.000Z");
    const limited = assetHandlers(testDeps(t.db, { now: () => fixed }), storage);
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await call(limited.requestUpload, { method: "POST", as: bob, body: { kind: "photo", mime: "image/png", bytes: 8 } })).status;
    expect(last).toBe(429);
  });

  it("answers 503 when storage isn't configured", async () => {
    const alice = await createUser(t.db);
    const res = await call(assetHandlers(testDeps(t.db), null).requestUpload, { method: "POST", as: alice, body: { kind: "photo", mime: "image/png", bytes: 8 } });
    expect(res.status).toBe(503);
  });
});

describe("POST /api/assets/uploads with a client-chosen id", () => {
  it("gives a repeat the same asset, and counts its bytes once", async () => {
    const alice = await createUser(t.db);
    const id = randomUUID();
    const body = { id, kind: "photo", mime: "image/png", bytes: 64 };
    expect((await requestUpload(alice, body)).status).toBe(201);
    const repeat = await requestUpload(alice, body);
    expect(repeat.status).toBe(200);
    expect(repeat.body.asset).toMatchObject({ id, status: "pending" });
    expect(repeat.body.upload).toMatchObject({ method: "PUT" });
    expect(await t.db.select().from(assets).where(eq(assets.id, id))).toHaveLength(1);
    expect(await t.db.select().from(storageDeletions).where(eq(storageDeletions.assetId, id))).toHaveLength(1);
    expect(await storageUsedBytes(t.db, alice.id)).toBe(64);
  });

  it("tells another owner the id is taken, and leaves the first owner's asset alone", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const id = randomUUID();
    const body = { id, kind: "photo", mime: "image/png", bytes: 64 };
    expect((await requestUpload(alice, body)).status).toBe(201);
    const res = await requestUpload(bob, body);
    expect(res.status).toBe(409);
    expect(res.body.detail).toBe("That upload id is already in use.");
    expect(JSON.stringify(res.body)).not.toContain(alice.id);
    const [row] = await t.db.select().from(assets).where(eq(assets.id, id));
    expect(row).toMatchObject({ ownerId: alice.id, bytes: 64, status: "pending" });
  });

  it("refuses an id that was used for a different file", async () => {
    const alice = await createUser(t.db);
    const id = randomUUID();
    expect((await requestUpload(alice, { id, kind: "photo", mime: "image/png", bytes: 64 })).status).toBe(201);
    const res = await requestUpload(alice, { id, kind: "photo", mime: "image/png", bytes: 65 });
    expect(res.status).toBe(409);
    expect(res.body.detail).toBe("That upload id was already used for a different file.");
  });

  it("won't reuse an id whose object is still queued for deletion, since that delete would remove the new object", async () => {
    const alice = await createUser(t.db);
    const id = randomUUID();
    const body = { id, kind: "photo", mime: "image/png", bytes: 64 };
    expect((await requestUpload(alice, body)).status).toBe(201);
    await t.db.delete(assets).where(eq(assets.id, id));
    const res = await requestUpload(alice, body);
    expect(res.status).toBe(409);
    expect(await t.db.select().from(assets).where(eq(assets.id, id))).toHaveLength(0);
  });

  it("hands back a ready asset with no upload URL and queues nothing more", async () => {
    const alice = await createUser(t.db);
    const id = randomUUID();
    const body = { id, kind: "photo", mime: "image/png", bytes: 64 };
    expect((await requestUpload(alice, body)).status).toBe(201);
    storage.put("private", stagingOf(alice.id, id), file(64));
    expect((await complete(alice, id)).status).toBe(200);
    const queued = await t.db.select().from(storageDeletions).where(eq(storageDeletions.assetId, id));
    const repeat = await requestUpload(alice, body);
    expect(repeat.status).toBe(200);
    expect(repeat.body).toMatchObject({ asset: { id, status: "ready" }, upload: null });
    expect(await t.db.select().from(storageDeletions).where(eq(storageDeletions.assetId, id))).toHaveLength(queued.length);
  });

  it("rejects an id that isn't a UUID with 400", async () => {
    const alice = await createUser(t.db);
    expect((await requestUpload(alice, { id: "not-a-uuid", kind: "photo", mime: "image/png", bytes: 64 })).status).toBe(400);
  });
});

describe("POST /api/assets/:id/complete", () => {
  it("marks a genuine upload ready and is idempotent", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    const first = await complete(alice, body.asset.id);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ id: body.asset.id, status: "ready", width: 1200, height: 900 });
    expect((await complete(alice, body.asset.id)).body.status).toBe("ready");
  });

  it("keeps a graphic (the person's own sticker or logo) as its own kind, checked like a photo", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice, { kind: "sticker", mime: "image/png", bytes: 64 });
    expect(body.asset).toMatchObject({ kind: "sticker", status: "pending" });
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    expect((await complete(alice, body.asset.id)).body).toMatchObject({ kind: "sticker", status: "ready" });
    const listed = await call(h.list, { as: alice, path: "/api/assets?kind=sticker" });
    expect(listed.body.items.map((a: { id: string }) => a.id)).toEqual([body.asset.id]);
  });

  it("answers 409 before the file has been uploaded, leaving the asset pending", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    expect((await complete(alice, body.asset.id)).status).toBe(409);
    const [row] = await t.db.select().from(assets).where(eq(assets.id, body.asset.id));
    expect(row?.status).toBe("pending");
  });

  it("rejects a size mismatch and removes both the row and the object", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(65));
    expect((await complete(alice, body.asset.id)).status).toBe(422);
    expect(await t.db.select().from(assets).where(eq(assets.id, body.asset.id))).toEqual([]);
    expect(storage.has("private", finalOf(alice.id, body.asset.id))).toBe(false);
  });

  it.each([
    ["SVG disguised as PNG", "image/png", Array.from(new TextEncoder().encode("<svg onload=alert(1)>"))],
    ["HTML disguised as JPEG", "image/jpeg", Array.from(new TextEncoder().encode("<!doctype html>"))],
    ["a real PNG declared as JPEG", "image/jpeg", PNG_SIG],
  ])("rejects %s", async (_name, mime, signature) => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice, { kind: "photo", mime, bytes: 64 });
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64, signature));
    expect((await complete(alice, body.asset.id)).status).toBe(422);
    expect(await t.db.select().from(assets).where(eq(assets.id, body.asset.id))).toEqual([]);
    expect(storage.has("private", finalOf(alice.id, body.asset.id))).toBe(false);
  });

  it("queues the object for deletion when storage refuses to remove a rejected file", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    const key = finalOf(alice.id, body.asset.id);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64, [0x3c, 0x73, 0x76, 0x67]));
    storage.failRemove.add(key);
    expect((await complete(alice, body.asset.id)).status).toBe(422);
    const queued = await t.db.select().from(storageDeletions).where(eq(storageDeletions.storageKey, key));
    expect(queued).toMatchObject([{ bucket: "private", storageKey: key, ownerId: alice.id, bytes: 64, attempts: 1 }]);
  });

  it("answers 404 for someone else's asset and for malformed ids", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    expect((await complete(bob, body.asset.id)).status).toBe(404);
    expect((await complete(alice, "not-a-uuid")).status).toBe(404);
  });

  it("verifies a server-side copy, so a stale upload URL can't replace a verified photo", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    expect((await complete(alice, body.asset.id)).status).toBe(200);
    // The upload URL is still valid for a few minutes: overwrite the staging object and complete again.
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64, Array.from(new TextEncoder().encode("<svg onload=alert(1)>"))));
    expect((await complete(alice, body.asset.id)).body.status).toBe("ready");
    const stored = storage.objects.get(`private:${finalOf(alice.id, body.asset.id)}`);
    expect(Array.from(stored!.slice(0, 8))).toEqual(PNG_SIG);
  });

  it("answers 404 and removes its copy when the asset is deleted while it completes", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    const racing = {
      ...storage,
      copy: async (from: ObjectRef, to: ObjectRef) => {
        await storage.copy(from, to);
        await t.db.delete(assets).where(eq(assets.id, body.asset.id));
      },
    };
    const res = await call(assetHandlers(testDeps(t.db), racing).complete, { method: "POST", as: alice, params: { id: body.asset.id }, body: { width: 10, height: 10 } });
    expect(res.status).toBe(404);
    expect(storage.has("private", finalOf(alice.id, body.asset.id))).toBe(false);
    expect(await t.db.select().from(storageDeletions).where(eq(storageDeletions.storageKey, finalOf(alice.id, body.asset.id)))).toEqual([]);
  });

  it.each([{ width: 0, height: 10 }, { width: 10, height: 16_385 }, { width: 10 }, { width: 10, height: 10, status: "ready" }])("rejects dimensions %j with 400", async (dims) => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    expect((await call(h.complete, { method: "POST", as: alice, params: { id: body.asset.id }, body: dims })).status).toBe(400);
  });
});

describe("video clips", () => {
  const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  /** A minimal MP4: ftyp, then moov with an mvhd of the given length (1000 units per second). */
  function mp4(durationMs: number, brand = "isom"): Uint8Array {
    const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const ftyp = [...be32(16), ...ascii("ftyp"), ...ascii(brand), ...be32(0)];
    const mvhdBody = [0, 0, 0, 0, ...be32(0), ...be32(0), ...be32(1000), ...be32(durationMs), ...new Array(80).fill(0)];
    const mvhd = [...be32(mvhdBody.length + 8), ...ascii("mvhd"), ...mvhdBody];
    const moov = [...be32(mvhd.length + 8), ...ascii("moov"), ...mvhd];
    return Uint8Array.from([...ftyp, ...moov]);
  }
  const uploadClip = async (owner: { id: string }, bytes: Uint8Array, mime = "video/mp4") => {
    const { body } = await requestUpload(owner, { kind: "video", mime, bytes: bytes.length });
    storage.put("private", stagingOf(owner.id, body.asset.id), bytes);
    return { id: body.asset.id as string, res: await call(h.complete, { method: "POST", as: owner, params: { id: body.asset.id }, body: { width: 1080, height: 1920 } }) };
  };

  it("accepts an MP4 or WebM up to 50 MB and keeps its length, read from the file", async () => {
    const alice = await createUser(t.db);
    const { id, res } = await uploadClip(alice, mp4(12_345));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, kind: "video", mime: "video/mp4", status: "ready", width: 1080, height: 1920, durationMs: 12_345 });
    const list = await call(h.list, { as: alice, path: "/api/assets?kind=video" });
    expect(list.body.items.map((a: { id: string }) => a.id)).toEqual([id]);
    expect((await requestUpload(alice, { kind: "video", mime: "video/webm", bytes: 50 * MB })).status).toBe(201);
  });

  it.each([
    { kind: "video", mime: "video/quicktime", bytes: 10 },
    { kind: "video", mime: "image/png", bytes: 10 },
    { kind: "photo", mime: "video/mp4", bytes: 10 },
    { kind: "video", mime: "video/mp4", bytes: 50 * MB + 1 },
  ])("rejects %j with 400", async (body) => {
    const alice = await createUser(t.db);
    expect((await requestUpload(alice, body)).status).toBe(400);
  });

  it.each([
    ["longer than a minute", mp4(60_001), "at most 60 seconds"],
    ["a QuickTime movie", mp4(1000, "qt  "), "isn't the MP4 or WebM"],
    ["a PNG", file(200), "isn't the MP4 or WebM"],
    ["missing its length", mp4(0), "couldn't read how long"],
  ])("rejects a clip %s and removes it", async (_name, bytes, message) => {
    const alice = await createUser(t.db);
    const { id, res } = await uploadClip(alice, bytes);
    expect(res.status).toBe(422);
    expect(res.body.detail).toContain(message);
    expect(await t.db.select().from(assets).where(eq(assets.id, id))).toEqual([]);
    expect(storage.has("private", finalOf(alice.id, id))).toBe(false);
  });

  it("refuses clips larger than 4K", async () => {
    const alice = await createUser(t.db);
    const bytes = mp4(1000);
    const { body } = await requestUpload(alice, { kind: "video", mime: "video/mp4", bytes: bytes.length });
    storage.put("private", stagingOf(alice.id, body.asset.id), bytes);
    const res = await call(h.complete, { method: "POST", as: alice, params: { id: body.asset.id }, body: { width: 4096, height: 2160 } });
    expect(res.status).toBe(422);
  });
});

describe("sound files", () => {
  const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  /** A WAV of 8000 bytes a second, so `durationMs` of data is that many bytes over 8. */
  function wav(durationMs: number): Uint8Array {
    const data = (durationMs * 8000) / 1000;
    const fmt = [...ascii("fmt "), ...le32(16), 1, 0, 1, 0, ...le32(8000), ...le32(8000), 1, 0, 8, 0];
    return Uint8Array.from([...ascii("RIFF"), ...le32(4 + fmt.length + 8 + data), ...ascii("WAVE"), ...fmt, ...ascii("data"), ...le32(data), ...new Array(data).fill(128)]);
  }
  const uploadSound = async (owner: { id: string }, bytes: Uint8Array, o: { mime?: string; name?: string } = {}) => {
    const { body } = await requestUpload(owner, { kind: "audio", mime: o.mime ?? "audio/wav", bytes: bytes.length, ...(o.name === undefined ? {} : { name: o.name }) });
    storage.put("private", stagingOf(owner.id, body.asset.id), bytes);
    return { id: body.asset.id as string, res: await call(h.complete, { method: "POST", as: owner, params: { id: body.asset.id }, body: {} }) };
  };

  it("accepts a sound file without a picture size, keeping its name and its length read from the file", async () => {
    const alice = await createUser(t.db);
    const { id, res } = await uploadSound(alice, wav(1500), { name: "Theme\u0007 song.wav" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, kind: "audio", mime: "audio/wav", status: "ready", width: null, height: null, durationMs: 1500, name: "Theme song.wav" });
    const list = await call(h.list, { as: alice, path: "/api/assets?kind=audio" });
    expect(list.body.items.map((a: { id: string }) => a.id)).toEqual([id]);
    expect((await requestUpload(alice, { kind: "audio", mime: "audio/mpeg", bytes: 20 * MB, name: "x".repeat(500) })).body.asset.name).toHaveLength(120);
  });

  it.each([
    { kind: "audio", mime: "audio/flac", bytes: 10 },
    { kind: "audio", mime: "video/mp4", bytes: 10 },
    { kind: "photo", mime: "audio/mpeg", bytes: 10 },
    { kind: "photo", mime: "image/png", bytes: 10, name: "a.png" },
    { kind: "audio", mime: "audio/mpeg", bytes: 20 * MB + 1 },
  ])("rejects %j with 400", async (body) => {
    const alice = await createUser(t.db);
    expect((await requestUpload(alice, body)).status).toBe(400);
  });

  it.each([
    ["longer than ten minutes", wav(600_001), "at most 10 minutes"],
    ["a PNG", file(200), "isn't the MP3, M4A, WAV or Ogg"],
  ])("rejects a sound file %s and removes it", async (_name, bytes, message) => {
    const alice = await createUser(t.db);
    const { id, res } = await uploadSound(alice, bytes);
    expect(res.status).toBe(422);
    expect(res.body.detail).toContain(message);
    expect(await t.db.select().from(assets).where(eq(assets.id, id))).toEqual([]);
    expect(storage.has("private", finalOf(alice.id, id))).toBe(false);
  });

  it("still needs a picture size for a photo", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice);
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    const res = await call(h.complete, { method: "POST", as: alice, params: { id: body.asset.id }, body: {} });
    expect(res.status).toBe(422);
  });
});

describe("GIF photos", () => {
  it("accepts a GIF photo, checked by its header, and marks it ready", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice, { kind: "photo", mime: "image/gif", bytes: 64 });
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]));
    const res = await complete(alice, body.asset.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: "photo", mime: "image/gif", status: "ready" });
  });
});

describe("custom fonts", () => {
  it("accepts a TrueType font, checked by its header, and marks it ready without a picture size", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice, { kind: "font", mime: "font/ttf", bytes: 64, name: "Brand Sans.ttf" });
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64, [0x00, 0x01, 0x00, 0x00]));
    const res = await complete(alice, body.asset.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: "font", mime: "font/ttf", status: "ready", width: null, height: null, name: "Brand Sans.ttf" });
  });

  it("removes a file whose header isn't the font it claimed to be", async () => {
    const alice = await createUser(t.db);
    const { body } = await requestUpload(alice, { kind: "font", mime: "font/woff2", bytes: 64 });
    storage.put("private", stagingOf(alice.id, body.asset.id), file(64));
    const res = await complete(alice, body.asset.id);
    expect(res.status).toBe(422);
    expect(res.body.detail).toContain("font it claimed to be");
    expect(await t.db.select().from(assets).where(eq(assets.id, body.asset.id))).toEqual([]);
  });

  it("refuses a font over 2 MB", async () => {
    const alice = await createUser(t.db);
    expect((await requestUpload(alice, { kind: "font", mime: "font/otf", bytes: 2 * MB + 1 })).status).toBe(400);
  });
});
