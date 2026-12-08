import { z } from "zod";
import type { Deps } from "../deps";
import { editAccess, ownerAccess } from "../designs/access";
import { MAIN_PAGE } from "../designs/pages";
import { readQuery } from "../http/body";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { forbidden, notFound } from "../http/problem";
import { RATE_LIMITS } from "../rate-limit/rules";
import type { ObjectStorage } from "../storage/types";
import { listActiveInvites, listSharedWithUser, removeMember, revokeInvite } from "./repository";
import * as service from "./service";

const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;

/** Better Auth ids are URL-safe random strings; anything else can't match a member. */
const USER_ID = /^[A-Za-z0-9_-]{1,128}$/;
const parseUserId = (value: string | undefined): string => {
  if (value === undefined || !USER_ID.test(value)) throw notFound();
  return value;
};

const LiveQuery = z.object({ page: z.string().max(64) }).strict();
const SHARED_LIST_LIMIT = 100;

export function collabHandlers(deps: Deps, storage: ObjectStorage | null) {
  const ctx = { db: deps.db, now: deps.now };
  return {
    createInvite: endpoint(deps, { auth: "user", rateLimit: { name: "shareCreate", rule: RATE_LIMITS.shareCreate, by: "user" } }, async ({ user, params }) => {
      const designId = parseId(params.id);
      await ownerAccess(deps.db, user.id, designId);
      const { invite, token } = await service.createInvite(ctx, user.id, designId);
      return Response.json({ id: invite.id, url: `${deps.config.appOrigin}/invite/${token}`, createdAt: invite.createdAt.toISOString() }, { status: 201 });
    }),

    listInvites: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const designId = parseId(params.id);
      await ownerAccess(deps.db, user.id, designId);
      const rows = await listActiveInvites(deps.db, designId);
      return Response.json({ items: rows.map((r) => ({ id: r.id, createdAt: r.createdAt.toISOString() })) });
    }),

    revokeInvite: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      const designId = parseId(params.id);
      await ownerAccess(deps.db, user.id, designId);
      if (!(await revokeInvite(deps.db, user.id, designId, parseId(params.inviteId), deps.now()))) throw notFound();
      return new Response(null, { status: 204 });
    }),

    previewInvite: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      return Response.json(await service.previewInvite(ctx, user.id, params.token ?? ""));
    }),

    acceptInvite: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      return Response.json(await service.acceptInvite(ctx, user.id, params.token ?? ""));
    }),

    listMembers: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const designId = parseId(params.id);
      const { ownerId } = await editAccess(deps.db, user.id, designId);
      const people = await service.listPeople(ctx, ownerId, designId);
      return Response.json({ items: people.map((p) => ({ ...p, you: p.userId === user.id })) });
    }),

    /** The owner removes any editor; an editor can only remove themselves (leave). */
    removeMember: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      const designId = parseId(params.id);
      const memberId = parseUserId(params.userId);
      const { role } = await editAccess(deps.db, user.id, designId);
      if (role === "editor" && memberId !== user.id) throw forbidden("Only the design's owner can remove other editors.");
      if (!(await removeMember(deps.db, designId, memberId))) throw notFound();
      return new Response(null, { status: 204 });
    }),

    live: endpoint(deps, { auth: "user", rateLimit: { name: "designLive", rule: RATE_LIMITS.designLive, by: "user" } }, async ({ req, user, params }) => {
      const designId = parseId(params.id);
      const q = readQuery(req, LiveQuery);
      const pageId = q.page === MAIN_PAGE ? MAIN_PAGE : parseId(q.page);
      const { ownerId } = await editAccess(deps.db, user.id, designId);
      return Response.json(await service.live(ctx, user.id, ownerId, designId, pageId));
    }),

    assets: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      const designId = parseId(params.id);
      const { ownerId } = await editAccess(deps.db, user.id, designId);
      const ids = await service.designAssetIds(deps.db, ownerId, designId);
      return Response.json({ assets: await service.resolveDesignAssets({ ...ctx, storage }, user.id, ownerId, designId, ids) });
    }),

    sharedWithMe: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user }) => {
      const rows = await listSharedWithUser(deps.db, user.id, SHARED_LIST_LIMIT);
      return Response.json({ items: rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })) });
    }),
  };
}
