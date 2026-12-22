import { LIMITS } from "@vash/schema";
import { z } from "zod";
import type { Deps } from "../deps";
import { readJson, readQuery } from "../http/body";
import { decodeCursor, pageQuery, toPage } from "../http/cursor";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { forbidden, notFound } from "../http/problem";
import { RATE_LIMITS } from "../rate-limit/rules";
import type { ObjectStorage } from "../storage/types";
import { editAccess } from "./access";
import * as repo from "./repository";
import * as service from "./service";
import { deleteTrashedDesign, purgeTrash, setDesignThumbnail } from "./thumbnails";

const Title = z.string().trim().min(1).max(LIMITS.titleChars);
const FolderId = z.uuid().nullable();
const DOC_BODY_LIMIT = LIMITS.docBytes + 16 * 1024;

const CreateBody = z.object({ id: z.uuid().transform((s) => s.toLowerCase()).optional(), title: Title.optional(), folderId: FolderId.optional(), doc: z.unknown() }).strict();
const SaveBody = z.object({ doc: z.unknown(), version: z.number().int().positive(), checkpoint: z.boolean().optional() }).strict();
const RestoreBody = z.object({ version: z.number().int().positive() }).strict();
const PatchBody = z
  .object({ title: Title.optional(), folderId: FolderId.optional() })
  .strict()
  .refine((b) => b.title !== undefined || b.folderId !== undefined, "Provide title or folderId.");
const ListQuery = pageQuery.extend({ folderId: z.uuid().optional() });
const ThumbnailBody = z.object({ assetId: z.uuid().transform((s) => s.toLowerCase()) }).strict();
const createLimit = { name: "designCreate", rule: RATE_LIMITS.designCreate, by: "user" } as const;
const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;

const summary = (d: Omit<repo.DesignSummary, "format" | "width" | "height">) => ({
  id: d.id,
  title: d.title,
  folderId: d.folderId,
  thumbnailAssetId: d.thumbnailAssetId,
  version: d.version,
  createdAt: d.createdAt.toISOString(),
  updatedAt: d.updatedAt.toISOString(),
});
const listItem = (d: repo.DesignSummary) => ({ ...summary(d), format: d.format, width: d.width, height: d.height });
export const toDesignJson = (d: repo.DesignRow) => ({ ...summary(d), doc: d.doc, sourceTemplateId: d.sourceTemplateId, sourceTemplateVersion: d.sourceTemplateVersion });
const versionMeta = (v: Pick<repo.VersionRow, "id" | "version" | "title" | "createdAt">) => ({ id: v.id, version: v.version, title: v.title, createdAt: v.createdAt.toISOString() });

const EMPTY_TRASH_BATCH = 50;

const prefersMinimal = (req: Request) => /(^|[,;\s])return=minimal($|[,;\s])/i.test(req.headers.get("prefer") ?? "");

export function designHandlers(deps: Deps, storage?: ObjectStorage) {
  const ctx = { db: deps.db, now: deps.now };
  /** The owner's id and the caller's role on a design they own or edit, plus a service context acting as the caller. */
  const asEditor = async (userId: string, designId: string) => {
    const access = await editAccess(deps.db, userId, designId);
    return { ...access, ctx: { ...ctx, actorId: userId } };
  };
  return {
    list: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ req, user }) => {
      const q = readQuery(req, ListQuery);
      const rows = await repo.listDesigns(deps.db, user.id, { folderId: q.folderId, cursor: q.cursor ? decodeCursor(q.cursor) : undefined, limit: q.limit });
      return Response.json(toPage(rows, q.limit, (r) => ({ at: r.updatedAt.toISOString(), id: r.id }), listItem));
    }),

    create: endpoint(deps, { auth: "user", rateLimit: createLimit }, async ({ req, user }) => {
      const body = await readJson(req, CreateBody, DOC_BODY_LIMIT);
      const { design, created } = await service.createDesign(ctx, user.id, body);
      return Response.json(toDesignJson(design), { status: created ? 201 : 200 });
    }),

    get: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const { ownerId, role } = await asEditor(user.id, id);
      const row = await repo.getDesign(deps.db, ownerId, id);
      if (!row) throw notFound();
      // An editor doesn't see the owner's folder.
      return Response.json({ ...toDesignJson(row), ...(role === "editor" ? { folderId: null } : {}), role });
    }),

    save: endpoint(deps, { auth: "user", rateLimit: { name: "designSave", rule: RATE_LIMITS.designSave, by: "user" } }, async ({ req, user, params }) => {
      const id = parseId(params.id);
      const body = await readJson(req, SaveBody, DOC_BODY_LIMIT);
      const a = await asEditor(user.id, id);
      const saved = await service.saveDesignDoc(a.ctx, a.ownerId, id, body);
      // RFC 7240: autosave only needs the new version, so it asks not to get the whole document back.
      if (prefersMinimal(req)) return Response.json(summary(saved), { headers: { "preference-applied": "return=minimal" } });
      return Response.json(toDesignJson(saved));
    }),

    listVersions: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      const rows = await service.listVersions(a.ctx, a.ownerId, id);
      return Response.json(rows.map((row) => ({ ...versionMeta(row), pageCount: row.pageCount })));
    }),

    getVersion: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      const row = await service.getVersion(a.ctx, a.ownerId, id, parseId(params.versionId));
      return Response.json({ ...versionMeta(row), designId: row.designId, doc: row.doc });
    }),

    restoreVersion: endpoint(deps, { auth: "user", rateLimit: { name: "designSave", rule: RATE_LIMITS.designSave, by: "user" } }, async ({ req, user, params }) => {
      const body = await readJson(req, RestoreBody);
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      const design = await service.restoreVersion(a.ctx, a.ownerId, id, parseId(params.versionId), body.version);
      return Response.json(toDesignJson(design));
    }),

    patch: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ req, user, params }) => {
      const id = parseId(params.id);
      const body = await readJson(req, PatchBody);
      const a = await asEditor(user.id, id);
      // Folders are the owner's own; an editor may rename the design but not file it.
      if (a.role === "editor" && body.folderId !== undefined) throw forbidden("Only the design's owner can move it to a folder.");
      if (prefersMinimal(req)) {
        const row = await service.updateDesignMeta(a.ctx, a.ownerId, id, body, { withDoc: false });
        return Response.json(summary(row), { headers: { "preference-applied": "return=minimal" } });
      }
      return Response.json(toDesignJson((await service.updateDesignMeta(a.ctx, a.ownerId, id, body)) as repo.DesignRow));
    }),

    // Deleting a design puts it in the owner's Trash; the daily cleanup deletes it for good (cron/cleanup.ts).
    remove: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      if (!(await repo.trashDesign(deps.db, user.id, parseId(params.id), deps.now()))) throw notFound();
      return new Response(null, { status: 204 });
    }),

    listTrash: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ req, user }) => {
      const q = readQuery(req, pageQuery);
      const rows = await repo.listTrash(deps.db, user.id, { cursor: q.cursor ? decodeCursor(q.cursor) : undefined, limit: q.limit });
      return Response.json(toPage(rows, q.limit, (r) => ({ at: r.deletedAt.toISOString(), id: r.id }), (r) => ({ ...listItem(r), deletedAt: r.deletedAt.toISOString() })));
    }),

    restoreFromTrash: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      if (!(await repo.untrashDesign(deps.db, user.id, parseId(params.id)))) throw notFound();
      return new Response(null, { status: 204 });
    }),

    deleteForGood: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      if (!storage) throw notFound();
      if (!(await deleteTrashedDesign({ ...ctx, storage }, user.id, parseId(params.id)))) throw notFound();
      return new Response(null, { status: 204 });
    }),

    /** Deletes a batch and says whether more are left, so one request stays short however full Trash is. */
    emptyTrash: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user }) => {
      if (!storage) throw notFound();
      // `before` is exclusive; a design put in Trash this very millisecond still counts.
      return Response.json(await purgeTrash({ ...ctx, storage }, { ownerId: user.id, before: new Date(deps.now().getTime() + 1), limit: EMPTY_TRASH_BATCH }));
    }),

    // The editor renders a small preview after saving and points the design at it, for design lists.
    setThumbnail: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ req, user, params }) => {
      if (!storage) throw notFound();
      const { assetId } = await readJson(req, ThumbnailBody);
      await setDesignThumbnail({ ...ctx, storage }, user.id, parseId(params.id), assetId);
      return new Response(null, { status: 204 });
    }),

    duplicate: endpoint(deps, { auth: "user", rateLimit: createLimit }, async ({ user, params }) => {
      return Response.json(toDesignJson(await service.duplicateDesign(ctx, user.id, parseId(params.id))), { status: 201 });
    }),
  };
}
