import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps, tickingClock } from "../../../tests/support/deps";
import { emptyDoc } from "../../../tests/support/docs";
import { createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { designPages } from "../../database/schema";
import { designHandlers } from "./handlers";

let t: TestDb;
let h: ReturnType<typeof designHandlers>;

beforeAll(async () => {
  t = await createTestDb();
  h = designHandlers(testDeps(t.db, { now: tickingClock() }));
});
afterAll(() => t.close());

describe("duplicating a design with pages", () => {
  it("copies the extra pages to the copy, keeping their order", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc("Deck"));
    await t.db.insert(designPages).values([
      { designId: design.id, ownerId: alice.id, position: 2, doc: emptyDoc("Page two") },
      { designId: design.id, ownerId: alice.id, position: 3, doc: emptyDoc("Page three") },
    ]);
    const res = await call(h.duplicate, { method: "POST", as: alice, params: { id: design.id } });
    expect(res.status).toBe(201);
    const pages = await t.db.select().from(designPages).where(eq(designPages.designId, res.body.id)).orderBy(designPages.position);
    expect(pages.map((p) => p.position)).toEqual([2, 3]);
    expect(pages.every((p) => p.ownerId === alice.id)).toBe(true);
    expect(pages[0]?.doc.meta.title).toBe("Page two");
  });
});
