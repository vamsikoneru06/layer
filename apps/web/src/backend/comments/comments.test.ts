import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps, tickingClock } from "../../../tests/support/deps";
import { emptyDoc } from "../../../tests/support/docs";
import { createDesign, createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { designComments, designs } from "../../database/schema";
import { exportAccount } from "../me/service";
import { shareHandlers } from "../shares/handlers";
import { commentHandlers } from "./handlers";
import { insertComment, LIST_LIMIT } from "./repository";
import { COMMENT_LIMITS, validateComment } from "./service";

let t: TestDb;
let h: ReturnType<typeof commentHandlers>;
let sh: ReturnType<typeof shareHandlers>;
beforeAll(async () => {
  t = await createTestDb();
  h = commentHandlers(testDeps(t.db, { now: tickingClock() }));
  sh = shareHandlers(testDeps(t.db), memoryStorage());
});
afterAll(() => t.close());

/** Each call gets its own IP, so the per-IP limits never carry from one test into another. */
const newIp = () => `198.51.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;

const shareOf = async (owner: { id: string }, designId: string) => (await call(sh.create, { method: "POST", as: owner, params: { id: designId } })).body;
const post = (token: string, name: string, body: string, ip = newIp()) =>
  call(h.publicCreate, { method: "POST", params: { token }, body: { name, body }, ip });
const listPublic = (token: string) => call(h.publicList, { params: { token }, ip: newIp() });
const report = (token: string, commentId: string, ip = newIp()) => call(h.publicReport, { method: "POST", params: { token, commentId }, ip });
const ownerList = (as: { id: string } | null, designId: string) => call(h.ownerList, { as, params: { id: designId } });
const ownerDelete = (as: { id: string } | null, designId: string, commentId: string) =>
  call(h.ownerDelete, { method: "DELETE", as, params: { id: designId, commentId } });
const ownerRestore = (as: { id: string } | null, designId: string, commentId: string) =>
  call(h.ownerRestore, { method: "POST", as, params: { id: designId, commentId } });

describe("posting and reading comments on a shared design", () => {
  it("lets anyone with the link post a comment, and shows it on the public list", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const created = await post(token, "  Riya  ", "  Love the colours!  ");
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), authorName: "Riya", body: "Love the colours!", createdAt: expect.any(String) });
    const [row] = await t.db.select().from(designComments).where(eq(designComments.id, created.body.id));
    expect(row).toMatchObject({ designId: design.id, ownerId: alice.id, reportedAt: null });
    const listed = await listPublic(token);
    expect(listed.status).toBe(200);
    expect(listed.body.comments).toEqual([created.body]);
  });

  it("answers an empty public list with no comments", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    expect((await listPublic(token)).body).toEqual({ comments: [] });
  });

  it("lists the newest 200 comments only, newest first", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const base = Date.parse("2026-10-01T09:00:00.000Z");
    for (let i = 0; i < LIST_LIMIT + 5; i++) {
      await insertComment(t.db, { designId: design.id, ownerId: alice.id, authorName: "Visitor", body: `comment ${i}`, now: new Date(base + i * 1000) });
    }
    const listed = (await listPublic(token)).body.comments;
    expect(listed).toHaveLength(LIST_LIMIT);
    expect(listed[0].body).toBe(`comment ${LIST_LIMIT + 4}`);
    expect(listed.at(-1).body).toBe("comment 5");
    expect((await ownerList(alice, design.id)).body.comments).toHaveLength(LIST_LIMIT);
  });

  it("rate-limits posting to 10 comments per IP every ten minutes", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const ip = newIp();
    for (let i = 0; i < 10; i++) expect((await post(token, "Spam", `hi ${i}`, ip)).status).toBe(201);
    const blocked = await post(token, "Spam", "one more", ip);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });
});

describe("validating a comment", () => {
  it.each([
    [{ name: "", body: "hi" }, /name/],
    [{ name: "   ", body: "hi" }, /name/],
    [{ name: "x".repeat(COMMENT_LIMITS.nameChars + 1), body: "hi" }, /name/],
    [{ name: "Riya", body: "" }, /comment/],
    [{ name: "Riya", body: "x".repeat(COMMENT_LIMITS.bodyChars + 1) }, /comment/],
    [{ name: "Riya\nAnne", body: "hi" }, /name/],
    [{ name: "Riya", body: "bad\u0007bell" }, /control/],
    [{ name: "Riya", body: "tab\there" }, /control/],
  ])("rejects %j", (input, message) => {
    expect(() => validateComment(input)).toThrow(message);
  });

  it("accepts the length limits and keeps line breaks in a comment", () => {
    expect(validateComment({ name: "n".repeat(COMMENT_LIMITS.nameChars), body: "b".repeat(COMMENT_LIMITS.bodyChars) }).body).toHaveLength(500);
    expect(validateComment({ name: "Riya", body: "line one\nline two" }).body).toBe("line one\nline two");
    // Counted as people count characters: 500 emoji are 500 characters, though they are 1000 UTF-16 code units.
    expect(validateComment({ name: "Riya", body: "🎉".repeat(COMMENT_LIMITS.bodyChars) }).body).toHaveLength(COMMENT_LIMITS.bodyChars * 2);
  });

  it("answers 422 with a plain message over HTTP, and 400 for an unknown field", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const empty = await post(token, "", "hi");
    expect(empty.status).toBe(422);
    expect(empty.body.detail).toMatch(/name/);
    const control = await post(token, "Riya", "bad\u0001char");
    expect(control.status).toBe(422);
    expect(control.body.detail).toMatch(/control/);
    const extra = await call(h.publicCreate, { method: "POST", params: { token }, body: { name: "Riya", body: "hi", role: "admin" }, ip: newIp() });
    expect(extra.status).toBe(400);
  });
});

describe("reporting a comment", () => {
  it("hides a reported comment from the public list at once, and keeps it for the owner", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const keep = (await post(token, "Anne", "keep me")).body;
    const bad = (await post(token, "Spammer", "buy now")).body;
    expect((await report(token, bad.id)).status).toBe(204);
    expect((await report(token, bad.id)).status).toBe(204);
    expect((await listPublic(token)).body.comments).toEqual([keep]);
    const owner = (await ownerList(alice, design.id)).body.comments;
    expect(owner.map((c: { id: string }) => c.id)).toEqual([bad.id, keep.id]);
    expect(owner.find((c: { id: string }) => c.id === bad.id).reportedAt).toEqual(expect.any(String));
    expect(owner.find((c: { id: string }) => c.id === keep.id).reportedAt).toBeNull();
  });

  it("lets the owner restore a reported comment, which then shows again", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const c = (await post(token, "Anne", "maybe fine")).body;
    await report(token, c.id);
    expect((await listPublic(token)).body.comments).toEqual([]);
    expect((await ownerRestore(alice, design.id, c.id)).status).toBe(204);
    expect((await listPublic(token)).body.comments).toEqual([c]);
    const owner = (await ownerList(alice, design.id)).body.comments;
    expect(owner[0].reportedAt).toBeNull();
  });

  it("answers 404 when the comment is not on the design that the link opens", async () => {
    const alice = await createUser(t.db);
    const a = await createDesign(t.db, alice.id, emptyDoc());
    const b = await createDesign(t.db, alice.id, emptyDoc());
    const linkA = await shareOf(alice, a.id);
    const linkB = await shareOf(alice, b.id);
    const onB = (await post(linkB.token, "Anne", "on B")).body;
    expect((await report(linkA.token, onB.id)).status).toBe(404);
    expect((await listPublic(linkB.token)).body.comments).toHaveLength(1);
  });
});

describe("owner moderation", () => {
  it("deletes a comment from the owner's design, and not one that belongs to another design", async () => {
    const alice = await createUser(t.db);
    const a = await createDesign(t.db, alice.id, emptyDoc());
    const b = await createDesign(t.db, alice.id, emptyDoc());
    const linkA = await shareOf(alice, a.id);
    const onA = (await post(linkA.token, "Anne", "on A")).body;
    expect((await ownerDelete(alice, b.id, onA.id)).status).toBe(404);
    expect((await ownerList(alice, a.id)).body.comments).toHaveLength(1);
    expect((await ownerDelete(alice, a.id, onA.id)).status).toBe(204);
    expect((await ownerList(alice, a.id)).body.comments).toEqual([]);
    expect((await listPublic(linkA.token)).body.comments).toEqual([]);
  });

  it("answers 404 to other users, and 401 when signed out", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const c = (await post(token, "Anne", "hello")).body;
    expect((await ownerList(bob, design.id)).status).toBe(404);
    expect((await ownerDelete(bob, design.id, c.id)).status).toBe(404);
    expect((await ownerRestore(bob, design.id, c.id)).status).toBe(404);
    expect((await ownerList(null, design.id)).status).toBe(401);
    expect((await ownerDelete(null, design.id, c.id)).status).toBe(401);
    expect((await listPublic(token)).body.comments).toHaveLength(1);
  });

  it("answers 404 for a malformed design or comment id", async () => {
    const alice = await createUser(t.db);
    expect((await ownerList(alice, "not-a-uuid")).status).toBe(404);
    expect((await ownerDelete(alice, randomUUID(), "nope")).status).toBe(404);
  });
});

describe("revoked and unknown links", () => {
  it("answers 410 to posting, reading and reporting once the link is off, and 404 for an unknown token", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const link = await shareOf(alice, design.id);
    const c = (await post(link.token, "Anne", "before")).body;
    await call(sh.revoke, { method: "DELETE", as: alice, params: { id: design.id, linkId: link.id } });
    expect((await post(link.token, "Anne", "after")).status).toBe(410);
    expect((await listPublic(link.token)).status).toBe(410);
    expect((await report(link.token, c.id)).status).toBe(410);
    expect((await call(h.publicCreate, { method: "POST", params: { token: "A".repeat(22) }, body: { name: "x", body: "y" }, ip: newIp() })).status).toBe(404);
    expect((await listPublic("short")).status).toBe(404);
  });
});

describe("comments and the design they belong to", () => {
  it("removes a design's comments with the design", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    await post(token, "Anne", "bye");
    await t.db.delete(designs).where(eq(designs.id, design.id));
    expect(await t.db.select().from(designComments).where(eq(designComments.designId, design.id))).toEqual([]);
  });

  it("includes the owner's comments in the account export", async () => {
    const alice = await createUser(t.db);
    const design = await createDesign(t.db, alice.id, emptyDoc());
    const { token } = await shareOf(alice, design.id);
    const c = (await post(token, "Anne", "exported")).body;
    let text = "";
    for await (const chunk of exportAccount(t.db, alice.id, new Date())) text += chunk;
    const exported = JSON.parse(text).designComments;
    expect(exported).toEqual([expect.objectContaining({ id: c.id, designId: design.id, authorName: "Anne", body: "exported", reportedAt: null })]);
  });
});
