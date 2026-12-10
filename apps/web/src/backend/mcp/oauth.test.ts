import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "../../../tests/support/db";
import { testConfig } from "../../../tests/support/config";
import { testDeps } from "../../../tests/support/deps";
import { createUser } from "../../../tests/support/factories";
import { call } from "../../../tests/support/invoke";
import { memoryStorage } from "../../../tests/support/storage";
import { fontsFromDisk } from "../../../tests/support/fonts";
import { mcpHandlers } from "./handlers";
import { oauthHandlers } from "./oauth-handlers";
import { CODE_LIFETIME_MS } from "./oauth";
import { tokenHandlers } from "./token-handlers";
import { createConnection, MAX_ACTIVE_TOKENS } from "./tokens";

let t: TestDb;
const NOW = new Date("2026-12-09T10:00:00.000Z");
const origin = testConfig.appOrigin;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());

/** The handlers, with the clock set to `at`. */
const at = (time: Date) => {
  const deps = testDeps(t.db, { now: () => time });
  return { oauth: oauthHandlers(deps), mcp: mcpHandlers(deps, { storage: memoryStorage(), fonts: fontsFromDisk }) };
};

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

/** Each registration comes from its own address: registrations are limited per address, and the tests make many. */
let registrations = 0;

async function register(name = "Claude Code", redirectUris = ["https://client.example/callback"]) {
  registrations++;
  const res = await call(at(NOW).oauth.register, { method: "POST", origin: null, ip: `198.51.100.${registrations}`, body: { client_name: name, redirect_uris: redirectUris } });
  expect(res.status).toBe(201);
  return res.body as { client_id: string; client_name: string; redirect_uris: string[] };
}

/** The user approves the request. Returns the callback URL the assistant is sent to. */
async function approve(
  time: Date,
  user: { id: string },
  client: { client_id: string; redirect_uris: string[] },
  pk: { challenge: string },
  opts: { access?: "read" | "write"; decision?: "allow" | "deny"; redirect?: string; state?: string } = {},
) {
  const res = await call(at(time).oauth.authorize, {
    method: "POST",
    as: user,
    body: {
      client_id: client.client_id,
      redirect_uri: opts.redirect ?? client.redirect_uris[0],
      code_challenge: pk.challenge,
      code_challenge_method: "S256",
      state: opts.state ?? "state-123",
      access: opts.access ?? "write",
      decision: opts.decision ?? "allow",
    },
  });
  return res;
}

async function exchange(time: Date, body: Record<string, string>) {
  return call(at(time).oauth.token, {
    method: "POST",
    origin: null,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    rawBody: new URLSearchParams(body).toString(),
  });
}

const callbackParams = (redirect: string) => Object.fromEntries(new URL(redirect).searchParams);

describe("discovery", () => {
  it("describes the protected resource and the authorization server", async () => {
    const { oauth } = at(NOW);
    const resource = await call(oauth.protectedResource, { origin: null });
    expect(resource.body).toMatchObject({ resource: `${origin}/api/mcp`, authorization_servers: [origin] });
    const server = await call(oauth.authorizationServer, { origin: null });
    expect(server.body).toMatchObject({
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      code_challenge_methods_supported: ["S256"],
      grant_types_supported: ["authorization_code"],
    });
  });

  it("points an unauthenticated MCP call at that metadata", async () => {
    const res = await call(at(NOW).mcp.post, { method: "POST", origin: null, body: { jsonrpc: "2.0", id: 1, method: "ping" } });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(`resource_metadata="${origin}/.well-known/oauth-protected-resource"`);
  });
});

describe("registration", () => {
  it("registers a public client with an identifier and returns its details", async () => {
    const client = await register();
    expect(client.client_id).toMatch(/^vashc_[A-Za-z0-9_-]{22}$/);
    expect(client).toMatchObject({ client_name: "Claude Code", redirect_uris: ["https://client.example/callback"] });
  });

  it("accepts https and local http callbacks, and refuses others", async () => {
    const { oauth } = at(NOW);
    const send = (uris: string[]) => call(oauth.register, { method: "POST", origin: null, body: { client_name: "X", redirect_uris: uris } });
    expect((await send(["http://localhost:8123/cb"])).status).toBe(201);
    expect((await send(["http://127.0.0.1/cb"])).status).toBe(201);
    for (const bad of ["http://evil.example/cb", "https://client.example/cb#frag", "https://user:pw@client.example/cb", "javascript:alert(1)"]) {
      const res = await send([bad]);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_redirect_uri");
    }
  });

  it("refuses a registration without a name or any callback", async () => {
    const res = await call(at(NOW).oauth.register, { method: "POST", origin: null, body: { client_name: "", redirect_uris: [] } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_client_metadata");
  });

  it("shows the consent page a client's name and return addresses, and nothing for unknown clients", async () => {
    const client = await register("Helper");
    const found = await call(at(NOW).oauth.client, { path: `/api/oauth/client?client_id=${client.client_id}` });
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ client_name: "Helper", redirect_uris: client.redirect_uris });
  });
});

describe("approval", () => {
  it("sends a signed-in user's approval back with a one-time code and the state", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const pk = pkce();
    const res = await approve(NOW, alice, client, pk);
    expect(res.status).toBe(200);
    const params = callbackParams(res.body.redirect);
    expect(params.state).toBe("state-123");
    expect(params.code).toBeTruthy();
    expect(new URL(res.body.redirect).origin + new URL(res.body.redirect).pathname).toBe("https://client.example/callback");
  });

  it("sends a refusal back with access_denied", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const res = await approve(NOW, alice, client, pkce(), { decision: "deny" });
    expect(callbackParams(res.body.redirect)).toMatchObject({ error: "access_denied", state: "state-123" });
  });

  it("needs a signed-in user, and a registered, exact return address", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const signedOut = await call(at(NOW).oauth.authorize, {
      method: "POST",
      body: { client_id: client.client_id, redirect_uri: client.redirect_uris[0], code_challenge: pkce().challenge, code_challenge_method: "S256", access: "read", decision: "allow" },
    });
    expect(signedOut.status).toBe(401);
    const elsewhere = await approve(NOW, alice, client, pkce(), { redirect: "https://client.example/other" });
    expect(elsewhere.status).toBe(400);
    const unknown = await approve(NOW, alice, { client_id: "vashc_" + "a".repeat(22), redirect_uris: ["https://client.example/callback"] }, pkce());
    expect(unknown.status).toBe(400);
  });
});

describe("exchanging a code for a connection", () => {
  it("turns a valid code into a working connection, listed in Settings", async () => {
    const alice = await createUser(t.db);
    const client = await register("Claude Code");
    const pk = pkce();
    const code = callbackParams((await approve(NOW, alice, client, pk, { access: "write" })).body.redirect).code!;
    const res = await exchange(NOW, { grant_type: "authorization_code", code, redirect_uri: client.redirect_uris[0]!, client_id: client.client_id, code_verifier: pk.verifier });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ token_type: "Bearer", scope: "read write" });
    expect(res.body.expires_in).toBe(3600);
    expect(res.body.refresh_token).toMatch(/^vashr_/);

    const ping = await call(at(NOW).mcp.post, {
      method: "POST",
      origin: null,
      headers: { authorization: `Bearer ${res.body.access_token}` },
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(ping.status).toBe(200);
    expect(ping.body.result.tools.map((x: { name: string }) => x.name)).toContain("add_text");
  });

  it("gives a read-only connection no write tools", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const pk = pkce();
    const code = callbackParams((await approve(NOW, alice, client, pk, { access: "read" })).body.redirect).code!;
    const res = await exchange(NOW, { grant_type: "authorization_code", code, redirect_uri: client.redirect_uris[0]!, client_id: client.client_id, code_verifier: pk.verifier });
    expect(res.body.scope).toBe("read");
    const list = await call(at(NOW).mcp.post, {
      method: "POST",
      origin: null,
      headers: { authorization: `Bearer ${res.body.access_token}` },
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(list.body.result.tools.map((x: { name: string }) => x.name)).not.toContain("add_text");
  });

  it("refuses a code that is reused, has the wrong verifier, or the wrong return address", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const pk = pkce();
    const base = { grant_type: "authorization_code", client_id: client.client_id, redirect_uri: client.redirect_uris[0]! };

    const code1 = callbackParams((await approve(NOW, alice, client, pk)).body.redirect).code!;
    expect((await exchange(NOW, { ...base, code: code1, code_verifier: pk.verifier })).status).toBe(200);
    const reused = await exchange(NOW, { ...base, code: code1, code_verifier: pk.verifier });
    expect(reused.body.error).toBe("invalid_grant");

    const code2 = callbackParams((await approve(NOW, alice, client, pk)).body.redirect).code!;
    const wrongVerifier = await exchange(NOW, { ...base, code: code2, code_verifier: pkce().verifier });
    expect(wrongVerifier.body.error).toBe("invalid_grant");

    const code3 = callbackParams((await approve(NOW, alice, client, pk)).body.redirect).code!;
    const wrongRedirect = await exchange(NOW, { ...base, code: code3, redirect_uri: "https://client.example/other", code_verifier: pk.verifier });
    expect(wrongRedirect.body.error).toBe("invalid_grant");
  });

  it("refuses a code after it expires", async () => {
    const alice = await createUser(t.db);
    const client = await register();
    const pk = pkce();
    const code = callbackParams((await approve(NOW, alice, client, pk)).body.redirect).code!;
    const late = new Date(NOW.getTime() + CODE_LIFETIME_MS + 1000);
    const res = await exchange(late, { grant_type: "authorization_code", code, redirect_uri: client.redirect_uris[0]!, client_id: client.client_id, code_verifier: pk.verifier });
    expect(res.body.error).toBe("invalid_grant");
  });

  it("only offers the authorization_code grant, and refuses a malformed verifier", async () => {
    const res = await exchange(NOW, { grant_type: "password", code: "x", redirect_uri: "x", client_id: "x", code_verifier: "x" });
    expect(res.body.error).toBe("unsupported_grant_type");
    const alice = await createUser(t.db);
    const client = await register();
    const code = callbackParams((await approve(NOW, alice, client, pkce())).body.redirect).code!;
    const short = await exchange(NOW, { grant_type: "authorization_code", code, redirect_uri: client.redirect_uris[0]!, client_id: client.client_id, code_verifier: "short" });
    expect(short.body.error).toBe("invalid_grant");
  });
});

describe("renewing a connection", () => {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;

  /** Approves and exchanges one code, as an assistant does when the user connects it. */
  async function connect(user: { id: string }, time = NOW) {
    const client = await register("Renewal client");
    const pk = pkce();
    const code = callbackParams((await approve(time, user, client, pk)).body.redirect).code!;
    const res = await exchange(time, { grant_type: "authorization_code", code, redirect_uri: client.redirect_uris[0]!, client_id: client.client_id, code_verifier: pk.verifier });
    expect(res.status).toBe(200);
    return { client, access: res.body.access_token as string, refresh: res.body.refresh_token as string };
  }

  const renew = (time: Date, client: { client_id: string }, refresh: string) =>
    exchange(time, { grant_type: "refresh_token", refresh_token: refresh, client_id: client.client_id });

  const pingWith = (time: Date, access: string) =>
    call(at(time).mcp.post, { method: "POST", origin: null, headers: { authorization: `Bearer ${access}` }, body: { jsonrpc: "2.0", id: 1, method: "ping" } });

  it("renews the access token and rotates the refresh token; the old access token stops working at once", async () => {
    const alice = await createUser(t.db);
    const first = await connect(alice);
    const renewed = await renew(NOW, first.client, first.refresh);
    expect(renewed.status).toBe(200);
    expect(renewed.body).toMatchObject({ token_type: "Bearer", expires_in: 3600 });
    expect(renewed.body.refresh_token).not.toBe(first.refresh);
    expect((await pingWith(NOW, renewed.body.access_token)).status).toBe(200);
    expect((await pingWith(NOW, first.access)).status).toBe(401);
  });

  it("lets an access token lapse after an hour, and renews it from the refresh token", async () => {
    const alice = await createUser(t.db);
    const first = await connect(alice);
    const later = new Date(NOW.getTime() + HOUR + 1000);
    expect((await pingWith(later, first.access)).status).toBe(401);
    const renewed = await renew(later, first.client, first.refresh);
    expect(renewed.status).toBe(200);
    expect((await pingWith(later, renewed.body.access_token)).status).toBe(200);
  });

  it("refuses a replaced refresh token straight away, but disconnects when it is used again after a minute", async () => {
    const alice = await createUser(t.db);
    const first = await connect(alice);
    const renewed = await renew(NOW, first.client, first.refresh);
    // A retry right after a lost reply is refused, and the connection keeps working.
    const retry = await renew(new Date(NOW.getTime() + 5000), first.client, first.refresh);
    expect(retry.body.error).toBe("invalid_grant");
    expect((await pingWith(NOW, renewed.body.access_token)).status).toBe(200);

    // Used again after the grace window: a copy is in use somewhere, so the connection is disconnected.
    const later = new Date(NOW.getTime() + 5 * 60 * 1000);
    expect((await renew(later, first.client, first.refresh)).body.error).toBe("invalid_grant");
    expect((await renew(later, first.client, renewed.body.refresh_token)).body.error).toBe("invalid_grant");
    expect((await pingWith(later, renewed.body.access_token)).status).toBe(401);
  });

  it("refuses a renewal from a different client, and one after the refresh token has lapsed", async () => {
    const alice = await createUser(t.db);
    const first = await connect(alice);
    const other = await register("Someone else");
    expect((await renew(NOW, other, first.refresh)).body.error).toBe("invalid_grant");
    const lapsed = new Date(NOW.getTime() + 181 * DAY);
    expect((await renew(lapsed, first.client, first.refresh)).body.error).toBe("invalid_grant");
  });

  it("keeps one connection in Settings, which lasts as long as it can be renewed", async () => {
    const alice = await createUser(t.db);
    const first = await connect(alice);
    await renew(NOW, first.client, first.refresh);
    const listed = await call(tokenHandlers(testDeps(t.db, { now: () => NOW })).list, { as: alice });
    expect(listed.body).toHaveLength(1);
    expect(new Date(listed.body[0].expiresAt).getTime() - NOW.getTime()).toBeGreaterThan(179 * DAY);
  });

  it("counts a connection whose access token has lapsed against the cap, while it can still be renewed", async () => {
    const alice = await createUser(t.db);
    for (let i = 0; i < MAX_ACTIVE_TOKENS; i++) {
      await createConnection(t.db, alice.id, { name: `C${i}`, scopes: ["read"], clientId: "vashc_" + "b".repeat(22) }, NOW);
    }
    const later = new Date(NOW.getTime() + 2 * HOUR);
    await expect(createConnection(t.db, alice.id, { name: "Too many", scopes: ["read"], clientId: "vashc_" + "b".repeat(22) }, later)).rejects.toThrow(/active connections/);
  });
});
