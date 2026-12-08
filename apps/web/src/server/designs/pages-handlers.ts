import { LIMITS } from "@vash/schema";
import { z } from "zod";
import type { Deps } from "../deps";
import { readJson } from "../http/body";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { RATE_LIMITS } from "../rate-limit/rules";
import { editAccess } from "./access";
import * as service from "./pages";

const DOC_BODY_LIMIT = LIMITS.docBytes + 16 * 1024;

const CreateBody = z.object({ doc: z.unknown().optional() }).strict();
const SaveBody = z.object({ doc: z.unknown(), version: z.number().int().positive(), checkpoint: z.boolean().optional() }).strict();
const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;
const saveLimit = { name: "designSave", rule: RATE_LIMITS.designSave, by: "user" } as const;

/** "main" (the design's first page) or a page id. Anything else can't match a row, so it's a 404. */
const pageParam = (value: string | undefined): string => (value === service.MAIN_PAGE ? service.MAIN_PAGE : parseId(value));

export function designPageHandlers(deps: Deps) {
  const ctx = { db: deps.db, now: deps.now };
  /** Owner and editors alike work on pages; services filter by the design's real owner. */
  const asEditor = async (userId: string, designId: string) => {
    const { ownerId } = await editAccess(deps.db, userId, designId);
    return { ownerId, ctx: { ...ctx, actorId: userId } };
  };
  return {
    list: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      return Response.json(await service.listPages(a.ctx, a.ownerId, id));
    }),

    create: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ req, user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      const body = await readJson(req, CreateBody, DOC_BODY_LIMIT);
      return Response.json(await service.createPage(a.ctx, a.ownerId, id, body), { status: 201 });
    }),

    get: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      return Response.json(await service.getPage(a.ctx, a.ownerId, id, pageParam(params.pageId)));
    }),

    save: endpoint(deps, { auth: "user", rateLimit: saveLimit }, async ({ req, user, params }) => {
      const designId = parseId(params.id);
      const pageId = pageParam(params.pageId);
      const a = await asEditor(user.id, designId);
      const body = await readJson(req, SaveBody, DOC_BODY_LIMIT);
      return Response.json(await service.savePage(a.ctx, a.ownerId, designId, pageId, body));
    }),

    remove: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      const id = parseId(params.id);
      const a = await asEditor(user.id, id);
      await service.deletePage(a.ctx, a.ownerId, id, pageParam(params.pageId));
      return new Response(null, { status: 204 });
    }),
  };
}
