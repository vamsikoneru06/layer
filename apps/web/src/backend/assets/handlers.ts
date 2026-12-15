import { LIMITS } from "@vash/schema";
import { z } from "zod";
import { hasAdminAccess } from "../auth/two-factor";
import type { Deps } from "../deps";
import { readJson, readQuery } from "../http/body";
import { decodeCursor, pageQuery, toPage } from "../http/cursor";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { HttpError, notFound } from "../http/problem";
import { RATE_LIMITS } from "../rate-limit/rules";
import type { ObjectStorage } from "../storage/types";
import { getOwnedAsset, listReadyAssets } from "./repository";
import * as service from "./service";

const UploadBody = z.discriminatedUnion("kind", [
  z
    .object({
      id: z.uuid().optional(),
      kind: z.enum(["photo", "thumbnail", "sticker"]),
      mime: z.enum(service.UPLOAD_MIMES),
      bytes: z.number().int().min(1).max(service.UPLOAD_LIMITS.maxBytes),
    })
    .strict(),
  z
    .object({
      id: z.uuid().optional(),
      kind: z.literal("video"),
      mime: z.enum(service.VIDEO_MIMES),
      bytes: z.number().int().min(1).max(service.VIDEO_LIMITS.maxBytes),
    })
    .strict(),
  z
    .object({
      kind: z.literal("audio"),
      mime: z.enum(service.AUDIO_MIMES),
      bytes: z.number().int().min(1).max(service.AUDIO_LIMITS.maxBytes),
      // Control characters are dropped and the name cut to length rather than refused: it is only a label.
      name: z
        .string()
        .transform((n) =>
          Array.from(n)
            .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
            .join("")
            .trim()
            .slice(0, service.AUDIO_LIMITS.nameChars),
        )
        .optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("font"),
      mime: z.enum(service.FONT_MIMES),
      bytes: z.number().int().min(1).max(service.FONT_LIMITS.maxBytes),
      name: z
        .string()
        .transform((n) =>
          Array.from(n)
            .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
            .join("")
            .trim()
            .slice(0, service.FONT_LIMITS.nameChars),
        )
        .optional(),
    })
    .strict(),
]);

const Dimension = z.number().int().min(1).max(service.UPLOAD_LIMITS.maxDimension);
// A sound file has no picture, so it completes with an empty body.
const CompleteBody = z.union([z.object({ width: Dimension, height: Dimension }).strict(), z.object({}).strict()]);
const ListQuery = pageQuery.extend({ kind: z.enum(["photo", "thumbnail", "sticker", "video", "audio", "font"]).optional() });
const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;
const ResolveBody = z.object({ ids: z.array(z.uuid()).min(1).max(LIMITS.assets) }).strict();

export function assetHandlers(deps: Deps, storage: ObjectStorage | null) {
  const ctx = (): service.AssetContext => {
    if (!storage) throw new HttpError(503, "Service Unavailable", "Photo storage isn't configured on this server.");
    return { db: deps.db, now: deps.now, storage };
  };
  return {
    requestUpload: endpoint(deps, { auth: "user", rateLimit: { name: "uploadUrl", rule: RATE_LIMITS.uploadUrl, by: "user" } }, async ({ req, user }) => {
      const c = ctx();
      const body = await readJson(req, UploadBody);
      const { asset, upload, created } = await service.requestUpload(c, user.id, body);
      return Response.json({ asset: service.toAssetJson(asset), upload }, { status: created ? 201 : 200 });
    }),

    complete: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ req, user, params }) => {
      const c = ctx();
      const id = parseId(params.id);
      const body = await readJson(req, CompleteBody);
      return Response.json(service.toAssetJson(await service.completeUpload(c, user.id, id, "width" in body ? { width: body.width, height: body.height } : null)));
    }),

    list: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ req, user }) => {
      const q = readQuery(req, ListQuery);
      const rows = await listReadyAssets(deps.db, user.id, { kind: q.kind, cursor: q.cursor ? decodeCursor(q.cursor) : undefined, limit: q.limit });
      return Response.json(toPage(rows, q.limit, (r) => ({ at: r.createdAt.toISOString(), id: r.id }), service.toAssetJson));
    }),

    // Works without storage too: bundled sample photos resolve to the site's own files.
    resolve: endpoint(deps, { auth: "optional", rateLimit: { name: "assetResolve", rule: RATE_LIMITS.publicRead, by: "user" } }, async ({ req, user }) => {
      const body = await readJson(req, ResolveBody);
      const ids = body.ids.map((id) => id.toLowerCase());
      return Response.json({ assets: await service.resolveAssets({ db: deps.db, now: deps.now, storage }, user?.id ?? null, ids, { admin: user ? hasAdminAccess(user, deps.now()) : false }) });
    }),

    remove: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      const c = ctx();
      const asset = await getOwnedAsset(deps.db, user.id, parseId(params.id));
      if (!asset) throw notFound();
      await service.removeAsset(c, user.id, asset);
      return new Response(null, { status: 204 });
    }),
  };
}
