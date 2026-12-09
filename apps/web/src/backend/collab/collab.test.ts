import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, dbErrorMessage, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { docWithPhoto, emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createFolder, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { testConfig } from "../../../tests/support/config";
import { assetHandlers } from "../assets/handlers";
import { designInvites, designMembers, designPresence } from "../../database/schema";
import { runAsUser } from "../../database/user-scope";
import { designHandlers } from "../designs/handlers";
import { designPageHandlers } from "../designs/pages-handlers";
import { shareHandlers } from "../shares/handlers";
import { collabHandlers } from "./handlers";
import { COLLAB_LIMITS } from "./service";

let t: TestDb;
let clock = Date.parse("2026-12-06T09:00:00.000Z");
const advance = (seconds: number) => (clock += seconds * 1000);
let h: ReturnType<typeof collabHandlers>;
let designs: ReturnType<typeof designHandlers>;
let pages: ReturnType<typeof designPageHandlers>;
let shares: ReturnType<typeof shareHandlers>;
let assets: ReturnType<typeof assetHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  const deps = testDeps(t.db, { now: () => new Date(clock) });
  const storage = memoryStorage();
  h = collabHandlers(deps, storage);
  designs = designHandlers(deps);
  pages = designPageHandlers(deps);
  shares = shareHandlers(deps, storage);
  assets = assetHandlers(deps, storage);
});
afterAll(() => t.close());

type Who = { id: string } | null;
const invite = (as: Who, designId: string) => call(h.createInvite, { method: "POST", as, params: { id: designId } });
const tokenOf = (url: string) => url.split("/invite/")[1]!;
const accept = (as: Who, token: string) => call(h.acceptInvite, { method: "POST", as, params: { token } });

/** Alice owns a design and Bob joined it as an editor through an invite link. */
async function sharedDesign() {
  const alice = await createUser(t.db, { name: "Alice" });
  const bob = await createUser(t.db, { name: "Bob" });
  const design = await createDesign(t.db, alice.id, emptyDoc());
  const { body } = await invite(alice, design.id);
  expect((await accept(bob, tokenOf(body.url))).status).toBe(200);
  return { alice, bob, design, inviteId: body.id as string, token: tokenOf(body.url) };
}

describe("invite links", () => {
  it("are made by the owner, shown once and stored only as a hash", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const res = await invite(alice, design.id);
    expect(res.status).toBe(201);
    const token = tokenOf(res.body.url);
    expect(res.body.url).toBe(`${testConfig.appOrigin}/invite/${token}`);
    const [row] = await t.db.select().from(designInvites).where(eq(designInvites.id, res.body.id));
    expect(row!.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(JSON.stringify(row)).not.toContain(token);
    expect((await call(h.listInvites, { as: alice, params: { id: design.id } })).body).toEqual({ items: [{ id: res.body.id, createdAt: res.body.createdAt }] });
  });

  it("let a signed-in user join once; the owner joining changes nothing", async () => {
    const { alice, bob, design, token } = await sharedDesign();
    const preview = await call(h.previewInvite, { as: bob, params: { token } });
    expect(preview.body).toEqual({ designId: design.id, title: design.title, ownerName: "Alice", joined: true });
    expect((await accept(bob, token)).body).toEqual({ designId: design.id });
    expect((await accept(alice, token)).body).toEqual({ designId: design.id });
    const rows = await t.db.select().from(designMembers).where(eq(designMembers.designId, design.id));
    expect(rows.map((r) => r.userId)).toEqual([bob.id]);
    expect((await accept(null, token)).status).toBe(401);
  });

  it("answer 410 once turned off and 404 for unknown or malformed tokens", async () => {
    const { alice, design, inviteId, token } = await sharedDesign();
    const carol = await createUser(t.db);
    expect((await call(h.revokeInvite, { method: "DELETE", as: alice, params: { id: design.id, inviteId } })).status).toBe(204);
    expect((await accept(carol, token)).status).toBe(410);
    expect((await call(h.previewInvite, { as: carol, params: { token } })).status).toBe(410);
    expect((await accept(carol, "A".repeat(22))).status).toBe(404);
    expect((await accept(carol, "nope")).status).toBe(404);
  });

  it("are the owner's alone: an editor gets 403, anyone else 404", async () => {
    const { bob, design, inviteId } = await sharedDesign();
    const carol = await createUser(t.db);
    for (const as of [bob, carol]) {
      const status = as === bob ? 403 : 404;
      expect((await invite(as, design.id)).status).toBe(status);
      expect((await call(h.listInvites, { as, params: { id: design.id } })).status).toBe(status);
      expect((await call(h.revokeInvite, { method: "DELETE", as, params: { id: design.id, inviteId } })).status).toBe(status);
    }
  });

  it("stop letting people in once the design has its most editors", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const token = tokenOf((await invite(alice, design.id)).body.url);
    for (let i = 0; i < COLLAB_LIMITS.editorsPerDesign; i++) expect((await accept(await createUser(t.db), token)).status).toBe(200);
    expect((await accept(await createUser(t.db), token)).status).toBe(422);
  });
});

describe("what an editor can do", () => {
  it("opens, saves, adds pages and restores versions of the design", async () => {
    const { alice, bob, design } = await sharedDesign();
    const opened = await call(designs.get, { as: bob, params: { id: design.id } });
    expect(opened.status).toBe(200);
    expect(opened.body.role).toBe("editor");
    expect((await call(designs.get, { as: alice, params: { id: design.id } })).body.role).toBe("owner");

    const saved = await call(designs.save, { method: "PUT", as: bob, params: { id: design.id }, body: { doc: emptyDoc("Bob's title"), version: 1, checkpoint: true } });
    expect(saved.status).toBe(200);
    const page = await call(pages.create, { method: "POST", as: bob, params: { id: design.id }, body: {} });
    expect(page.status).toBe(201);
    expect((await call(pages.save, { method: "PUT", as: bob, params: { id: design.id, pageId: page.body.id }, body: { doc: emptyDoc(), version: 1 } })).status).toBe(200);
    // Quotas and ownership stay the owner's.
    expect((await call(pages.list, { as: alice, params: { id: design.id } })).body.map((p: { id: string }) => p.id)).toContain(page.body.id);
    const versions = await call(designs.listVersions, { as: bob, params: { id: design.id } });
    expect(versions.status).toBe(200);
    expect(versions.body.length).toBeGreaterThan(0);
  });

  it("can't delete the design, move it to a folder or share it", async () => {
    const { alice, bob, design } = await sharedDesign();
    const folder = await createFolder(t.db, bob.id);
    expect((await call(designs.patch, { method: "PATCH", as: bob, params: { id: design.id }, body: { folderId: folder.id } })).status).toBe(403);
    expect((await call(designs.remove, { method: "DELETE", as: bob, params: { id: design.id } })).status).toBe(404);
    expect((await call(shares.create, { method: "POST", as: bob, params: { id: design.id } })).status).toBe(404);
    expect((await call(designs.get, { as: alice, params: { id: design.id } })).status).toBe(200);
  });

  it("is a stranger again after leaving or being removed", async () => {
    const { alice, bob, design } = await sharedDesign();
    const carol = await createUser(t.db);
    expect((await accept(carol, (await sharedDesignToken(alice, design.id)))).status).toBe(200);
    // An editor can only remove themselves.
    expect((await call(h.removeMember, { method: "DELETE", as: bob, params: { id: design.id, userId: carol.id } })).status).toBe(403);
    expect((await call(h.removeMember, { method: "DELETE", as: bob, params: { id: design.id, userId: bob.id } })).status).toBe(204);
    expect((await call(h.removeMember, { method: "DELETE", as: alice, params: { id: design.id, userId: carol.id } })).status).toBe(204);
    for (const as of [bob, carol]) {
      expect((await call(designs.get, { as, params: { id: design.id } })).status).toBe(404);
      expect((await call(pages.list, { as, params: { id: design.id } })).status).toBe(404);
    }
  });
});

const sharedDesignToken = async (owner: { id: string }, designId: string) => tokenOf((await invite(owner, designId)).body.url);

describe("strangers", () => {
  it("get 404 from every co-editing route", async () => {
    const { design } = await sharedDesign();
    const eve = await createUser(t.db);
    expect((await call(h.listMembers, { as: eve, params: { id: design.id } })).status).toBe(404);
    expect((await call(h.live, { as: eve, path: "/api/x?page=main", params: { id: design.id } })).status).toBe(404);
    expect((await call(h.assets, { as: eve, params: { id: design.id } })).status).toBe(404);
    expect((await call(designs.get, { as: eve, params: { id: design.id } })).status).toBe(404);
    expect((await call(designs.save, { method: "PUT", as: eve, params: { id: design.id }, body: { doc: emptyDoc(), version: 1 } })).status).toBe(404);
    expect((await call(pages.create, { method: "POST", as: eve, params: { id: design.id }, body: {} })).status).toBe(404);
  });
});

describe("members and presence", () => {
  it("lists the owner and editors by name, without email addresses", async () => {
    const { alice, bob, design } = await sharedDesign();
    const res = await call(h.listMembers, { as: bob, params: { id: design.id } });
    expect(res.body.items.map((m: { name: string; role: string }) => [m.name, m.role])).toEqual([
      ["Alice", "owner"],
      ["Bob", "editor"],
    ]);
    for (const email of [alice.email, bob.email]) expect(JSON.stringify(res.body)).not.toContain(email);
  });

  it("shows who else is here and on which page, for 30 seconds after their last poll", async () => {
    const { alice, bob, design } = await sharedDesign();
    const live = (as: Who, page: string) => call(h.live, { as, path: `/api/x?page=${page}`, params: { id: design.id } });
    const page = await call(pages.create, { method: "POST", as: alice, params: { id: design.id }, body: {} });
    expect((await live(bob, page.body.id)).body.here).toEqual([]);
    const seen = await live(alice, "main");
    expect(seen.body).toEqual({ main: 1, pages: [{ id: page.body.id, version: 1 }], here: [{ userId: bob.id, name: "Bob", pageId: page.body.id }] });
    advance(COLLAB_LIMITS.presenceSeconds + 1);
    expect((await live(alice, "main")).body.here).toEqual([]);
    expect((await live(alice, "not-a-page")).status).toBe(404);
  });

  it("lists designs shared with the user", async () => {
    const { alice, bob, design } = await sharedDesign();
    const res = await call(h.sharedWithMe, { as: bob });
    expect(res.body.items).toEqual([expect.objectContaining({ id: design.id, title: design.title, ownerName: "Alice", format: "ig-post" })]);
    expect((await call(h.sharedWithMe, { as: alice })).body.items).toEqual([]);
  });
});

describe("photos on a shared design", () => {
  it("lets an editor place their own photos, shows them to everyone on it, and refuses a stranger's", async () => {
    const { alice, bob, design } = await sharedDesign();
    const eve = await createUser(t.db);
    const bobs = await createAsset(t.db, { ownerId: bob.id });
    const eves = await createAsset(t.db, { ownerId: eve.id });
    expect((await call(designs.save, { method: "PUT", as: bob, params: { id: design.id }, body: { doc: docWithPhoto(eves.id), version: 1 } })).status).toBe(422);
    expect((await call(designs.save, { method: "PUT", as: bob, params: { id: design.id }, body: { doc: docWithPhoto(bobs.id), version: 1 } })).status).toBe(200);
    // The owner sees Bob's photo and can keep saving a page that holds it.
    const resolved = await call(h.assets, { as: alice, params: { id: design.id } });
    expect(resolved.body.assets.map((a: { id: string }) => a.id)).toEqual([bobs.id]);
    expect((await call(designs.save, { method: "PUT", as: alice, params: { id: design.id }, body: { doc: docWithPhoto(bobs.id), version: 2 } })).status).toBe(200);
    // So does a share link of the design.
    const link = await call(shares.create, { method: "POST", as: alice, params: { id: design.id } });
    const view = await call(shares.view, { params: { token: link.body.token } });
    expect(view.body.assets.map((a: { id: string }) => a.id)).toEqual([bobs.id]);
    // Bob can't delete a photo still in use on a design he edits.
    expect((await call(assets.remove, { method: "DELETE", as: bob, params: { id: bobs.id } })).status).toBe(409);
  });

  it("stops showing a removed editor's photos", async () => {
    const { alice, bob, design } = await sharedDesign();
    const bobs = await createAsset(t.db, { ownerId: bob.id });
    await call(designs.save, { method: "PUT", as: bob, params: { id: design.id }, body: { doc: docWithPhoto(bobs.id), version: 1 } });
    await call(h.removeMember, { method: "DELETE", as: alice, params: { id: design.id, userId: bob.id } });
    expect((await call(h.assets, { as: alice, params: { id: design.id } })).body.assets).toEqual([]);
  });
});

describe("row-level security for co-editing", () => {
  it("won't let anyone add themselves to a design or write another person's presence", async () => {
    const { alice, design } = await sharedDesign();
    const eve = await createUser(t.db);
    await runAsUser(eve.id, async () => {
      expect(await dbErrorMessage(t.db.insert(designMembers).values({ designId: design.id, userId: eve.id }))).toMatch(/row-level security/);
      expect(await dbErrorMessage(t.db.insert(designPresence).values({ designId: design.id, userId: eve.id, pageId: "main", seenAt: new Date() }))).toMatch(
        /row-level security/,
      );
      expect(await t.db.select().from(designMembers).where(eq(designMembers.designId, design.id))).toEqual([]);
    });
    await runAsUser(alice.id, async () => {
      expect((await t.db.select().from(designMembers).where(eq(designMembers.designId, design.id))).length).toBe(1);
    });
  });
});
