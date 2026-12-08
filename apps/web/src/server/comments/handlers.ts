import { z } from "zod";
import type { Deps } from "../deps";
import { readJson } from "../http/body";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { RATE_LIMITS } from "../rate-limit/rules";
import { listOwnerComments, listShareComments, postCommentOnShare, removeOwnerComment, reportShareComment, restoreOwnerComment } from "./service";

/** A name plus a 500-character comment is well under this; the cap only bounds what gets read. */
const BODY_BYTES = 8 * 1024;
const CreateBody = z.object({ name: z.string(), body: z.string() }).strict();

const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;
const postLimit = { name: "commentPost", rule: RATE_LIMITS.commentPost, by: "ip" } as const;
const pollLimit = { name: "commentRead", rule: RATE_LIMITS.commentRead, by: "ip" } as const;
const reportLimit = { name: "commentReport", rule: RATE_LIMITS.commentReport, by: "ip" } as const;

/** Public routes (a share link) and owner routes (signed in) for comments on a shared design. */
export function commentHandlers(deps: Deps) {
  const ctx = { db: deps.db, now: deps.now };
  return {
    publicCreate: endpoint(deps, { auth: "none", rateLimit: postLimit }, async ({ req, params }) => {
      const body = await readJson(req, CreateBody, BODY_BYTES);
      return Response.json(await postCommentOnShare(ctx, params.token ?? "", body), { status: 201 });
    }),

    publicList: endpoint(deps, { auth: "none", rateLimit: pollLimit }, async ({ params }) => {
      return Response.json(await listShareComments(deps.db, params.token ?? ""));
    }),

    publicReport: endpoint(deps, { auth: "none", rateLimit: reportLimit }, async ({ params }) => {
      await reportShareComment(ctx, params.token ?? "", parseId(params.commentId));
      return new Response(null, { status: 204 });
    }),

    ownerList: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user, params }) => {
      return Response.json(await listOwnerComments(deps.db, user.id, parseId(params.id)));
    }),

    ownerDelete: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      await removeOwnerComment(deps.db, user.id, parseId(params.id), parseId(params.commentId));
      return new Response(null, { status: 204 });
    }),

    ownerRestore: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      await restoreOwnerComment(deps.db, user.id, parseId(params.id), parseId(params.commentId));
      return new Response(null, { status: 204 });
    }),
  };
}
