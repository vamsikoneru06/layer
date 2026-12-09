import { eq } from "drizzle-orm";
import { hasLoneSurrogate } from "../text";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { docWithClip, docWithPhoto, docWithSound, emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { assetHandlers } from "../assets/handlers";
import { storageUsedBytes } from "../assets/repository";
import { UPLOAD_LIMITS } from "../assets/service";
import type { ObjectRef } from "../storage/types";
import { assets, designs, storageDeletions } from "../../database/schema";
import { designHandlers } from "../designs/handlers";
import { createPage } from "../designs/pages";
import { shareHandlers } from "./handlers";

let t: TestDb;
let storage: ReturnType<typeof memoryStorage>;
let h: ReturnType<typeof shareHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  storage = memoryStorage();
  h = shareHandlers(testDeps(t.db), storage);
});
afterAll(() => t.close());

async function sharedWithPhoto() {
  const owner = await createUser(t.db);
  const photo = await createAsset(t.db, { ownerId: owner.id });
  storage.put("private", photo.storageKey, new Uint8Array(photo.bytes));
  const design = await createDesign(t.db, owner.id, docWithPhoto(photo.id));
  const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
  return { owner, photo, design, token: body.token as string, linkId: body.id as string };
}
const remix = (as: { id: string } | null, token: string, handlers = h) => call(handlers.remix, { method: "POST", as, path: `/api/shared/${token}/remix`, params: { token } });

describe("POST /api/shared/:token/remix", () => {
  it("gives the remixer their own design with copies of the sharer's photos", async () => {
    const { owner, photo, design, token } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    const res = await remix(bob, token);
    expect(res.status).toBe(201);
    expect(res.body.title).toBe(`Remix of ${design.title}`);
    const copyId = res.body.doc.nodes.photo1.content.assetId;
    expect(copyId).not.toBe(photo.id);
    const [copy] = await t.db.select().from(assets).where(eq(assets.id, copyId));
    expect(copy).toMatchObject({ ownerId: bob.id, visibility: "private", status: "ready", kind: "photo", storageKey: `u/${bob.id}/${copyId}` });
    expect(storage.has("private", copy!.storageKey)).toBe(true);

    // The owner takes the photo off their design first: a photo still on a design can't be deleted.
    await t.db.update(designs).set({ doc: emptyDoc("Shared") }).where(eq(designs.id, design.id));
    expect((await call(assetHandlers(testDeps(t.db), storage).remove, { method: "DELETE", as: owner, params: { id: photo.id } })).status).toBe(204);
    expect(storage.has("private", copy!.storageKey)).toBe(true);
    const saved = await call(designHandlers(testDeps(t.db)).save, { method: "PUT", as: bob, params: { id: res.body.id }, body: { doc: res.body.doc, version: 1 } });
    expect(saved.status).toBe(200);
  });

  it("copies the sharer's video clips too, as clips of the same length", async () => {
    const owner = await createUser(t.db);
    const clip = await createAsset(t.db, { ownerId: owner.id, kind: "video", mime: "video/mp4", width: 1280, height: 720, durationMs: 4000 });
    storage.put("private", clip.storageKey, new Uint8Array(clip.bytes));
    const design = await createDesign(t.db, owner.id, docWithClip(clip.id));
    const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
    const bob = await createUser(t.db);
    const res = await remix(bob, body.token as string);
    expect(res.status).toBe(201);
    const copyId = res.body.doc.nodes.photo1.content.assetId;
    expect(copyId).not.toBe(clip.id);
    expect(res.body.doc.assets[copyId]).toMatchObject({ kind: "video", durationMs: 4000 });
    const [copy] = await t.db.select().from(assets).where(eq(assets.id, copyId));
    expect(copy).toMatchObject({ ownerId: bob.id, kind: "video", mime: "video/mp4", durationMs: 4000, status: "ready" });
    expect(storage.has("private", copy!.storageKey)).toBe(true);
  });

  it("copies the sharer's music too, with its name, and points the track at the copy", async () => {
    const owner = await createUser(t.db);
    const song = await createAsset(t.db, { ownerId: owner.id, kind: "audio", mime: "audio/mpeg", width: null, height: null, durationMs: 30_000, name: "Song.mp3" });
    storage.put("private", song.storageKey, new Uint8Array(song.bytes));
    const design = await createDesign(t.db, owner.id, docWithSound(song.id));
    const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
    const bob = await createUser(t.db);
    const res = await remix(bob, body.token as string);
    expect(res.status).toBe(201);
    const copyId = res.body.doc.video.audio[0].assetId;
    expect(copyId).not.toBe(song.id);
    expect(res.body.doc.assets[copyId]).toMatchObject({ kind: "audio", durationMs: 30_000 });
    const [copy] = await t.db.select().from(assets).where(eq(assets.id, copyId));
    expect(copy).toMatchObject({ ownerId: bob.id, kind: "audio", mime: "audio/mpeg", durationMs: 30_000, name: "Song.mp3", status: "ready" });
  });

  it("counts the copies toward the remixer's quota, copying nothing when it's full", async () => {
    const { token, photo } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    await createAsset(t.db, { ownerId: bob.id, bytes: UPLOAD_LIMITS.storageQuotaBytes - photo.bytes + 1 });
    expect((await remix(bob, token)).status).toBe(422);
    expect(await t.db.select().from(designs).where(eq(designs.ownerId, bob.id))).toEqual([]);
    expect([...storage.objects.keys()].some((k) => k.includes(`u/${bob.id}/`))).toBe(false);
  });

  it("turns photos that no longer exist into empty placeholders", async () => {
    const { photo, token } = await sharedWithPhoto();
    await t.db.delete(assets).where(eq(assets.id, photo.id));
    const bob = await createUser(t.db);
    const res = await remix(bob, token);
    expect(res.status).toBe(201);
    expect(res.body.doc.nodes.photo1).toMatchObject({ content: null, placeholder: true });
    expect(res.body.doc.assets).toEqual({});
  });

  it("answers 401 to guests, 410 for revoked links and 404 for unknown ones", async () => {
    const { owner, design, token, linkId } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    expect((await remix(null, token)).status).toBe(401);
    expect((await remix(bob, "C".repeat(22))).status).toBe(404);
    await call(h.revoke, { method: "DELETE", as: owner, params: { id: design.id, linkId } });
    expect((await remix(bob, token)).status).toBe(410);
  });

  it("answers 503 and queues what it copied when storage fails", async () => {
    const { photo, token } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    storage.failCopy.add(photo.storageKey);
    const res = await remix(bob, token);
    storage.failCopy.delete(photo.storageKey);
    expect(res.status).toBe(503);
    expect(await t.db.select().from(designs).where(eq(designs.ownerId, bob.id))).toEqual([]);
    const queued = await t.db.select().from(storageDeletions);
    expect(queued.some((r) => r.storageKey.startsWith(`u/${bob.id}/`))).toBe(true);
  });

  it("registers each copy for deletion, charged to the remixer, before copying it, and clears that once saved", async () => {
    const { photo, token } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    const before = await storageUsedBytes(t.db, bob.id);
    const seen: { rows: number; used: number }[] = [];
    const watching = {
      ...storage,
      copy: async (from: ObjectRef, to: ObjectRef) => {
        const rows = await t.db.select().from(storageDeletions).where(eq(storageDeletions.storageKey, to.key));
        expect(rows).toMatchObject([{ bucket: "private", ownerId: bob.id, bytes: photo.bytes }]);
        expect(rows[0]!.notBefore.getTime()).toBeGreaterThan(Date.now());
        seen.push({ rows: rows.length, used: await storageUsedBytes(t.db, bob.id) });
        await storage.copy(from, to);
      },
    };
    const res = await remix(bob, token, shareHandlers(testDeps(t.db), watching));
    expect(res.status).toBe(201);
    expect(seen).toEqual([{ rows: 1, used: before + photo.bytes }]);
    const copyKey = `u/${bob.id}/${res.body.doc.nodes.photo1.content.assetId}`;
    expect(await t.db.select().from(storageDeletions).where(eq(storageDeletions.storageKey, copyKey))).toEqual([]);
    expect(await storageUsedBytes(t.db, bob.id)).toBe(before + photo.bytes);
  });

  it("uses the storage's own quota when it is smaller (database storage)", async () => {
    const { token, photo } = await sharedWithPhoto();
    const bob = await createUser(t.db);
    await createAsset(t.db, { ownerId: bob.id, bytes: 1_500 });
    const small = shareHandlers(testDeps(t.db), { ...storage, quotaBytes: 2_000 });
    const res = await remix(bob, token, small);
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ limitBytes: 2_000 });
    expect(photo.bytes).toBe(1_000);
  });

  it("keeps a long title with an emoji at the cut valid", async () => {
    const owner = await createUser(t.db);
    const doc = emptyDoc("a".repeat(110) + "😀");
    const design = await createDesign(t.db, owner.id, doc);
    const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
    const bob = await createUser(t.db);
    const res = await remix(bob, body.token);
    expect(res.status).toBe(201);
    expect(res.body.title).not.toSatisfy(hasLoneSurrogate);
    expect(res.body.title.startsWith("Remix of aaa")).toBe(true);
  });

  it("remixes a design without photos even when storage isn't configured", async () => {
    const owner = await createUser(t.db);
    const design = await createDesign(t.db, owner.id, emptyDoc());
    const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
    const bob = await createUser(t.db);
    expect((await remix(bob, body.token, shareHandlers(testDeps(t.db), null))).status).toBe(201);
  });

  it("copies only the first page's photos, so a photo used only on a later page stays with the sharer", async () => {
    const owner = await createUser(t.db);
    const onFirst = await createAsset(t.db, { ownerId: owner.id });
    const onLater = await createAsset(t.db, { ownerId: owner.id });
    storage.put("private", onFirst.storageKey, new Uint8Array(onFirst.bytes));
    const design = await createDesign(t.db, owner.id, docWithPhoto(onFirst.id));
    await createPage({ db: t.db, now: () => new Date() }, owner.id, design.id, { doc: docWithPhoto(onLater.id) });
    const { body } = await call(h.create, { method: "POST", as: owner, params: { id: design.id } });
    const bob = await createUser(t.db);
    const res = await remix(bob, body.token);
    expect(res.status).toBe(201);
    expect(Object.keys(res.body.doc.assets)).toHaveLength(1);
    expect(await t.db.select().from(assets).where(eq(assets.ownerId, bob.id))).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain(onLater.id);
  });
});
