import { z } from "zod";
import type { Deps } from "../deps";
import { readJson } from "../http/body";
import { endpoint } from "../http/endpoint";
import { parseId } from "../http/ids";
import { RATE_LIMITS } from "../rate-limit/rules";
import { createToken, listTokens, revokeToken, type Scope, type TokenRow } from "./tokens";

const CreateBody = z.object({ name: z.string().trim().min(1).max(60), access: z.enum(["read", "write"]) }).strict();
const readLimit = { name: "userRead", rule: RATE_LIMITS.userRead, by: "user" } as const;
const writeLimit = { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } as const;
const createLimit = { name: "mcpTokenCreate", rule: RATE_LIMITS.mcpTokenCreate, by: "user" } as const;

/** Never includes the token itself: that is returned once, by create. */
const toJson = (t: TokenRow) => ({
  id: t.id,
  name: t.name,
  prefix: t.prefix,
  access: t.scopes.includes("write") ? "write" : "read",
  scopes: t.scopes as Scope[],
  createdAt: t.createdAt.toISOString(),
  /** A connection lasts as long as it can be renewed, not the hour an OAuth access token lasts. */
  expiresAt: (t.refreshExpiresAt ?? t.expiresAt).toISOString(),
  lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
});

export function tokenHandlers(deps: Deps) {
  return {
    list: endpoint(deps, { auth: "user", rateLimit: readLimit }, async ({ user }) => {
      return Response.json((await listTokens(deps.db, user.id)).map(toJson));
    }),

    create: endpoint(deps, { auth: "user", rateLimit: createLimit }, async ({ req, user }) => {
      const body = await readJson(req, CreateBody);
      const scopes: Scope[] = body.access === "write" ? ["read", "write"] : ["read"];
      const { row, token } = await createToken(deps.db, user.id, { name: body.name, scopes }, deps.now());
      return Response.json({ ...toJson(row), token }, { status: 201 });
    }),

    revoke: endpoint(deps, { auth: "user", rateLimit: writeLimit }, async ({ user, params }) => {
      await revokeToken(deps.db, user.id, parseId(params.id), deps.now());
      return new Response(null, { status: 204 });
    }),
  };
}
