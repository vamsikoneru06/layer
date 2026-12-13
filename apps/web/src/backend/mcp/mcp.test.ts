import { randomUUID } from "node:crypto";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createNode } from "@vash/engine";
import { createEmptyDoc, type Node } from "@vash/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testDeps, tickingClock } from "../../../tests/support/deps";
import { createAsset, createTemplate, createUser } from "../../../tests/support/factories";
import { templateDoc } from "../../../tests/support/docs";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { fontsFromDisk } from "../../../tests/support/fonts";
import { apiTokens, designs } from "../../database/schema";
import { addMember, removeMember } from "../collab/repository";
import * as service from "../designs/service";
import { mcpHandlers } from "./handlers";
import { authenticateToken, createToken, hashToken, MAX_ACTIVE_TOKENS } from "./tokens";
import { tokenHandlers } from "./token-handlers";

let t: TestDb;
let mcp: ReturnType<typeof mcpHandlers>;
let tokens: ReturnType<typeof tokenHandlers>;
const storage = memoryStorage();
const NOW = new Date("2026-12-09T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  t = await createTestDb();
  const deps = testDeps(t.db, { now: tickingClock(NOW.getTime()) });
  mcp = mcpHandlers(deps, { storage, fonts: fontsFromDisk });
  tokens = tokenHandlers(deps);
});
afterAll(() => t.close());

async function mint(userId: string, access: "read" | "write", name = "Assistant") {
  const res = await call(tokens.create, { method: "POST", as: { id: userId }, body: { name, access } });
  expect(res.status).toBe(201);
  return res.body as { id: string; token: string; scopes: string[] };
}

function rpc(token: string | null, method: string, params?: unknown, id: number | null = 1) {
  return call(mcp.post, {
    method: "POST",
    origin: null,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: { jsonrpc: "2.0", id, method, params },
  });
}

/** Calls a tool and returns its tool result (text content plus isError). */
async function tool(token: string, name: string, args: Record<string, unknown> = {}) {
  const res = await rpc(token, "tools/call", { name, arguments: args });
  expect(res.status).toBe(200);
  return res.body.result as { content: { type: string; text: string }[]; isError?: boolean };
}
const data = (result: { content: { text: string }[] }) => JSON.parse(result.content[0]!.text);
const errorText = (result: { content: { text: string }[]; isError?: boolean }) => {
  expect(result.isError).toBe(true);
  return result.content[0]!.text;
};

async function newDesign(token: string, title = "Launch") {
  const made = data(await tool(token, "create_design", { title, format: "ig-post" }));
  return made as { id: string; url: string };
}

describe("connection tokens", () => {
  it("returns the token once and stores only its hash", async () => {
    const alice = await createUser(t.db);
    const made = await mint(alice.id, "write");
    expect(made.token).toMatch(/^vash_mcp_[A-Za-z0-9_-]{43}$/);
    expect(made.scopes).toEqual(["read", "write"]);
    const [row] = await t.db.select().from(apiTokens).where(eq(apiTokens.id, made.id));
    expect(row!.tokenHash).toBe(hashToken(made.token));
    expect(JSON.stringify(row)).not.toContain(made.token);
    const listed = await call(tokens.list, { as: alice });
    expect(listed.body[0]).not.toHaveProperty("token");
    expect(listed.body[0]).toMatchObject({ id: made.id, access: "write", prefix: made.token.slice(0, 13) });
  });

  it("authenticates until it is revoked", async () => {
    const alice = await createUser(t.db);
    const made = await mint(alice.id, "read");
    expect((await rpc(made.token, "ping")).status).toBe(200);
    const revoked = await call(tokens.revoke, { method: "DELETE", as: alice, params: { id: made.id } });
    expect(revoked.status).toBe(204);
    expect((await rpc(made.token, "ping")).status).toBe(401);
  });

  it("refuses an expired token", async () => {
    const alice = await createUser(t.db);
    const { token } = await createToken(t.db, alice.id, { name: "Old", scopes: ["read"] }, NOW);
    expect(await authenticateToken(t.db, token, new Date(NOW.getTime() + 179 * DAY))).toMatchObject({ userId: alice.id, scopes: ["read"] });
    expect(await authenticateToken(t.db, token, new Date(NOW.getTime() + 181 * DAY))).toBeNull();
  });

  it("refuses malformed or missing tokens", async () => {
    expect(await authenticateToken(t.db, "vash_mcp_short", NOW)).toBeNull();
    expect(await authenticateToken(t.db, "not-a-token", NOW)).toBeNull();
    expect((await rpc(null, "ping")).status).toBe(401);
    expect((await rpc("vash_mcp_" + "a".repeat(43), "ping")).status).toBe(401);
  });

  it(`caps a user at ${MAX_ACTIVE_TOKENS} active connections`, async () => {
    const alice = await createUser(t.db);
    for (let i = 0; i < MAX_ACTIVE_TOKENS; i++) await createToken(t.db, alice.id, { name: `T${i}`, scopes: ["read"] }, NOW);
    await expect(createToken(t.db, alice.id, { name: "One too many", scopes: ["read"] }, NOW)).rejects.toThrow(/active connections/);
  });

  it("does not let one user revoke another user's token", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const made = await mint(alice.id, "read");
    const res = await call(tokens.revoke, { method: "DELETE", as: bob, params: { id: made.id } });
    expect(res.status).toBe(404);
    expect((await rpc(made.token, "ping")).status).toBe(200);
  });

  it("validates the name and access level", async () => {
    const alice = await createUser(t.db);
    const blank = await call(tokens.create, { method: "POST", as: alice, body: { name: "  ", access: "read" } });
    expect(blank.status).toBeGreaterThanOrEqual(400);
    const bad = await call(tokens.create, { method: "POST", as: alice, body: { name: "x", access: "admin" } });
    expect(bad.status).toBeGreaterThanOrEqual(400);
  });
});

describe("protocol", () => {
  it("answers initialize with a version it supports", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "read");
    const known = await rpc(token, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(known.body.result).toMatchObject({ protocolVersion: "2025-03-26", serverInfo: { name: "VASH" }, capabilities: { tools: {} } });
    const unknown = await rpc(token, "initialize", { protocolVersion: "1999-01-01" });
    expect(unknown.body.result.protocolVersion).toBe("2025-06-18");
  });

  it("sends no reply to a notification", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "read");
    const res = await call(mcp.post, { method: "POST", origin: null, headers: { authorization: `Bearer ${token}` }, body: { jsonrpc: "2.0", method: "notifications/initialized" } });
    expect(res.status).toBe(202);
    expect(res.body).toBe("");
  });

  it("answers ping, rejects unknown methods, and refuses a body that isn't JSON", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "read");
    expect((await rpc(token, "ping")).body.result).toEqual({});
    expect((await rpc(token, "resources/list")).body.error.code).toBe(-32601);
    const broken = await call(mcp.post, { method: "POST", origin: null, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, rawBody: "{nope" });
    expect(broken.status).toBe(400);
    expect(broken.body.error.code).toBe(-32700);
  });

  it("refuses GET and DELETE, which have no stream to open or close", async () => {
    const res = await mcp.notAllowed();
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("lists only the tools a token may use", async () => {
    const alice = await createUser(t.db);
    const read = await mint(alice.id, "read");
    const write = await mint(alice.id, "write");
    const names = async (token: string) => ((await rpc(token, "tools/list")).body.result.tools as { name: string }[]).map((x) => x.name);
    const readNames = await names(read.token);
    expect(readNames).toContain("get_design");
    expect(readNames).not.toContain("add_text");
    expect(await names(write.token)).toEqual(expect.arrayContaining(["add_text", "set_text", "add_photo", "create_design"]));
  });
});

describe("design tools", () => {
  it("creates a design, adds and changes text, and reads the layers back", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token, "Summer sale");
    expect(made.url).toMatch(/\/edit\/[0-9a-f-]{36}$/);

    const added = data(await tool(token, "add_text", { designId: made.id, kind: "heading", text: "Half price" }));
    const changed = data(await tool(token, "set_text", { designId: made.id, layerId: added.layerId, text: "Launch day" }));
    expect(changed.layerId).toBe(added.layerId);

    const read = data(await tool(token, "get_design", { designId: made.id }));
    expect(read).toMatchObject({ title: "Summer sale", version: 3, format: "ig-post", kind: "still", pageCount: 1 });
    expect(read.layers).toEqual([expect.objectContaining({ id: added.layerId, type: "text", text: "Launch day" })]);
  });

  it("places an owned photo into a new frame, and the frame shows the photo's id", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const photo = await createAsset(t.db, { ownerId: alice.id, width: 1600, height: 1200 });
    const made = await newDesign(token);
    const placed = data(await tool(token, "add_photo", { designId: made.id, photoId: photo.id }));
    const read = data(await tool(token, "get_design", { designId: made.id }));
    expect(read.layers).toEqual([expect.objectContaining({ id: placed.frameId, type: "frame", photoId: photo.id })]);
    const listed = data(await tool(token, "list_photos"));
    expect(listed.map((p: { id: string }) => p.id)).toEqual([photo.id]);
    expect(listed[0]).not.toHaveProperty("storageKey");
  });

  it("refuses edits from a read-only connection, and leaves the design as it was", async () => {
    const alice = await createUser(t.db);
    const write = await mint(alice.id, "write");
    const read = await mint(alice.id, "read");
    const made = await newDesign(write.token);
    const text = errorText(await tool(read.token, "add_text", { designId: made.id, kind: "body", text: "Hello" }));
    expect(text).toMatch(/read-only/);
    expect(data(await tool(read.token, "get_design", { designId: made.id })).layers).toEqual([]);
  });

  it("keeps each user's designs and photos to that user", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const aliceToken = (await mint(alice.id, "write")).token;
    const bobToken = (await mint(bob.id, "write")).token;
    const aliceDesign = await newDesign(aliceToken);
    const alicePhoto = await createAsset(t.db, { ownerId: alice.id });
    const bobPhoto = await createAsset(t.db, { ownerId: bob.id });

    expect(errorText(await tool(bobToken, "get_design", { designId: aliceDesign.id }))).toMatch(/No design/);
    expect(errorText(await tool(bobToken, "add_text", { designId: aliceDesign.id, kind: "body", text: "Mine" }))).toMatch(/No design/);
    expect(errorText(await tool(bobToken, "add_photo", { designId: aliceDesign.id, photoId: bobPhoto.id }))).toMatch(/No design/);
    expect(errorText(await tool(aliceToken, "add_photo", { designId: aliceDesign.id, photoId: bobPhoto.id }))).toMatch(/isn't in your library/);
    expect(errorText(await tool(bobToken, "add_photo", { designId: (await newDesign(bobToken)).id, photoId: alicePhoto.id }))).toMatch(/isn't in your library/);
    expect(data(await tool(bobToken, "list_designs")).map((d: { id: string }) => d.id)).not.toContain(aliceDesign.id);
    expect(data(await tool(bobToken, "list_photos")).map((p: { id: string }) => p.id)).toEqual([bobPhoto.id]);
  });

  it("reports bad input and unknown layers as tool errors, not server faults", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    expect(errorText(await tool(token, "add_text", { designId: made.id, kind: "body", text: "   " }))).toMatch(/text/);
    expect(errorText(await tool(token, "set_text", { designId: made.id, layerId: "nope", text: "Hi" }))).toMatch(/No layer with that id/);
  });

  it("answers an unknown tool with a protocol error", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const res = await rpc(token, "tools/call", { name: "delete_everything", arguments: {} });
    expect(res.body.error.code).toBe(-32602);
  });
});

describe("templates", () => {
  it("lists only published templates", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "read");
    await createTemplate(t.db, { title: "Launch poster", status: "published" });
    await createTemplate(t.db, { title: "Hidden draft", status: "hidden" });
    const titles = data(await tool(token, "list_templates", { q: "poster" })).map((x: { title: string }) => x.title);
    expect(titles).toContain("Launch poster");
    expect(data(await tool(token, "list_templates")).map((x: { title: string }) => x.title)).not.toContain("Hidden draft");
  });

  it("makes a design from a template, with its layers, and records the source", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const template = await createTemplate(t.db, { title: "Birthday post", doc: templateDoc({ title: "Birthday post" }) });
    const made = data(await tool(token, "create_design_from_template", { templateId: template.id }));
    expect(made.url).toMatch(/\/edit\//);
    const read = data(await tool(token, "get_design", { designId: made.id }));
    expect(read.layers.length).toBeGreaterThan(0);
    const [row] = await t.db.select({ sourceTemplateId: designs.sourceTemplateId }).from(designs).where(eq(designs.id, made.id));
    expect(row!.sourceTemplateId).toBe(template.id);
  });
});

describe("pages", () => {
  it("adds a page, edits it on its own, and refuses a page the design doesn't have", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    expect(data(await tool(token, "add_page", { designId: made.id }))).toEqual({ page: 2 });
    const added = data(await tool(token, "add_text", { designId: made.id, page: 2, kind: "heading", text: "Page two" }));
    const first = data(await tool(token, "get_design", { designId: made.id, page: 1 }));
    const second = data(await tool(token, "get_design", { designId: made.id, page: 2 }));
    expect(first.layers).toEqual([]);
    expect(second.layers).toEqual([expect.objectContaining({ id: added.layerId, text: "Page two" })]);
    expect(second.pageCount).toBe(2);
    expect(errorText(await tool(token, "add_text", { designId: made.id, page: 3, kind: "body", text: "x" }))).toMatch(/has 2 pages/);
  });
});

describe("styling and layout", () => {
  it("restyles text, and reports the new look back", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    const { layerId } = data(await tool(token, "add_text", { designId: made.id, kind: "body", text: "Sale" }));
    await tool(token, "set_text_style", { designId: made.id, layerId, size: 96, color: "#ff0000", weight: 700, align: "center" });
    const layer = data(await tool(token, "get_design", { designId: made.id })).layers[0];
    expect(layer).toMatchObject({ size: 96, color: "#FF0000", weight: 700, align: "center" });
    expect(errorText(await tool(token, "set_text_style", { designId: made.id, layerId }))).toMatch(/at least one style/);
  });

  it("moves, rotates and resizes a layer, and adds a coloured shape", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    const shape = data(await tool(token, "add_shape", { designId: made.id, shape: "rect", color: "#00aaff", x: 200, y: 300, width: 400, height: 100 }));
    await tool(token, "move_layer", { designId: made.id, layerId: shape.layerId, x: 500, y: 600, rotation: 45, width: 300 });
    const layer = data(await tool(token, "get_design", { designId: made.id })).layers[0];
    expect(layer).toMatchObject({ id: shape.layerId, type: "shape", shape: "rect", fill: "#00AAFF", x: 500, y: 600, rotation: 45, width: 300, height: 100 });
  });

  it("sets a shape's fill, but says so when asked to colour text", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    const shape = data(await tool(token, "add_shape", { designId: made.id, shape: "ellipse", color: "#111111" }));
    await tool(token, "set_fill", { designId: made.id, layerId: shape.layerId, color: "#22CC44" });
    expect(data(await tool(token, "get_design", { designId: made.id })).layers[0].fill).toBe("#22CC44");
    const { layerId } = data(await tool(token, "add_text", { designId: made.id, kind: "body", text: "Hi" }));
    expect(errorText(await tool(token, "set_fill", { designId: made.id, layerId, color: "#000000" }))).toMatch(/Only shapes/);
  });

  it("changes a page's background", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    await tool(token, "set_background", { designId: made.id, color: "#101820" });
    expect(data(await tool(token, "get_design", { designId: made.id })).background).toEqual({ type: "solid", color: "#101820" });
  });

  it("deletes a layer only when asked to confirm", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    const { layerId } = data(await tool(token, "add_text", { designId: made.id, kind: "body", text: "Bye" }));
    expect(errorText(await tool(token, "delete_layer", { designId: made.id, layerId }))).toMatch(/confirm/);
    expect(data(await tool(token, "get_design", { designId: made.id })).layers).toHaveLength(1);
    expect(data(await tool(token, "delete_layer", { designId: made.id, layerId, confirm: true }))).toEqual({ deleted: layerId });
    expect(data(await tool(token, "get_design", { designId: made.id })).layers).toEqual([]);
  });

  it("refuses edits to a layer the template locked, the way the editor does", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const id = randomUUID();
    const doc = createEmptyDoc({ id, kind: "design", title: "Locked", format: "ig-post" });
    const layer = { ...createNode("body", doc), lock: "locked" } as Node;
    doc.root = [layer.id];
    doc.nodes[layer.id] = layer;
    await service.createDesign({ db: t.db, now: () => NOW }, alice.id, { id, title: "Locked", doc });
    expect(errorText(await tool(token, "set_text", { designId: id, layerId: layer.id, text: "Changed" }))).toMatch(/locked/i);
    expect(errorText(await tool(token, "move_layer", { designId: id, layerId: layer.id, x: 10 }))).toMatch(/locked/i);
  });
});

describe("concurrent edits", () => {
  it("keeps both edits when two land on the same design at once", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    const [a, b] = await Promise.all([
      tool(token, "add_text", { designId: made.id, kind: "body", text: "First" }),
      tool(token, "add_text", { designId: made.id, kind: "body", text: "Second" }),
    ]);
    expect(a.isError).toBeFalsy();
    expect(b.isError).toBeFalsy();
    const texts = data(await tool(token, "get_design", { designId: made.id })).layers.map((l: { text: string }) => l.text);
    expect(texts.sort()).toEqual(["First", "Second"]);
  });
});

describe("collaborators", () => {
  it("lets an editor work on a shared design, and shows it with their role", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const carol = await createUser(t.db);
    const aliceToken = (await mint(alice.id, "write")).token;
    const bobToken = (await mint(bob.id, "write")).token;
    const carolToken = (await mint(carol.id, "write")).token;
    const made = await newDesign(aliceToken, "Team poster");
    await addMember(t.db, made.id, bob.id, NOW);

    const listed = data(await tool(bobToken, "list_designs")).find((d: { id: string }) => d.id === made.id);
    expect(listed).toMatchObject({ role: "editor", owner: alice.name });
    const read = data(await tool(bobToken, "get_design", { designId: made.id }));
    expect(read.role).toBe("editor");
    const { layerId } = data(await tool(bobToken, "add_text", { designId: made.id, kind: "body", text: "From Bob" }));
    expect(data(await tool(aliceToken, "get_design", { designId: made.id })).layers.map((l: { id: string }) => l.id)).toContain(layerId);

    const photo = await createAsset(t.db, { ownerId: bob.id });
    expect(data(await tool(bobToken, "add_photo", { designId: made.id, photoId: photo.id })).frameId).toBeDefined();

    expect(errorText(await tool(carolToken, "get_design", { designId: made.id }))).toMatch(/No design/);
    expect(errorText(await tool(carolToken, "add_text", { designId: made.id, kind: "body", text: "No" }))).toMatch(/No design/);
  });

  it("stops an editor's access once they are removed", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const aliceToken = (await mint(alice.id, "write")).token;
    const bobToken = (await mint(bob.id, "write")).token;
    const made = await newDesign(aliceToken);
    await addMember(t.db, made.id, bob.id, NOW);
    expect(data(await tool(bobToken, "get_design", { designId: made.id })).id).toBe(made.id);
    await removeMember(t.db, made.id, bob.id);
    expect(errorText(await tool(bobToken, "get_design", { designId: made.id }))).toMatch(/No design/);
  });
});

describe("deleting pages", () => {
  it("deletes a later page, but not the first", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = await newDesign(token);
    await tool(token, "add_page", { designId: made.id });
    expect(errorText(await tool(token, "delete_page", { designId: made.id, page: 2 }))).toMatch(/confirm/);
    expect(data(await tool(token, "delete_page", { designId: made.id, page: 2, confirm: true }))).toEqual({ deletedPage: 2 });
    expect(data(await tool(token, "get_design", { designId: made.id })).pageCount).toBe(1);
    expect(errorText(await tool(token, "delete_page", { designId: made.id, page: 1, confirm: true }))).toMatch(/can't be deleted/);
  });
});

describe("video designs", () => {
  it("makes a video with a scene per page, and edits each scene", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = data(await tool(token, "create_design", { title: "Promo", format: "video-vertical" }));
    const first = data(await tool(token, "get_design", { designId: made.id }));
    expect(first).toMatchObject({ kind: "video", pageCount: 1 });
    expect(first.scenes).toEqual([expect.objectContaining({ number: 1, durationMs: expect.any(Number) })]);

    expect(data(await tool(token, "add_scene", { designId: made.id }))).toEqual({ scene: 2 });
    const { layerId } = data(await tool(token, "add_text", { designId: made.id, page: 2, kind: "heading", text: "Scene two" }));
    expect(data(await tool(token, "get_design", { designId: made.id, page: 1 })).layers).toEqual([]);
    expect(data(await tool(token, "get_design", { designId: made.id, page: 2 })).layers).toEqual([expect.objectContaining({ id: layerId, text: "Scene two" })]);

    // The edits leave the video on the scene it was on before, as the editor expects.
    const [row] = await t.db.select({ doc: designs.doc }).from(designs).where(eq(designs.id, made.id));
    expect(row!.doc.video!.current).toBe(0);
    expect(row!.doc.video!.scenes).toHaveLength(2);

    expect(data(await tool(token, "set_scene", { designId: made.id, scene: 2, name: "Closing", durationMs: 4000 })).scene).toBe(2);
    const scenes = data(await tool(token, "get_design", { designId: made.id })).scenes;
    expect(scenes[1]).toMatchObject({ name: "Closing", durationMs: 4000 });
    expect(errorText(await tool(token, "set_scene", { designId: made.id, scene: 2, durationMs: 100 }))).toMatch(/at least 0\.5 s/);
  });

  it("removes a scene, but a video keeps at least one", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const made = data(await tool(token, "create_design", { title: "Clip", format: "video-landscape" }));
    expect(errorText(await tool(token, "remove_scene", { designId: made.id, scene: 1, confirm: true }))).toMatch(/at least one scene/);
    await tool(token, "add_scene", { designId: made.id });
    expect(data(await tool(token, "remove_scene", { designId: made.id, scene: 1, confirm: true })).removedScene).toBe(1);
    expect(data(await tool(token, "get_design", { designId: made.id })).pageCount).toBe(1);
  });

  it("refuses scene tools on still designs and page tools on videos", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "write");
    const still = await newDesign(token);
    expect(errorText(await tool(token, "add_scene", { designId: still.id }))).toMatch(/Only video designs/);
    const video = data(await tool(token, "create_design", { title: "Clip", format: "video-vertical" }));
    expect(errorText(await tool(token, "add_page", { designId: video.id }))).toMatch(/add_scene/);
  });
});

describe("exporting a page as an image", () => {
  const decodePixel = async (base64: string, x: number, y: number) => {
    const img = await loadImage(Buffer.from(base64, "base64"));
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  };

  it("returns the page as a PNG, with its pixel size as text", async () => {
    const alice = await createUser(t.db);
    const { token } = await mint(alice.id, "read");
    const writer = (await mint(alice.id, "write")).token;
    const made = await newDesign(writer);
    const res = await rpc(token, "tools/call", { name: "export_design", arguments: { designId: made.id } });
    const [info, image] = res.body.result.content;
    expect(JSON.parse(info.text)).toEqual({ designId: made.id, page: 1, width: 1080, height: 1080 });
    expect(image.type).toBe("image");
    expect(image.mimeType).toBe("image/png");
    expect(Buffer.from(image.data, "base64").subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  });

  it("draws the user's photo from storage into the image", async () => {
    const alice = await createUser(t.db);
    const writer = (await mint(alice.id, "write")).token;
    const made = await newDesign(writer);
    const canvasPhoto = createCanvas(8, 8);
    const pctx = canvasPhoto.getContext("2d");
    pctx.fillStyle = "#00c800";
    pctx.fillRect(0, 0, 8, 8);
    const photo = await createAsset(t.db, { ownerId: alice.id, width: 8, height: 8, mime: "image/png" });
    storage.objects.set(`private:${photo.storageKey}`, new Uint8Array(await canvasPhoto.encode("png")));
    await tool(writer, "add_photo", { designId: made.id, photoId: photo.id });
    const res = await rpc(writer, "tools/call", { name: "export_design", arguments: { designId: made.id } });
    const [r, g, b] = await decodePixel(res.body.result.content[1].data, 540, 540);
    expect(g).toBeGreaterThan(150);
    expect(r).toBeLessThan(80);
    expect(b).toBeLessThan(80);
  });

  it("refuses another user's design, and gives a read-only connection the export", async () => {
    const alice = await createUser(t.db);
    const bob = await createUser(t.db);
    const aliceToken = (await mint(alice.id, "write")).token;
    const bobToken = (await mint(bob.id, "read")).token;
    const made = await newDesign(aliceToken);
    expect(errorText(await tool(bobToken, "export_design", { designId: made.id }))).toMatch(/No design/);
    const readOnly = await mint(alice.id, "read");
    const res = await rpc(readOnly.token, "tools/call", { name: "export_design", arguments: { designId: made.id } });
    expect(res.body.result.content[1].type).toBe("image");
  });
});
