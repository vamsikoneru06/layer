import { randomUUID } from "node:crypto";
import { applyCommand, checkPolicy, createNode, fillPhotos, type Command, type NodePatch } from "@vash/engine";
import { createEmptyDoc, FONT_FAMILIES, FORMATS, LIMITS, type Doc, type ImageAssetRef, type Node, type ShapeNode, type StaticFormatKey, type TextNode } from "@vash/schema";
import { z } from "zod";
import { loadCurrentUser } from "../auth/current-user";
import { getOwnedAsset, listReadyAssets } from "../assets/repository";
import * as repo from "../designs/repository";
import * as service from "../designs/service";
import * as pages from "../designs/pages";
import type { Db } from "../../database/types";
import { HttpError } from "../http/problem";
import { galleryPage } from "../templates/gallery";
import { useTemplate } from "../templates/use";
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
const FAMILIES = FONT_FAMILIES as unknown as [string, ...string[]];
const ALIGN = ["left", "center", "right", "justify"] as const;
const SHAPES = ["rect", "rounded", "ellipse", "triangle"] as const;
const Limit = z.number().int().min(1).max(50).default(20);
const DesignId = z.uuid();
/** Page 1 is the design's first page; pages 2 and up follow in order. */
const PageNo = z.number().int().min(1).max(pages.PAGE_LIMITS.perDesign).default(1).describe("Which page, 1 for the first. Defaults to 1.");
const LayerId = z.string().min(1).max(64);
const Color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a colour like #1A2B3C.");
const Text = z.string().trim().min(1).max(LIMITS.textChars);
const MAX_ATTEMPTS = 3;

const serviceCtx = (ctx: ToolContext) => ({ db: ctx.db, now: ctx.now });

/** The owner's design, or a message that doesn't say whether someone else's design exists. */
async function ownDesign(ctx: ToolContext, id: string) {
  const row = await repo.getDesign(ctx.db, ctx.userId, id);
  if (!row) throw new ToolError("No design with that id in your account.");
  return row;
}

/** Every page of the design, first page first. */
const pagesOf = (ctx: ToolContext, designId: string) => pages.listPages(serviceCtx(ctx), ctx.userId, designId);

async function pageAt(ctx: ToolContext, designId: string, page: number) {
  const all = await pagesOf(ctx, designId);
  const view = all[page - 1];
  if (!view) throw new ToolError(`This design has ${all.length} page${all.length === 1 ? "" : "s"}. Pick a page from 1 to ${all.length}.`);
  return view;
}

/**
 * Applies one edit to one page of a still design. `build` returns the command and what to report back. The edit is
 * checked against the layer locks the way the editor checks them, then saved against the version it was read at. If
 * the page changed in between, the edit is applied again to the newer content (up to three reads), so two assistants
 * editing one design don't drop each other's changes.
 */
async function editPage(ctx: ToolContext, designId: string, page: number, build: (doc: Doc) => { command: Command; result: Record<string, unknown> }) {
  await ownDesign(ctx, designId);
  for (let attempt = 1; ; attempt++) {
    const view = await pageAt(ctx, designId, page);
    if (view.doc.video) throw new ToolError("Video designs can't be edited through an assistant yet.");
    const { command, result } = build(view.doc);
    const policy = checkPolicy(view.doc, command, "design");
    if (!policy.ok) throw new ToolError(policy.reason);
    const doc = applyCommand(view.doc, command).doc;
    try {
      if (view.id === pages.MAIN_PAGE) await service.saveDesignDoc(serviceCtx(ctx), ctx.userId, designId, { doc, version: view.version });
      else await pages.savePage(serviceCtx(ctx), ctx.userId, designId, view.id, { doc, version: view.version });
      return result;
    } catch (err) {
      if (err instanceof HttpError && err.status === 409 && attempt < MAX_ATTEMPTS) continue;
      throw err;
    }
  }
}

function layerOf(doc: Doc, id: string): Node {
  const node = doc.nodes[id];
  if (!node) throw new ToolError("No layer with that id on this page. Get the layer ids from get_design.");
  return node;
}

function assertRoom(doc: Doc) {
  if (Object.keys(doc.nodes).length >= LIMITS.designNodes) throw new ToolError("This page already has the most layers it can hold.");
}

/** Layers in stacking order from the root, with group children inside their group. Photo files are never shown, only ids. */
function describeLayers(doc: Doc, ids: string[] = doc.root, depth = 0): unknown[] {
  return ids.flatMap((id) => {
    const node: Node | undefined = doc.nodes[id];
    if (!node) return [];
    const base = {
      id,
      type: node.type,
      name: node.name,
      x: Math.round(node.transform.x),
      y: Math.round(node.transform.y),
      width: Math.round(node.width),
      height: Math.round(node.height),
      rotation: Math.round(node.transform.rotation),
      opacity: node.opacity,
      locked: node.lock,
    };
    if (node.type === "text") {
      return [{ ...base, text: node.content, font: node.font.family, weight: node.font.weight, size: node.size, color: node.color, align: node.align }];
    }
    if (node.type === "frame") return [{ ...base, photoId: node.content?.assetId ?? null, placeholder: node.placeholder }];
    if (node.type === "shape") return [{ ...base, shape: node.geometry.kind, fill: node.fill?.type === "solid" ? node.fill.color : null }];
    if (node.type === "sticker") return [{ ...base, assetId: node.assetId }];
    if (node.type === "group") return [{ ...base, children: depth < 4 ? describeLayers(doc, node.children, depth + 1) : [] }];
    return [base];
  });
}

const designLink = (ctx: ToolContext, id: string) => `${ctx.appOrigin}/edit/${id}`;
const pageCountOf = async (ctx: ToolContext, designId: string) => (await pagesOf(ctx, designId)).length;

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
      "Read one page of a design: its size, background, layers (text with font, size and colour; shapes with fill; photo frames with the photo id) and positions. Layer x and y are the centre of the layer, in pixels. Also returns pageCount.",
    scope: "read",
    input: z.object({ designId: DesignId, page: PageNo }),
    async run(ctx, { designId, page }) {
      const row = await ownDesign(ctx, designId);
      const view = await pageAt(ctx, designId, page);
      return {
        id: row.id,
        title: row.title,
        version: row.version,
        format: row.doc.meta.format,
        kind: row.doc.video ? "video" : "still",
        width: row.doc.artboard.width,
        height: row.doc.artboard.height,
        page,
        pageCount: await pageCountOf(ctx, designId),
        background: view.doc.artboard.background,
        layers: describeLayers(view.doc),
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
    name: "list_templates",
    description:
      "Search the published templates, most used first. Use one as a starting point with create_design_from_template. Returns id, title, description, format and size.",
    scope: "read",
    input: z.object({ q: z.string().trim().max(100).optional(), format: z.enum(STILL_FORMATS).optional(), limit: Limit }),
    async run(ctx, { q, format, limit }) {
      const { items } = await galleryPage(ctx.db, { q: q || undefined, format, sort: "popular", limit });
      return items.map((t) => ({ id: t.id, title: t.title, description: t.description, category: t.category, format: t.format, width: t.width, height: t.height, uses: t.usesCount }));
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
      const { design } = await service.createDesign(serviceCtx(ctx), ctx.userId, { id, title, doc });
      return { id: design.id, title: design.title, format, url: designLink(ctx, design.id) };
    },
  }),

  define({
    name: "create_design_from_template",
    description: "Make a new design from a published template, with its layers and photos. Edit it with the other tools. Returns its id and address.",
    scope: "write",
    input: z.object({ templateId: z.uuid() }),
    async run(ctx, { templateId }) {
      const viewer = await loadCurrentUser(ctx.db, ctx.userId);
      if (!viewer) throw new ToolError("Sign in again to use templates.");
      const design = await useTemplate({ db: ctx.db, now: ctx.now }, viewer, templateId);
      return { id: design.id, title: design.title, format: design.doc.meta.format, url: designLink(ctx, design.id) };
    },
  }),

  define({
    name: "add_page",
    description: "Add a blank page at the end of a design. Returns the new page number.",
    scope: "write",
    input: z.object({ designId: DesignId }),
    async run(ctx, { designId }) {
      await ownDesign(ctx, designId);
      await pages.createPage(serviceCtx(ctx), ctx.userId, designId, {});
      return { page: await pageCountOf(ctx, designId) };
    },
  }),

  define({
    name: "add_text",
    description: "Add a text layer to a page. kind is heading, subheading or body. Returns the new layer's id.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, kind: z.enum(["heading", "subheading", "body"]), text: Text }),
    async run(ctx, { designId, page, kind, text }) {
      return editPage(ctx, designId, page, (doc) => {
        assertRoom(doc);
        const node = createNode(kind, doc);
        if (node.type !== "text") throw new ToolError("Could not make a text layer.");
        const layer: TextNode = { ...node, content: text };
        return { command: { type: "insert", nodes: [layer], parent: null, index: doc.root.length }, result: { layerId: layer.id } };
      });
    },
  }),

  define({
    name: "set_text",
    description: "Replace the words in a text layer. Get layer ids from get_design.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, layerId: LayerId, text: Text }),
    async run(ctx, { designId, page, layerId, text }) {
      return editPage(ctx, designId, page, (doc) => {
        if (layerOf(doc, layerId).type !== "text") throw new ToolError("That layer is not a text layer.");
        return { command: { type: "update", id: layerId, patch: { content: text } }, result: { layerId } };
      });
    },
  }),

  define({
    name: "set_text_style",
    description:
      "Change how a text layer looks: size (in pixels), colour, alignment, font family, weight, line height or letter spacing. Give only what should change.",
    scope: "write",
    input: z.object({
      designId: DesignId,
      page: PageNo,
      layerId: LayerId,
      size: z.number().min(1).max(1000).optional(),
      color: Color.optional(),
      align: z.enum(ALIGN).optional(),
      fontFamily: z.enum(FAMILIES).optional(),
      weight: z.number().int().min(100).max(900).optional(),
      lineHeight: z.number().min(0.5).max(4).optional(),
      letterSpacing: z.number().min(-1).max(2).optional(),
    }),
    async run(ctx, { designId, page, layerId, size, color, align, fontFamily, weight, lineHeight, letterSpacing }) {
      if ([size, color, align, fontFamily, weight, lineHeight, letterSpacing].every((v) => v === undefined)) {
        throw new ToolError("Give at least one style to change.");
      }
      return editPage(ctx, designId, page, (doc) => {
        const node = layerOf(doc, layerId);
        if (node.type !== "text") throw new ToolError("Only text layers have these styles.");
        const patch: Partial<TextNode> = {};
        if (size !== undefined) patch.size = size;
        if (color !== undefined) patch.color = color.toUpperCase();
        if (align !== undefined) patch.align = align;
        if (lineHeight !== undefined) patch.lineHeight = lineHeight;
        if (letterSpacing !== undefined) patch.letterSpacing = letterSpacing;
        if (fontFamily !== undefined || weight !== undefined) {
          patch.font = { ...node.font, ...(fontFamily !== undefined ? { family: fontFamily } : {}), ...(weight !== undefined ? { weight } : {}) };
        }
        return { command: { type: "update", id: layerId, patch: patch as NodePatch }, result: { layerId } };
      });
    },
  }),

  define({
    name: "add_shape",
    description: "Add a rectangle, rounded rectangle, ellipse or triangle with a solid colour. x and y are its centre; the default is the middle of the page.",
    scope: "write",
    input: z.object({
      designId: DesignId,
      page: PageNo,
      shape: z.enum(SHAPES),
      color: Color,
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().min(1).max(LIMITS.artboardMax).optional(),
      height: z.number().min(1).max(LIMITS.artboardMax).optional(),
    }),
    async run(ctx, { designId, page, shape, color, x, y, width, height }) {
      return editPage(ctx, designId, page, (doc) => {
        assertRoom(doc);
        const node = createNode(shape, doc);
        if (node.type !== "shape") throw new ToolError("Could not make a shape.");
        const layer: ShapeNode = {
          ...node,
          fill: { type: "solid", color: color.toUpperCase() },
          transform: { ...node.transform, x: x ?? node.transform.x, y: y ?? node.transform.y },
          width: width ?? node.width,
          height: height ?? node.height,
        };
        return { command: { type: "insert", nodes: [layer], parent: null, index: doc.root.length }, result: { layerId: layer.id } };
      });
    },
  }),

  define({
    name: "set_fill",
    description: "Set the solid colour of a shape layer. To change text colour, use set_text_style.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, layerId: LayerId, color: Color }),
    async run(ctx, { designId, page, layerId, color }) {
      return editPage(ctx, designId, page, (doc) => {
        if (layerOf(doc, layerId).type !== "shape") throw new ToolError("Only shapes have a fill. Use set_text_style for text colour.");
        return { command: { type: "update", id: layerId, patch: { fill: { type: "solid", color: color.toUpperCase() } } as NodePatch }, result: { layerId } };
      });
    },
  }),

  define({
    name: "move_layer",
    description: "Move, resize or rotate a layer. x and y are the layer's centre in pixels; rotation is in degrees, clockwise.",
    scope: "write",
    input: z.object({
      designId: DesignId,
      page: PageNo,
      layerId: LayerId,
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().min(1).max(LIMITS.artboardMax).optional(),
      height: z.number().min(1).max(LIMITS.artboardMax).optional(),
      rotation: z.number().min(-360).max(360).optional(),
    }),
    async run(ctx, { designId, page, layerId, x, y, width, height, rotation }) {
      if ([x, y, width, height, rotation].every((v) => v === undefined)) throw new ToolError("Give a position, size or rotation to change.");
      return editPage(ctx, designId, page, (doc) => {
        const node = layerOf(doc, layerId);
        const patch: Partial<Node> = {};
        if (x !== undefined || y !== undefined || rotation !== undefined) {
          patch.transform = { ...node.transform, x: x ?? node.transform.x, y: y ?? node.transform.y, rotation: rotation ?? node.transform.rotation };
        }
        if (width !== undefined) patch.width = width;
        if (height !== undefined) patch.height = height;
        return { command: { type: "update", id: layerId, patch: patch as NodePatch }, result: { layerId } };
      });
    },
  }),

  define({
    name: "set_background",
    description: "Set a page's solid background colour.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, color: Color }),
    async run(ctx, { designId, page, color }) {
      return editPage(ctx, designId, page, () => ({
        command: { type: "artboard", patch: { background: { type: "solid", color: color.toUpperCase() } } },
        result: {},
      }));
    },
  }),

  define({
    name: "add_photo",
    description: "Place one of the user's photos (from list_photos) into the first empty photo frame on a page, or add a new frame if there is none.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, photoId: z.uuid() }),
    async run(ctx, { designId, page, photoId }) {
      const asset = await getOwnedAsset(ctx.db, ctx.userId, photoId);
      if (!asset || asset.kind !== "photo" || asset.status !== "ready" || asset.width == null || asset.height == null) {
        throw new ToolError("That photo isn't in your library yet.");
      }
      const ref: ImageAssetRef = { id: asset.id, kind: "photo", mime: asset.mime as ImageAssetRef["mime"], width: asset.width, height: asset.height };
      return editPage(ctx, designId, page, (doc) => {
        assertRoom(doc);
        const { command, filled } = fillPhotos(doc, [ref]);
        if (filled.length === 0) throw new ToolError("The page has no room for another photo.");
        return { command, result: { frameId: filled[0] } };
      });
    },
  }),

  define({
    name: "delete_layer",
    description: "Delete a layer (and everything inside a group). Pass confirm: true only when the user has asked for this deletion.",
    scope: "write",
    input: z.object({ designId: DesignId, page: PageNo, layerId: LayerId, confirm: z.literal(true) }),
    async run(ctx, { designId, page, layerId }) {
      return editPage(ctx, designId, page, (doc) => {
        layerOf(doc, layerId);
        return { command: { type: "delete", id: layerId }, result: { deleted: layerId } };
      });
    },
  }),
];

/** Every tool this server offers, in the order they are listed. */
export const TOOLS: readonly RegisteredTool[] = TOOL_LIST;

/** Tools this connection may call: write tools only for a token with the write scope. */
export const toolsFor = (scopes: readonly Scope[]): RegisteredTool[] => TOOL_LIST.filter((t) => scopes.includes(t.scope));
