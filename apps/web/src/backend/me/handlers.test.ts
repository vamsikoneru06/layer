import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createFolder, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { auditLog, designPages, designs, designVersions, folders, storageDeletions, user } from "../../database/schema";
import { RATE_LIMITS } from "../rate-limit/rules";
import { meHandlers } from "./handlers";
import { EXPORT_PAGE_SIZE } from "./service";

let t: TestDb;
let h: ReturnType<typeof meHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  h = meHandlers(testDeps(t.db));
});
afterAll(() => t.close());

describe("GET /api/me", () => {
  it("returns the caller's profile and requires sign-in", async () => {
    const alice = await createUser(t.db, { name: "Alice" });
    expect((await call(h.get, { as: alice })).body).toMatchObject({ id: alice.id, email: alice.email, name: "Alice", role: "user", handle: null, interests: [] });
    expect((await call(h.get)).status).toBe(401);
  });
});

describe("PATCH /api/me", () => {
  it("sets a normalised handle and interests", async () => {
    const alice = await createUser(t.db);
    const res = await call(h.patch, { method: "PATCH", as: alice, body: { handle: "Riya_Designs", interests: ["celebrations", "celebrations", "menus"] } });
    expect(res.body).toMatchObject({ handle: "riya_designs", interests: ["celebrations", "menus"] });
  });

  it.each([{ handle: "ab" }, { handle: "has space" }, { handle: "admin" }, { interests: ["not-a-category"] }, { role: "admin" }, { email: "x@y.z" }])(
    "rejects %j with 400",
    async (body) => {
      const alice = await createUser(t.db);
      expect((await call(h.patch, { method: "PATCH", as: alice, body })).status).toBe(400);
      const [row] = await t.db.select().from(user).where(eq(user.id, alice.id));
      expect(row?.role).toBe("user");
    },
  );

  it("answers 409 when the handle is taken", async () => {
    const alice = await createUser(t.db, { handle: "taken_handle" });
    const bob = await createUser(t.db);
    expect(alice.handle).toBe("taken_handle");
    expect((await call(h.patch, { method: "PATCH", as: bob, body: { handle: "taken_handle" } })).status).toBe(409);
  });

  it("finishes onboarding only once a handle exists", async () => {
    const alice = await createUser(t.db);
    expect((await call(h.patch, { method: "PATCH", as: alice, body: { completeOnboarding: true } })).status).toBe(422);
    const done = await call(h.patch, { method: "PATCH", as: alice, body: { handle: "alice_ok", completeOnboarding: true } });
    expect(done.body.onboardedAt).toEqual(expect.any(String));
  });
});

describe("GET /api/me/export", () => {
  it("exports the caller's data as an attachment and nothing of anyone else's", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    await createFolder(t.db, alice.id, "Alice's folder");
    await createFolder(t.db, bob.id, "Bob's folder");
    await t.db.insert(designs).values({ ownerId: alice.id, title: "Mine", doc: emptyDoc("Mine") });
    const res = await call(h.export, { as: alice });
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="vash-export\.json"/);
    expect(res.body.profile.id).toBe(alice.id);
    expect(res.body.folders.map((f: { name: string }) => f.name)).toEqual(["Alice's folder"]);
    expect(res.body.designs[0].doc.meta.title).toBe("Mine");
    expect(JSON.stringify(res.body)).not.toContain("Bob's folder");
  });

  it("includes earlier versions of the caller's designs, and nobody else's", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const [aliceDesign] = await t.db.insert(designs).values({ ownerId: alice.id, title: "Mine", doc: emptyDoc("Mine") }).returning();
    const [bobDesign] = await t.db.insert(designs).values({ ownerId: bob.id, title: "Bobs", doc: emptyDoc("Bobs") }).returning();
    await t.db.insert(designVersions).values([
      { designId: aliceDesign!.id, ownerId: alice.id, version: 1, title: "Mine, earlier", doc: emptyDoc("Mine, earlier") },
      { designId: bobDesign!.id, ownerId: bob.id, version: 1, title: "Bobs, earlier", doc: emptyDoc("Bobs, earlier") },
    ]);
    const res = await call(h.export, { as: alice });
    expect(res.body.designVersions).toEqual([
      expect.objectContaining({ designId: aliceDesign!.id, version: 1, title: "Mine, earlier", doc: expect.objectContaining({ id: "draft" }) }),
    ]);
    expect(JSON.stringify(res.body)).not.toContain("Bobs, earlier");
  });

  it("includes the pages after the first of the caller's designs, and nobody else's", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const aliceDesign = await createDesign(t.db, alice.id, emptyDoc("Mine"));
    const bobDesign = await createDesign(t.db, bob.id, emptyDoc("Bobs"));
    await t.db.insert(designPages).values([
      { designId: aliceDesign.id, ownerId: alice.id, position: 2, doc: emptyDoc("Mine, page two") },
      { designId: bobDesign.id, ownerId: bob.id, position: 2, doc: emptyDoc("Bobs, page two") },
    ]);
    const res = await call(h.export, { as: alice });
    expect(res.body.designPages).toEqual([
      expect.objectContaining({ designId: aliceDesign.id, position: 2, version: 1, doc: expect.objectContaining({ meta: expect.objectContaining({ title: "Mine, page two" }) }) }),
    ]);
    expect(JSON.stringify(res.body)).not.toContain("Bobs, page two");
  });

  it("streams designs across pages as one valid JSON document, oldest first", async () => {
    const alice = await createUser(t.db);
    const count = EXPORT_PAGE_SIZE * 2 + 1;
    const base = Date.parse("2026-09-25T09:00:00.000Z");
    await t.db
      .insert(designs)
      .values(Array.from({ length: count }, (_, i) => ({ ownerId: alice.id, title: `D${i}`, doc: emptyDoc(`D${i}`), createdAt: new Date(base + i * 1000) })));
    const res = await call(h.export, { as: alice });
    expect(res.status).toBe(200);
    expect(res.body.designs.map((d: { title: string }) => d.title)).toEqual(Array.from({ length: count }, (_, i) => `D${i}`));
  });

  it("rate-limits exports per user", async () => {
    const alice = await createUser(t.db);
    for (let i = 0; i < RATE_LIMITS.accountExport.max; i++) expect((await call(h.export, { as: alice })).status).toBe(200);
    expect((await call(h.export, { as: alice })).status).toBe(429);
  });
});

describe("DELETE /api/me", () => {
  it("deletes the account, queues storage deletions and writes the audit log", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    await createFolder(t.db, alice.id);
    const privateAsset = await createAsset(t.db, { ownerId: alice.id });
    const publicAsset = await createAsset(t.db, { ownerId: alice.id, visibility: "public" });
    const bobsFolder = await createFolder(t.db, bob.id);

    const res = await call(h.remove, { method: "DELETE", as: alice, body: { confirm: alice.email.toUpperCase() } });
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()).toEqual(
      expect.arrayContaining([expect.stringMatching(/^better-auth\.session_token=; Max-Age=0; Path=\/; HttpOnly; SameSite=Lax$/)]),
    );

    expect(await t.db.select().from(user).where(eq(user.id, alice.id))).toEqual([]);
    expect(await t.db.select().from(folders).where(eq(folders.ownerId, alice.id))).toEqual([]);
    const queued = await t.db.select().from(storageDeletions);
    expect(queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ bucket: "private", storageKey: privateAsset.storageKey }),
        expect.objectContaining({ bucket: "public", storageKey: publicAsset.storageKey }),
      ]),
    );
    const [entry] = await t.db.select().from(auditLog).where(eq(auditLog.targetId, alice.id));
    expect(entry).toMatchObject({ actorId: alice.id, action: "account.delete", targetType: "user", meta: { assets: 2 } });
    expect(await t.db.select().from(folders).where(eq(folders.id, bobsFolder.id))).toHaveLength(1);
  });

  it("requires the account email as confirmation, and nothing else in the body", async () => {
    const alice = await createUser(t.db);
    for (const body of [undefined, {}, { confirm: "someone-else@example.test" }, { confirm: alice.email, extra: true }]) {
      const res = await call(h.remove, { method: "DELETE", as: alice, ...(body === undefined ? {} : { body }) });
      expect([400, 415, 422], JSON.stringify(body)).toContain(res.status);
    }
    expect(await t.db.select().from(user).where(eq(user.id, alice.id))).toHaveLength(1);
  });

  it("requires a same-origin request", async () => {
    const alice = await createUser(t.db);
    expect((await call(h.remove, { method: "DELETE", as: alice, origin: "https://evil.example" })).status).toBe(403);
    expect(await t.db.select().from(user).where(eq(user.id, alice.id))).toHaveLength(1);
  });
});
