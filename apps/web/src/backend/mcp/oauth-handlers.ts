import { z } from "zod";
import type { Deps } from "../deps";
import { endpoint } from "../http/endpoint";
import { clientIp, rateLimitSubject } from "../http/client-ip";
import { HttpError } from "../http/problem";
import { consume } from "../rate-limit/limiter";
import { RATE_LIMITS } from "../rate-limit/rules";
import { createToken, type Scope } from "./tokens";
import {
  exchangeCode,
  findClient,
  isAllowedRedirect,
  isValidChallenge,
  issueCode,
  OAuthError,
  publicClient,
  registerClient,
} from "./oauth";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
};
const PUBLIC = { ...CORS, "cache-control": "public, max-age=3600" };
const NO_STORE = { ...CORS, "cache-control": "no-store" };
const BODY_LIMIT = 16 * 1024;
const SCOPES = ["read", "write"] as const;

const RegisterBody = z
  .object({
    client_name: z.string().trim().min(1).max(100),
    redirect_uris: z.array(z.string().max(500)).min(1).max(5),
  })
  .loose();

const AuthorizeBody = z
  .object({
    client_id: z.string().max(100),
    redirect_uri: z.string().max(500),
    code_challenge: z.string().max(200),
    code_challenge_method: z.literal("S256"),
    state: z.string().max(500).optional(),
    access: z.enum(["read", "write"]),
    decision: z.enum(["allow", "deny"]),
  })
  .strict();

/** The JSON a token or registration request gets when it fails. */
const oauthFailure = (code: string, description: string, status = 400) =>
  Response.json({ error: code, error_description: description }, { status, headers: NO_STORE });

/** Reads a token request sent as a form (the spec's format) or as JSON. */
async function readParams(req: Request): Promise<Record<string, string>> {
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > BODY_LIMIT) throw new OAuthError("invalid_request", "The request is too large.");
  if ((req.headers.get("content-type") ?? "").includes("application/json")) {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object") throw new OAuthError("invalid_request", "Send the parameters as a JSON object.");
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === "string"));
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export function oauthHandlers(deps: Deps) {
  const origin = deps.config.appOrigin;
  const authorize = endpoint(deps, { auth: "user", rateLimit: { name: "userWrite", rule: RATE_LIMITS.userWrite, by: "user" } }, async ({ req, user }) => {
    const body = AuthorizeBody.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(422, "Unprocessable Content", "The request to connect is incomplete or invalid.");
    const client = await findClient(deps.db, body.data.client_id);
    if (!client) throw new HttpError(400, "Bad Request", "This assistant isn't registered with VASH.");
    if (!client.redirectUris.includes(body.data.redirect_uri)) throw new HttpError(400, "Bad Request", "The return address doesn't match the one the assistant registered.");
    const back = new URL(body.data.redirect_uri);
    if (body.data.state !== undefined) back.searchParams.set("state", body.data.state);
    if (body.data.decision === "deny") {
      back.searchParams.set("error", "access_denied");
      return Response.json({ redirect: back.toString() }, { headers: { "cache-control": "no-store" } });
    }
    if (!isValidChallenge(body.data.code_challenge)) throw new HttpError(400, "Bad Request", "The code challenge is malformed.");
    const scopes: Scope[] = body.data.access === "write" ? ["read", "write"] : ["read"];
    const code = await issueCode(
      deps.db,
      { clientId: client.clientId, userId: user.id, redirectUri: body.data.redirect_uri, codeChallenge: body.data.code_challenge, scopes },
      deps.now(),
    );
    back.searchParams.set("code", code);
    return Response.json({ redirect: back.toString() }, { headers: { "cache-control": "no-store" } });
  });

  return {
    /** Points a client at the authorization server. Also served under the protected resource's path. */
    protectedResource: async (): Promise<Response> =>
      Response.json(
        {
          resource: `${origin}/api/mcp`,
          authorization_servers: [origin],
          bearer_methods_supported: ["header"],
          scopes_supported: [...SCOPES],
          resource_name: "VASH",
        },
        { headers: PUBLIC },
      ),

    authorizationServer: async (): Promise<Response> =>
      Response.json(
        {
          issuer: origin,
          authorization_endpoint: `${origin}/oauth/authorize`,
          token_endpoint: `${origin}/api/oauth/token`,
          registration_endpoint: `${origin}/api/oauth/register`,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["none"],
          scopes_supported: [...SCOPES],
        },
        { headers: PUBLIC },
      ),

    register: async (req: Request): Promise<Response> => {
      const key = `oauthRegister:${rateLimitSubject(clientIp(req, deps.config.trustProxy))}`;
      const verdict = await consume(deps.db, key, RATE_LIMITS.oauthRegister, deps.now());
      if (!verdict.allowed) return oauthFailure("temporarily_unavailable", "Too many registrations from this address. Try again later.", 429);
      const parsed = RegisterBody.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return oauthFailure("invalid_client_metadata", "Send a client_name and up to five redirect_uris.");
      const bad = parsed.data.redirect_uris.find((u) => !isAllowedRedirect(u));
      if (bad !== undefined) return oauthFailure("invalid_redirect_uri", "Redirect addresses must use https, or http on this machine, with no fragment.");
      const row = await registerClient(deps.db, { clientName: parsed.data.client_name, redirectUris: parsed.data.redirect_uris }, deps.now());
      return Response.json(
        {
          client_id: row.clientId,
          client_id_issued_at: Math.floor(row.createdAt.getTime() / 1000),
          client_name: row.clientName,
          redirect_uris: row.redirectUris,
          grant_types: ["authorization_code"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        },
        { status: 201, headers: NO_STORE },
      );
    },

    /** The consent page reads a client's name and return addresses before showing them to the user. */
    client: async (req: Request): Promise<Response> => {
      const id = new URL(req.url).searchParams.get("client_id") ?? "";
      const row = id ? await findClient(deps.db, id) : undefined;
      if (!row) return oauthFailure("invalid_client", "This assistant isn't registered with VASH.", 404);
      return Response.json(publicClient(row), { headers: { "cache-control": "no-store" } });
    },

    authorize,

    token: async (req: Request): Promise<Response> => {
      const key = `oauthToken:${rateLimitSubject(clientIp(req, deps.config.trustProxy))}`;
      const verdict = await consume(deps.db, key, RATE_LIMITS.oauthToken, deps.now());
      if (!verdict.allowed) return oauthFailure("temporarily_unavailable", "Too many requests. Try again shortly.", 429);
      try {
        const params = await readParams(req);
        if (params.grant_type !== "authorization_code") return oauthFailure("unsupported_grant_type", "Only the authorization_code grant is supported.");
        const now = deps.now();
        const grant = await exchangeCode(
          deps.db,
          { code: params.code ?? "", clientId: params.client_id ?? "", redirectUri: params.redirect_uri ?? "", codeVerifier: params.code_verifier ?? "" },
          now,
        );
        const name = `${grant.clientName} (connected)`.slice(0, 60);
        const { row, token } = await createToken(deps.db, grant.userId, { name, scopes: grant.scopes }, now);
        return Response.json(
          {
            access_token: token,
            token_type: "Bearer",
            expires_in: Math.max(0, Math.floor((row.expiresAt.getTime() - now.getTime()) / 1000)),
            scope: grant.scopes.join(" "),
          },
          { headers: NO_STORE },
        );
      } catch (err) {
        if (err instanceof OAuthError) return oauthFailure(err.code, err.message);
        if (err instanceof HttpError && err.status === 409) return oauthFailure("access_denied", err.detail);
        if (err instanceof SyntaxError) return oauthFailure("invalid_request", "The request body isn't valid.");
        throw err;
      }
    },

    /** Browsers and clients that check CORS first ask with OPTIONS. */
    preflight: async (): Promise<Response> => new Response(null, { status: 204, headers: CORS }),
  };
}

/** The `WWW-Authenticate` header that sends a client to the protected resource's metadata. */
export const bearerChallenge = (origin: string) =>
  `Bearer realm="vash", resource_metadata="${origin}/.well-known/oauth-protected-resource"`;
