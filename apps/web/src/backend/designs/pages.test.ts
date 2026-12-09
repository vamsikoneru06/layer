import { randomUUID } from "node:crypto";
import type { Doc } from "@vash/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps, tickingClock } from "../../../tests/support/deps";
import { docWithPhoto, emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { designPages, designs } from "../../database/schema";
import { runAsUser } from "../../database/user-scope";
import { designPageHandlers } from "./pages-handlers";
import { createPage, deletePage, getPage, listPages, MAIN_PAGE, PAGE_LIMITS, savePage } from "./pages";

let t: TestDb;
let h: ReturnType<typeof designPageHandlers>;
const now = () => new Date("2026-10-30T10:00:00.000Z");
const ctx = () => ({ db: t.db, now });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

beforeAll(async () => {
  t = await createTestDb();
  h = designPageHandlers(testDeps(t.db, { now: tickingClock() }));
});
afterAll(() => t.close());

const flyer = (overrides: Partial<Doc> = {}): Doc => ({
  ...emptyDoc("Flyer"),
  artboard: { width: 1080, height: 1350, background: { type: "solid", color: "#112233" } },
  ...overrides,
});

async function newDesign(ownerId: string, doc: Doc = flyer()) {
  return createDesign(t.db, ownerId, doc);
}

describe("creating a page", () => {
  it("makes a blank page with the first page's artboard and meta, and gives it the next position", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    expect(page).toMatchObject({ position: 2, version: 1 });
    expect(page.id).toMatch(UUID);
    expect(page.doc).toMatchObject({
      id: page.id,
      meta: { title: "Flyer", format: "ig-post" },
      artboard: { width: 1080, height: 1350, background: { type: "solid", color: "#112233" } },
      root: [],
      nodes: {},
      assets: {},
    });
    expect((await createPage(ctx(), alice.id, design.id, {})).position).toBe(3);
  });

  it("uses the first page's artboard even when the client sends another, and checks the photos it sends", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    const own = await createAsset(t.db, { ownerId: alice.id });
    const theirs = await createAsset(t.db, { ownerId: bob.id });
    const page = await createPage(ctx(), alice.id, design.id, { doc: docWithPhoto(own.id) });
    expect(page.doc.artboard).toEqual(design.doc.artboard);
    expect(page.doc.nodes.photo1).toBeDefined();
    await expect(createPage(ctx(), alice.id, design.id, { doc: docWithPhoto(theirs.id) })).rejects.toMatchObject({ status: 422 });
  });

  it("answers 422 once the design has the page cap, the first page included", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    for (let i = 1; i < PAGE_LIMITS.perDesign; i++) await createPage(ctx(), alice.id, design.id, {});
    expect(await listPages(ctx(), alice.id, design.id)).toHaveLength(PAGE_LIMITS.perDesign);
    await expect(createPage(ctx(), alice.id, design.id, {})).rejects.toMatchObject({ status: 422, extra: { limit: PAGE_LIMITS.perDesign } });
    expect(await t.db.$count(designPages, eq(designPages.designId, design.id))).toBe(PAGE_LIMITS.perDesign - 1);
  });
});

describe("listing and reading pages", () => {
  it("lists the first page as \"main\", then the rest by position, leaving gaps from deletes alone", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const [p2, p3, p4] = [await createPage(ctx(), alice.id, design.id, {}), await createPage(ctx(), alice.id, design.id, {}), await createPage(ctx(), alice.id, design.id, {})];
    await deletePage(ctx(), alice.id, design.id, p3.id);
    const list = await listPages(ctx(), alice.id, design.id);
    expect(list.map((p) => [p.id, p.position])).toEqual([
      [MAIN_PAGE, 1],
      [p2.id, 2],
      [p4.id, 4],
    ]);
    expect(list[0]).toEqual({ id: MAIN_PAGE, position: 1, version: 1, doc: design.doc });
    expect((await createPage(ctx(), alice.id, design.id, {})).position).toBe(5);
  });

  it("reads the first page from the design and any other page by id, and 404s for another owner", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    expect((await getPage(ctx(), alice.id, design.id, MAIN_PAGE)).doc).toEqual(design.doc);
    expect((await getPage(ctx(), alice.id, design.id, page.id)).id).toBe(page.id);
    await expect(getPage(ctx(), bob.id, design.id, MAIN_PAGE)).rejects.toMatchObject({ status: 404 });
    await expect(getPage(ctx(), bob.id, design.id, page.id)).rejects.toMatchObject({ status: 404 });
    await expect(getPage(ctx(), alice.id, design.id, randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});

describe("saving a page", () => {
  it("saves a new document, bumps the page's version, and refuses a stale version with 409 and the current one", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    const saved = await savePage(ctx(), alice.id, design.id, page.id, { doc: { ...page.doc, meta: { ...page.doc.meta, title: "Back" } }, version: 1 });
    expect(saved).toMatchObject({ id: page.id, position: 2, version: 2, doc: { meta: { title: "Back" } } });
    await expect(savePage(ctx(), alice.id, design.id, page.id, { doc: page.doc, version: 1 })).rejects.toMatchObject({
      status: 409,
      extra: { currentVersion: 2 },
    });
    expect((await getPage(ctx(), alice.id, design.id, page.id)).doc.meta.title).toBe("Back");
  });

  it("refuses the first page (it is saved with the design) and anyone else's pages", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    await expect(savePage(ctx(), alice.id, design.id, MAIN_PAGE, { doc: design.doc, version: 1 })).rejects.toMatchObject({ status: 422 });
    await expect(savePage(ctx(), bob.id, design.id, page.id, { doc: page.doc, version: 1 })).rejects.toMatchObject({ status: 404 });
    expect((await getPage(ctx(), alice.id, design.id, page.id)).version).toBe(1);
  });

  it("validates the document and refuses photos the owner can't use", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    const theirs = await createAsset(t.db, { ownerId: bob.id });
    await expect(savePage(ctx(), alice.id, design.id, page.id, { doc: { ...page.doc, root: ["ghost"] }, version: 1 })).rejects.toMatchObject({ status: 422 });
    await expect(savePage(ctx(), alice.id, design.id, page.id, { doc: docWithPhoto(theirs.id), version: 1 })).rejects.toMatchObject({ status: 422 });
  });
});

describe("deleting a page", () => {
  it("refuses the first page, and removes any other page of the caller's design once", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    await expect(deletePage(ctx(), alice.id, design.id, MAIN_PAGE)).rejects.toMatchObject({ status: 422 });
    await deletePage(ctx(), alice.id, design.id, page.id);
    await expect(getPage(ctx(), alice.id, design.id, page.id)).rejects.toMatchObject({ status: 404 });
    await expect(deletePage(ctx(), alice.id, design.id, page.id)).rejects.toMatchObject({ status: 404 });
  });

  it("deletes the pages with their design", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    await createPage(ctx(), alice.id, design.id, {});
    await t.db.delete(designs).where(eq(designs.id, design.id));
    expect(await t.db.$count(designPages, eq(designPages.designId, design.id))).toBe(0);
  });
});

describe("the design's last edit", () => {
  it("moves when a page is added, saved or deleted, so Designs sorts by the latest page edit", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const updatedAt = async () => (await t.db.select({ at: designs.updatedAt }).from(designs).where(eq(designs.id, design.id)))[0]!.at.toISOString();
    const at = (iso: string) => ({ db: t.db, now: () => new Date(iso) });

    const page = await createPage(at("2026-11-01T00:00:00.000Z"), alice.id, design.id, {});
    expect(await updatedAt()).toBe("2026-11-01T00:00:00.000Z");
    await savePage(at("2026-11-02T00:00:00.000Z"), alice.id, design.id, page.id, { doc: page.doc, version: page.version });
    expect(await updatedAt()).toBe("2026-11-02T00:00:00.000Z");
    await deletePage(at("2026-11-03T00:00:00.000Z"), alice.id, design.id, page.id);
    expect(await updatedAt()).toBe("2026-11-03T00:00:00.000Z");
  });

  it("stays put when a save is refused", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = await createPage(ctx(), alice.id, design.id, {});
    const before = (await t.db.select({ at: designs.updatedAt }).from(designs).where(eq(designs.id, design.id)))[0]!.at;
    await expect(savePage({ db: t.db, now: () => new Date("2026-12-01T00:00:00.000Z") }, alice.id, design.id, page.id, { doc: page.doc, version: 99 })).rejects.toMatchObject({ status: 409 });
    const after = (await t.db.select({ at: designs.updatedAt }).from(designs).where(eq(designs.id, design.id)))[0]!.at;
    expect(after.toISOString()).toBe(before.toISOString());
  });
});

describe("HTTP", () => {
  it("creates, lists and reads pages for the owner, and answers 404 for another user's design", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    const created = await call(h.create, { method: "POST", as: alice, params: { id: design.id }, body: {} });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ position: 2, version: 1 });

    const list = await call(h.list, { as: alice, params: { id: design.id } });
    expect(list.status).toBe(200);
    expect(list.body.map((p: { id: string }) => p.id)).toEqual([MAIN_PAGE, created.body.id]);

    const one = await call(h.get, { as: alice, params: { id: design.id, pageId: created.body.id } });
    expect(one.body).toMatchObject({ id: created.body.id, position: 2 });

    expect((await call(h.list, { as: bob, params: { id: design.id } })).status).toBe(404);
    expect((await call(h.create, { method: "POST", as: bob, params: { id: design.id }, body: {} })).status).toBe(404);
    expect((await call(h.get, { as: bob, params: { id: design.id, pageId: created.body.id } })).status).toBe(404);
    expect((await call(h.list, { params: { id: design.id } })).status).toBe(401);
  });

  it("saves a page with its version, answers 409 for a stale save and 422 for the first page", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = (await call(h.create, { method: "POST", as: alice, params: { id: design.id }, body: {} })).body as { id: string; doc: Doc };
    const path = { id: design.id, pageId: page.id };
    const body = { doc: { ...page.doc, meta: { ...page.doc.meta, title: "Edited" } }, version: 1 };
    expect((await call(h.save, { method: "PUT", as: alice, params: path, body })).body).toMatchObject({ version: 2 });
    const stale = await call(h.save, { method: "PUT", as: alice, params: path, body });
    expect(stale.status).toBe(409);
    expect(stale.body.currentVersion).toBe(2);
    expect((await call(h.save, { method: "PUT", as: alice, params: { id: design.id, pageId: MAIN_PAGE }, body })).status).toBe(422);
  });

  it("deletes a page with 204, refuses the first page with 422, and 404s on a malformed page id", async () => {
    const alice = await createUser(t.db);
    const design = await newDesign(alice.id);
    const page = (await call(h.create, { method: "POST", as: alice, params: { id: design.id }, body: {} })).body as { id: string };
    expect((await call(h.remove, { method: "DELETE", as: alice, params: { id: design.id, pageId: MAIN_PAGE } })).status).toBe(422);
    expect((await call(h.remove, { method: "DELETE", as: alice, params: { id: design.id, pageId: page.id } })).status).toBe(204);
    expect((await call(h.get, { as: alice, params: { id: design.id, pageId: "not-a-page" } })).status).toBe(404);
  });
});

describe("row-level security", () => {
  it("hides one user's pages from another signed-in user", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await newDesign(alice.id);
    await createPage(ctx(), alice.id, design.id, {});
    const asBob = await runAsUser(bob.id, () => t.db.select().from(designPages).where(eq(designPages.designId, design.id)));
    expect(asBob).toEqual([]);
    const asAlice = await runAsUser(alice.id, () => t.db.select().from(designPages).where(eq(designPages.designId, design.id)));
    expect(asAlice).toHaveLength(1);
  });
});
