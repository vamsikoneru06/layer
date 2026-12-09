import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps, tickingClock } from "../../../tests/support/deps";
import { docWithPhoto, emptyDoc } from "../../../tests/support/docs";
import { createAsset, createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { designPages } from "../../database/schema";
import { assetHandlers } from "./handlers";

let t: TestDb;
let h: ReturnType<typeof assetHandlers>;

beforeAll(async () => {
  t = await createTestDb();
  h = assetHandlers(testDeps(t.db, { now: tickingClock() }), memoryStorage());
});
afterAll(() => t.close());

describe("deleting a photo that a design uses", () => {
  it("refuses while the photo is on the design's first page", async () => {
    const alice = await createUser(t.db);
    const photo = await createAsset(t.db, { ownerId: alice.id });
    await createDesign(t.db, alice.id, docWithPhoto(photo.id));
    const res = await call(h.remove, { method: "DELETE", as: alice, params: { id: photo.id } });
    expect(res.status).toBe(409);
  });

  it("refuses while the photo is only on an extra page", async () => {
    const alice = await createUser(t.db);
    const photo = await createAsset(t.db, { ownerId: alice.id });
    const design = await createDesign(t.db, alice.id, emptyDoc("Two pages"));
    await t.db.insert(designPages).values({ designId: design.id, ownerId: alice.id, position: 2, doc: docWithPhoto(photo.id) });
    const res = await call(h.remove, { method: "DELETE", as: alice, params: { id: photo.id } });
    expect(res.status).toBe(409);
  });

  it("deletes a photo that no design uses", async () => {
    const alice = await createUser(t.db);
    const photo = await createAsset(t.db, { ownerId: alice.id });
    await createDesign(t.db, alice.id, emptyDoc("No photos"));
    const res = await call(h.remove, { method: "DELETE", as: alice, params: { id: photo.id } });
    expect(res.status).toBe(204);
  });

  it("does not count another user's design as a use", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const photo = await createAsset(t.db, { ownerId: alice.id });
    await createDesign(t.db, bob.id, docWithPhoto(photo.id));
    const res = await call(h.remove, { method: "DELETE", as: alice, params: { id: photo.id } });
    expect(res.status).toBe(204);
  });

  it("still answers 404 for another user's photo", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const photo = await createAsset(t.db, { ownerId: bob.id });
    const res = await call(h.remove, { method: "DELETE", as: alice, params: { id: photo.id } });
    expect(res.status).toBe(404);
  });
});
