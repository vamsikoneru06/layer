import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { session } from "../../database/schema";
import { meHandlers } from "./handlers";

const NOW = new Date("2026-12-22T09:00:00.000Z");
const later = new Date(NOW.getTime() + 86_400_000);
let t: TestDb;
let h: ReturnType<typeof meHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  h = meHandlers(testDeps(t.db, { now: () => NOW }));
});
afterAll(() => t.close());

/** Alice is signed in on two devices (one more has expired) and Bob on one. */
async function devices() {
  const [alice, bob] = [await createUser(t.db), await createUser(t.db)];
  const row = (userId: string, name: string, expiresAt = later, updatedAt = NOW) => ({ id: `${userId}-${name}`, token: `secret-${userId}-${name}`, userId, expiresAt, updatedAt, userAgent: name, ipAddress: "203.0.113.9" });
  await t.db.insert(session).values([row(alice.id, "laptop"), row(alice.id, "phone", later, new Date(NOW.getTime() - 60_000)), row(alice.id, "old", new Date(NOW.getTime() - 1)), row(bob.id, "bob")]);
  return { alice, bob, laptop: { "x-test-session-id": `${alice.id}-laptop` } };
}
const left = async (userId: string) => (await t.db.select({ id: session.id }).from(session).where(eq(session.userId, userId))).map((r) => r.id.split("-").at(-1)).sort();

describe("signed-in devices", () => {
  it("lists only the caller's live sessions, marks this one, and never returns a token", async () => {
    const { alice, laptop } = await devices();
    const res = await call(h.sessions, { as: alice, headers: laptop });
    expect(res.body.map((s: { userAgent: string; current: boolean }) => [s.userAgent, s.current])).toEqual([["laptop", true], ["phone", false]]);
    expect(JSON.stringify(res.body)).not.toContain("secret-");
    expect((await call(h.sessions)).status).toBe(401);
  });

  it("signs out one other device, not this one and not someone else's", async () => {
    const { alice, bob, laptop } = await devices();
    const end = (id: string) => call(h.endSession, { method: "DELETE", as: alice, headers: laptop, params: { id } });
    expect((await end(`${bob.id}-bob`)).status).toBe(404);
    expect((await end(`${alice.id}-laptop`)).status).toBe(422);
    expect((await end(`${alice.id}-phone`)).status).toBe(204);
    expect(await left(alice.id)).toEqual(["laptop", "old"]);
    expect(await left(bob.id)).toEqual(["bob"]);
  });

  it("signs out everywhere else", async () => {
    const { alice, bob, laptop } = await devices();
    expect((await call(h.endOtherSessions, { method: "DELETE", as: alice })).status).toBe(422);
    expect((await call(h.endOtherSessions, { method: "DELETE", as: alice, headers: laptop })).body).toEqual({ ended: 2 });
    expect(await left(alice.id)).toEqual(["laptop"]);
    expect(await left(bob.id)).toEqual(["bob"]);
  });
});
