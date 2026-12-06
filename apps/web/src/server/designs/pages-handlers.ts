import { LIMITS } from "@vash/schema";
import { z } from "zod";
import type { Deps } from "../deps";
import { readJson } from "../http/body";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { RATE_LIMITS } from "../rate-limit/rules";
import * as service from "./pages";

const DOC_BODY_LIMIT = LIMITS.docBytes + 16 * 1024;

const CreateBody = z.object({ doc: z.unknown().optional() }).strict();
const SaveBody = z.object({ doc: z.unknown(), version: z.number().int().positive() }).strict();
const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;
const saveLimit = { name: "designSave", rule: RATE_LIMITS.designSave, by: "user" } as const;

/** "main" (the design's first page) or a page id. Anything else can't match a row, so it's a 404. */
const pageParam = (value: string | undefined): string => (value === service.MAIN_PAGE ? service.MAIN_PAGE : parseId(value));

export function designPageHandlers(deps: Deps) {
  const ctx = { db: deps.db, now: deps.now };
  return {
    list: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      return Response.json(await service.listPages(ctx, user.id, parseId(params.id)));
    }),

    create: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ req, user, params }) => {
      const body = await readJson(req, CreateBody, DOC_BODY_LIMIT);
      return Response.json(await service.createPage(ctx, user.id, parseId(params.id), body), { status: 201 });
    }),

    get: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      return Response.json(await service.getPage(ctx, user.id, parseId(params.id), pageParam(params.pageId)));
    }),

    save: endpoint(deps, { auth: "user", rateLimit: saveLimit }, async ({ req, user, params }) => {
      const designId = parseId(params.id);
      const pageId = pageParam(params.pageId);
      const body = await readJson(req, SaveBody, DOC_BODY_LIMIT);
      return Response.json(await service.savePage(ctx, user.id, designId, pageId, body));
    }),

    remove: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      await service.deletePage(ctx, user.id, parseId(params.id), pageParam(params.pageId));
      return new Response(null, { status: 204 });
    }),
  };
}
