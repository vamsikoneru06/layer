import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { assets, designs } from "../../database/schema";
import { collabHandlers } from "../collab/handlers";
import { runCleanup } from "../cron/cleanup";
import { shareHandlers } from "../shares/handlers";
import { designHandlers } from "./handlers";
import { designPageHandlers } from "./pages-handlers";

const DAY = 86_400_000;
const START = Date.parse("2026-12-22T09:00:00.000Z");
let clock = START;
let t: TestDb;
const storage = memoryStorage();
let h: ReturnType<typeof designHandlers>;
let pages: ReturnType<typeof designPageHandlers>;
let collab: ReturnType<typeof collabHandlers>;
let shares: ReturnType<typeof shareHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  const deps = testDeps(t.db, { now: () => new Date((clock += 1000)) });
  h = designHandlers(deps, storage);
  pages = designPageHandlers(deps);
  collab = collabHandlers(deps, storage);
  shares = shareHandlers(deps, storage);
});
afterAll(() => t.close());

type Who = { id: string };
const trash = (as: Who, id: string) => call(h.remove, { method: "DELETE", as, params: { id } });
const restore = (as: Who, id: string) => call(h.restoreFromTrash, { method: "POST", as, params: { id } });
const forGood = (as: Who, id: string) => call(h.deleteForGood, { method: "DELETE", as, params: { id } });
const inTrash = async (as: Who) => (await call(h.listTrash, { as })).body.items.map((d: { id: string }) => d.id);
const inDesigns = async (as: Who) => (await call(h.list, { as })).body.items.map((d: { id: string }) => d.id);
const exists = async (id: string) => (await t.db.select({ id: designs.id }).from(designs).where(eq(designs.id, id))).length === 1;

describe("Trash", () => {
  it("moves a design out of every list and back, unchanged", async () => {
    const alice = await createUser(t.db);
    const d = await createDesign(t.db, alice.id, emptyDoc());
    expect((await trash(alice, d.id)).status).toBe(204);
    expect((await trash(alice, d.id)).status).toBe(404);
    expect(await inDesigns(alice)).toEqual([]);
    const [item] = (await call(h.listTrash, { as: alice })).body.items;
    expect(item).toMatchObject({ id: d.id, title: d.title, format: "ig-post" });
    expect(Date.parse(item.deletedAt)).toBeGreaterThan(START);

    expect((await restore(alice, d.id)).status).toBe(204);
    expect((await restore(alice, d.id)).status).toBe(404);
    expect(await inTrash(alice)).toEqual([]);
    const back = await call(h.get, { as: alice, params: { id: d.id } });
    expect(back.body).toMatchObject({ version: d.version, updatedAt: d.updatedAt.toISOString() });
  });

  it("closes a design in Trash to its owner's edits, its editors and its share links, until it's restored", async () => {
    const [alice, bob] = [await createUser(t.db), await createUser(t.db)];
    const d = await createDesign(t.db, alice.id, emptyDoc());
    const invite = await call(collab.createInvite, { method: "POST", as: alice, params: { id: d.id } });
    const inviteToken = invite.body.url.split("/invite/")[1];
    await call(collab.acceptInvite, { method: "POST", as: bob, params: { token: inviteToken } });
    const share = await call(shares.create, { method: "POST", as: alice, params: { id: d.id } });
    const token = share.body.url.split("/s/")[1];
    const view = () => call(shares.view, { params: { token } });
    const asBob = () => call(h.get, { as: bob, params: { id: d.id } });
    const save = (as: Who) => call(h.save, { method: "PUT", as, params: { id: d.id }, body: { doc: emptyDoc(), version: d.version } });
    expect([(await view()).status, (await asBob()).status]).toEqual([200, 200]);

    await trash(alice, d.id);
    const closed = await Promise.all([
      view(),
      asBob(),
      save(bob),
      save(alice),
      call(h.patch, { method: "PATCH", as: alice, params: { id: d.id }, body: { title: "x" } }),
      call(h.duplicate, { method: "POST", as: alice, params: { id: d.id } }),
      call(pages.list, { as: alice, params: { id: d.id } }),
      call(shares.create, { method: "POST", as: alice, params: { id: d.id } }),
      call(collab.createInvite, { method: "POST", as: alice, params: { id: d.id } }),
      call(collab.previewInvite, { as: bob, params: { token: inviteToken } }),
    ]);
    expect(closed.map((r) => r.status)).toEqual(closed.map(() => 404));
    expect((await call(collab.sharedWithMe, { as: bob })).body.items).toEqual([]);

    await restore(alice, d.id);
    expect([(await view()).status, (await asBob()).status]).toEqual([200, 200]);
  });

  it("is the owner's alone: strangers and editors can't list, restore, delete or empty it", async () => {
    const [alice, bob] = [await createUser(t.db), await createUser(t.db)];
    const d = await createDesign(t.db, alice.id, emptyDoc());
    const invite = await call(collab.createInvite, { method: "POST", as: alice, params: { id: d.id } });
    await call(collab.acceptInvite, { method: "POST", as: bob, params: { token: invite.body.url.split("/invite/")[1] } });
    await trash(alice, d.id);
    expect(await inTrash(bob)).toEqual([]);
    expect((await restore(bob, d.id)).status).toBe(404);
    expect((await forGood(bob, d.id)).status).toBe(404);
    expect((await call(h.emptyTrash, { method: "DELETE", as: bob })).body).toEqual({ deleted: 0, more: false });
    expect(await inTrash(alice)).toEqual([d.id]);
    expect((await call(h.listTrash)).status).toBe(401);
  });

  it("deletes for good only what's in Trash, with its preview unless a copy still shows it", async () => {
    const alice = await createUser(t.db);
    const thumb = await createAsset(t.db, { ownerId: alice.id, kind: "thumbnail" });
    const d = await createDesign(t.db, alice.id, emptyDoc(), { thumbnailAssetId: thumb.id });
    const copy = await createDesign(t.db, alice.id, emptyDoc(), { thumbnailAssetId: thumb.id });
    const thumbLeft = async () => (await t.db.select().from(assets).where(eq(assets.id, thumb.id))).length;
    expect((await forGood(alice, d.id)).status).toBe(404);
    await trash(alice, d.id);
    expect((await forGood(alice, d.id)).status).toBe(204);
    expect([await exists(d.id), await thumbLeft()]).toEqual([false, 1]);
    await trash(alice, copy.id);
    await forGood(alice, copy.id);
    expect(await thumbLeft()).toBe(0);
  });

  it("empties in batches and says when more are left", async () => {
    const alice = await createUser(t.db);
    const kept = await createDesign(t.db, alice.id, emptyDoc());
    await t.db.insert(designs).values(Array.from({ length: 51 }, () => ({ ownerId: alice.id, title: "x", doc: emptyDoc(), deletedAt: new Date(START) })));
    expect((await call(h.emptyTrash, { method: "DELETE", as: alice })).body).toEqual({ deleted: 50, more: true });
    expect((await call(h.emptyTrash, { method: "DELETE", as: alice })).body).toEqual({ deleted: 1, more: false });
    expect(await inDesigns(alice)).toEqual([kept.id]);
  });

  it("is emptied by the daily cleanup after 30 days, and not before", async () => {
    const alice = await createUser(t.db);
    const now = new Date(START + 60 * DAY);
    const at = (days: number) => createDesign(t.db, alice.id, emptyDoc(), { deletedAt: new Date(now.getTime() - days * DAY) });
    const [old, recent, live] = [await at(31), await at(29), await createDesign(t.db, alice.id, emptyDoc())];
    const result = await runCleanup(t.db, storage, now);
    expect(result.trashedDesignsDeleted).toBeGreaterThanOrEqual(1);
    expect([await exists(old.id), await exists(recent.id), await exists(live.id)]).toEqual([false, true, true]);
  });
});
