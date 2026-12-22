import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps } from "../../../tests/support/deps";
import { createAsset, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { assets, bugReports, rateLimits, session, storageDeletions, verification } from "../../database/schema";
import { CLEANUP_SCHEDULE } from "./cleanup";
import { cronHandlers } from "./handlers";
import vercelJson from "../../../vercel.json";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());

const SECRET = "cron-secret-that-is-at-least-32-characters";
const NOW = new Date("2026-09-26T03:00:00.000Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

describe("GET /api/cron/cleanup", () => {
  it("refuses requests without the right bearer token, or when no secret is configured", async () => {
    const h = cronHandlers(testDeps(t.db), memoryStorage(), SECRET);
    expect((await call(h.cleanup)).status).toBe(401);
    expect((await call(h.cleanup, { headers: { authorization: `Bearer ${SECRET}x` } })).status).toBe(401);
    expect((await call(h.cleanup, { headers: { authorization: SECRET } })).status).toBe(401);
    const unconfigured = cronHandlers(testDeps(t.db), memoryStorage(), null);
    expect((await call(unconfigured.cleanup, { headers: { authorization: "Bearer " } })).status).toBe(401);
  });

  it("purges stale uploads, old windows, expired sign-in rows and drains the outbox, idempotently", async () => {
    const storage = memoryStorage();
    const owner = await createUser(t.db);
    const stale = await createAsset(t.db, { ownerId: owner.id, status: "pending", createdAt: hoursAgo(25) });
    const fresh = await createAsset(t.db, { ownerId: owner.id, status: "pending", createdAt: hoursAgo(1) });
    const oldReady = await createAsset(t.db, { ownerId: owner.id, createdAt: hoursAgo(500) });
    // A complete that crashed between the copy and marking the asset ready leaves the final object behind.
    storage.put("private", stale.storageKey, new Uint8Array([1]));
    storage.put("private", "staging/later", new Uint8Array([1]));
    await t.db.insert(storageDeletions).values({ bucket: "private", storageKey: "staging/later", notBefore: new Date(NOW.getTime() + 3_600_000) });
    await t.db.insert(rateLimits).values([
      { key: "old", windowStart: hoursAgo(72), count: 1 },
      { key: "recent", windowStart: hoursAgo(1), count: 1 },
    ]);
    await t.db.insert(verification).values([
      { id: "v-old", identifier: "x", value: "y", expiresAt: hoursAgo(1) },
      { id: "v-live", identifier: "x", value: "y", expiresAt: new Date(NOW.getTime() + 60_000) },
    ]);
    await t.db.insert(session).values([
      { id: "s-old", token: "t-old", userId: owner.id, expiresAt: hoursAgo(1) },
      { id: "s-live", token: "t-live", userId: owner.id, expiresAt: new Date(NOW.getTime() + 60_000) },
    ]);
    const [, keptBug] = await t.db
      .insert(bugReports)
      .values([
        { summary: "old", createdAt: hoursAgo(181 * 24) },
        { summary: "recent", createdAt: hoursAgo(179 * 24) },
      ])
      .returning({ id: bugReports.id });

    const h = cronHandlers(testDeps(t.db, { now: () => NOW }), storage, SECRET);
    const first = await call(h.cleanup, { headers: { authorization: `Bearer ${SECRET}` } });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      pendingUploadsPurged: 1,
      rateLimitWindowsDeleted: 1,
      verificationsDeleted: 1,
      sessionsDeleted: 1,
      bugReportsDeleted: 1,
      trashedDesignsDeleted: 0,
      storageDeleted: 1,
      storageFailed: 0,
    });
    expect(storage.has("private", stale.storageKey)).toBe(false);
    expect(storage.has("private", "staging/later")).toBe(true);
    const left = (await t.db.select({ id: assets.id }).from(assets)).map((a) => a.id);
    expect(left).toEqual(expect.arrayContaining([fresh.id, oldReady.id]));
    expect(await t.db.select({ id: bugReports.id }).from(bugReports)).toEqual([keptBug]);
    expect(left).not.toContain(stale.id);
    expect(await t.db.select().from(rateLimits).where(eq(rateLimits.key, "recent"))).toHaveLength(1);
    expect(await t.db.select().from(verification).where(eq(verification.id, "v-live"))).toHaveLength(1);
    expect(await t.db.select().from(session).where(eq(session.id, "s-live"))).toHaveLength(1);

    const second = await call(h.cleanup, { headers: { authorization: `Bearer ${SECRET}` } });
    expect(second.body).toMatchObject({ pendingUploadsPurged: 0, rateLimitWindowsDeleted: 0, storageDeleted: 0 });
  });

  it("still cleans the database when storage isn't configured, keeping the outbox for later", async () => {
    const owner = await createUser(t.db);
    const stale = await createAsset(t.db, { ownerId: owner.id, status: "pending", createdAt: hoursAgo(30) });
    const h = cronHandlers(testDeps(t.db, { now: () => NOW }), null, SECRET);
    const res = await call(h.cleanup, { headers: { authorization: `Bearer ${SECRET}` } });
    expect(res.body).toMatchObject({ pendingUploadsPurged: 1, storageDeleted: 0 });
    expect(await t.db.select().from(storageDeletions).where(eq(storageDeletions.storageKey, stale.storageKey))).toMatchObject([{ ownerId: owner.id, assetId: stale.id }]);
  });

  it("runs each authorised cleanup inside the cron monitor, which sees failures", async () => {
    const runs: ("ok" | "failed")[] = [];
    const monitor = <T>(job: () => Promise<T>) =>
      job().then(
        (v) => (runs.push("ok"), v),
        (err: unknown) => {
          runs.push("failed");
          throw err;
        },
      );
    const h = cronHandlers(testDeps(t.db, { now: () => NOW }), memoryStorage(), SECRET, monitor);
    expect((await call(h.cleanup)).status).toBe(401);
    expect((await call(h.cleanup, { headers: { authorization: `Bearer ${SECRET}` } })).status).toBe(200);
    const broken = { transaction: () => Promise.reject(new Error("db down")) } as unknown as typeof t.db;
    const failing = cronHandlers(testDeps(broken, { now: () => NOW }), memoryStorage(), SECRET, monitor);
    expect((await call(failing.cleanup, { headers: { authorization: `Bearer ${SECRET}` } })).status).toBe(500);
    expect(runs).toEqual(["ok", "failed"]);
  });

  it("uses the same schedule as vercel.json, which the Sentry cron monitor expects", () => {
    expect(vercelJson.crons).toEqual([{ path: "/api/cron/cleanup", schedule: CLEANUP_SCHEDULE }]);
  });
});
