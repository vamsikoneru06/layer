import { randomUUID } from "node:crypto";
import { applyCommand, createNode, fillPhotos, type Command } from "@vash/engine";
import { createEmptyDoc, FORMATS, LIMITS, type Doc, type ImageAssetRef, type Node, type StaticFormatKey } from "@vash/schema";
import { eq, count } from "drizzle-orm";
import { z } from "zod";
import { designPages } from "../../database/schema";
import type { Db } from "../../database/types";
import { getOwnedAsset, listReadyAssets } from "../assets/repository";
import * as repo from "../designs/repository";
import * as service from "../designs/service";
import type { Scope } from "./tokens";

/** A message for the assistant, shown as the tool's error text. Anything else is a server fault. */
export class ToolError extends Error {}

export interface ToolContext {
  db: Db;
  now: () => Date;
  userId: string;
  appOrigin: string;
}

interface ToolSpec<S extends z.ZodType> {
  name: string;
  description: string;
  scope: Scope;
  input: S;
  run(ctx: ToolContext, args: z.output<S>): Promise<unknown>;
}

export interface RegisteredTool {
  name: string;
  description: string;
  scope: Scope;
  inputSchema: Record<string, unknown>;
  call(ctx: ToolContext, raw: unknown): Promise<unknown>;
}

function define<S extends z.ZodType>(spec: ToolSpec<S>): RegisteredTool {
  const { $schema: _draft, ...inputSchema } = z.toJSONSchema(spec.input) as Record<string, unknown>;
  return {
    name: spec.name,
    description: spec.description,
    scope: spec.scope,
    inputSchema,
    call(ctx, raw) {
      const parsed = spec.input.safeParse(raw);
      if (!parsed.success) throw new ToolError(parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "));
      return spec.run(ctx, parsed.data);
    },
  };
}

const STILL_FORMATS = Object.keys(FORMATS) as [StaticFormatKey, ...StaticFormatKey[]];
const Limit = z.number().int().min(1).max(50).default(20);
const DesignId = z.uuid();
const Text = z.string().trim().min(1).max(LIMITS.textChars);

/** The owner's design, or a message that doesn't say whether someone else's design exists. */
async function ownDesign(ctx: ToolContext, id: string) {
  const row = await repo.getDesign(ctx.db, ctx.userId, id);
  if (!row) throw new ToolError("No design with that id in your account.");
  return row;
}

/**
 * Applies one edit to page 1 of a still design. `build` returns the command and what to report back; the result is
 * saved against the version the caller read, so an edit made on stale data is refused rather than merged.
 */
async function editDesign(ctx: ToolContext, id: string, build: (doc: Doc) => { command: Command; result: Record<string, unknown> }) {
  const row = await ownDesign(ctx, id);
  if (row.doc.video) throw new ToolError("Video designs can't be edited through an assistant yet.");
  const { command, result } = build(row.doc);
  const doc = applyCommand(row.doc, command).doc;
  await service.saveDesignDoc({ db: ctx.db, now: ctx.now }, ctx.userId, id, { doc, version: row.version });
  return result;
}

const layerCount = (doc: Doc) => Object.keys(doc.nodes).length;

function assertRoom(doc: Doc) {
  if (layerCount(doc) >= LIMITS.designNodes) throw new ToolError("This design already has the most layers it can hold.");
}

/** Layers in stacking order from the root, with group children inside their group. Text and photo ids are shown; files never are. */
function describeLayers(doc: Doc, ids: string[] = doc.root, depth = 0): unknown[] {
  return ids.flatMap((id) => {
    const node: Node | undefined = doc.nodes[id];
    if (!node) return [];
    const base = { id, type: node.type, name: node.name, x: Math.round(node.transform.x), y: Math.round(node.transform.y), width: Math.round(node.width), height: Math.round(node.height), locked: node.lock !== "free" };
    if (node.type === "text") return [{ ...base, text: node.content }];
    if (node.type === "frame") return [{ ...base, photoId: node.content?.assetId ?? null, placeholder: node.placeholder }];
    if (node.type === "sticker") return [{ ...base, assetId: node.assetId }];
    if (node.type === "group") return [{ ...base, children: depth < 4 ? describeLayers(doc, node.children, depth + 1) : [] }];
    return [base];
  });
}

const designLink = (ctx: ToolContext, id: string) => `${ctx.appOrigin}/edit/${id}`;

const TOOL_LIST: RegisteredTool[] = [
  define({
    name: "list_designs",
    description: "List the user's most recently edited designs (id, title, format, size).",
    scope: "read",
    input: z.object({ limit: Limit }),
    async run(ctx, { limit }) {
      const rows = await repo.listDesigns(ctx.db, ctx.userId, { limit });
      return rows.slice(0, limit).map((d) => ({ id: d.id, title: d.title, format: d.format, width: d.width, height: d.height, version: d.version, updatedAt: d.updatedAt.toISOString() }));
    },
  }),

  define({
    name: "get_design",
    description:
      "Read one design: its size, its layers (text, photo ids, positions) and the version to send with edits. Only page 1 is listed; pageCount says how many pages there are.",
    scope: "read",
    input: z.object({ designId: DesignId }),
    async run(ctx, { designId }) {
      const row = await ownDesign(ctx, designId);
      const [pageRows] = await ctx.db.select({ pages: count() }).from(designPages).where(eq(designPages.designId, designId));
      return {
        id: row.id,
        title: row.title,
        version: row.version,
        format: row.doc.meta.format,
        kind: row.doc.video ? "video" : "still",
        width: row.doc.artboard.width,
        height: row.doc.artboard.height,
        pageCount: (pageRows?.pages ?? 0) + 1,
        layers: describeLayers(row.doc),
      };
    },
  }),

  define({
    name: "design_link",
    description: "The address that opens a design in VASH, where the user can export it as a PNG.",
    scope: "read",
    input: z.object({ designId: DesignId }),
    async run(ctx, { designId }) {
      await ownDesign(ctx, designId);
      return { url: designLink(ctx, designId) };
    },
  }),

  define({
    name: "list_photos",
    description: "List the photos in the user's library (id, size). Photos are placed with add_photo; their files are never returned.",
    scope: "read",
    input: z.object({ limit: Limit }),
    async run(ctx, { limit }) {
      const rows = await listReadyAssets(ctx.db, ctx.userId, { kind: "photo", limit });
      return rows.slice(0, limit).map((a) => ({ id: a.id, width: a.width, height: a.height, createdAt: a.createdAt.toISOString() }));
    },
  }),

  define({
    name: "create_design",
    description: "Make a new, empty design in a standard format. Returns its id and the address to open it.",
    scope: "write",
    input: z.object({ title: z.string().trim().min(1).max(LIMITS.titleChars), format: z.enum(STILL_FORMATS) }),
    async run(ctx, { title, format }) {
      const id = randomUUID();
      const doc = createEmptyDoc({ id, kind: "design", title, format });
      const { design } = await service.createDesign({ db: ctx.db, now: ctx.now }, ctx.userId, { id, title, doc });
      return { id: design.id, title: design.title, format, url: designLink(ctx, design.id) };
    },
  }),

  define({
    name: "add_text",
    description: "Add a text layer to page 1 of a design. kind is heading, subheading or body. Returns the new layer's id.",
    scope: "write",
    input: z.object({ designId: DesignId, kind: z.enum(["heading", "subheading", "body"]), text: Text }),
    async run(ctx, { designId, kind, text }) {
      return editDesign(ctx, designId, (doc) => {
        assertRoom(doc);
        const node = createNode(kind, doc);
        if (node.type !== "text") throw new ToolError("Could not make a text layer.");
        const layer = { ...node, content: text };
        return { command: { type: "insert", nodes: [layer], parent: null, index: doc.root.length }, result: { layerId: layer.id } };
      });
    },
  }),

  define({
    name: "set_text",
    description: "Replace the words in a text layer. Get layer ids from get_design.",
    scope: "write",
    input: z.object({ designId: DesignId, layerId: z.string().min(1).max(64), text: Text }),
    async run(ctx, { designId, layerId, text }) {
      return editDesign(ctx, designId, (doc) => {
        const node = doc.nodes[layerId];
        if (!node || node.type !== "text") throw new ToolError("That layer is not a text layer on this design.");
        if (node.lock === "locked") throw new ToolError("That layer is locked.");
        return { command: { type: "update", id: layerId, patch: { content: text } }, result: { layerId } };
      });
    },
  }),

  define({
    name: "add_photo",
    description:
      "Place one of the user's photos (from list_photos) into the first empty photo frame on page 1, or add a new frame if there is none.",
    scope: "write",
    input: z.object({ designId: DesignId, photoId: z.uuid() }),
    async run(ctx, { designId, photoId }) {
      const asset = await getOwnedAsset(ctx.db, ctx.userId, photoId);
      if (!asset || asset.kind !== "photo" || asset.status !== "ready" || asset.width == null || asset.height == null) {
        throw new ToolError("That photo isn't in your library yet.");
      }
      const ref: ImageAssetRef = { id: asset.id, kind: "photo", mime: asset.mime as ImageAssetRef["mime"], width: asset.width, height: asset.height };
      return editDesign(ctx, designId, (doc) => {
        assertRoom(doc);
        const { command, filled } = fillPhotos(doc, [ref]);
        if (filled.length === 0) throw new ToolError("The design has no room for another photo.");
        return { command, result: { frameId: filled[0] } };
      });
    },
  }),
];

export const TOOLS: readonly RegisteredTool[] = TOOL_LIST;

/** Tools this connection may call: write tools only for a token with the write scope. */
export const toolsFor = (scopes: readonly Scope[]): RegisteredTool[] => TOOL_LIST.filter((t) => scopes.includes(t.scope));
