import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { apiTokens, oauthClients, oauthCodes } from "../../database/schema";
import type { Db } from "../../database/types";
import { ACCESS_LIFETIME_MS, hashToken, newRefreshToken, newToken, REFRESH_LIFETIME_MS, type Scope } from "./tokens";

/**
 * OAuth 2.1 for MCP clients: an assistant registers (RFC 7591), the user approves it in VASH, and the assistant
 * exchanges a one-time code for a connection token (the same tokens Settings creates). Public clients only, with PKCE.
 */
export const CODE_LIFETIME_MS = 10 * 60 * 1000;
const CLIENT_ID_PREFIX = "vashc_";
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/** An OAuth error with the code the spec names, for the JSON body the client reads. */
export class OAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("base64url");

/** Codes are stored hashed, like connection tokens. */
export const hashCode = sha256;

/**
 * Redirects must be https, or plain http to this machine (assistants that run a local callback). Fragments and
 * credentials are refused. The exact string is compared later, so a registered URI can't be widened by a request.
 */
export function isAllowedRedirect(uri: string): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === "https:") return true;
  return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
}

export async function registerClient(db: Db, input: { clientName: string; redirectUris: string[] }, now: Date) {
  const clientId = CLIENT_ID_PREFIX + randomBytes(16).toString("base64url");
  const [row] = await db
    .insert(oauthClients)
    .values({ clientId, clientName: input.clientName, redirectUris: input.redirectUris, createdAt: now })
    .returning();
  return row!;
}

export const findClient = async (db: Db, clientId: string) => {
  const [row] = await db.select().from(oauthClients).where(eq(oauthClients.clientId, clientId));
  return row;
};

/** What the consent page may show about a client: its name and where it may send people back to. */
export const publicClient = (row: { clientId: string; clientName: string; redirectUris: string[] }) => ({
  client_id: row.clientId,
  client_name: row.clientName,
  redirect_uris: row.redirectUris,
});

export async function issueCode(
  db: Db,
  input: { clientId: string; userId: string; redirectUri: string; codeChallenge: string; scopes: Scope[] },
  now: Date,
): Promise<string> {
  const code = randomBytes(32).toString("base64url");
  await db.insert(oauthCodes).values({
    codeHash: hashCode(code),
    clientId: input.clientId,
    userId: input.userId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    scopes: input.scopes,
    expiresAt: new Date(now.getTime() + CODE_LIFETIME_MS),
    createdAt: now,
  });
  return code;
}

const sameText = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Checks a code against the client, redirect and PKCE verifier, and spends it. A code works once: the update that
 * marks it used only matches a code nobody has used yet, so two exchanges of one code can't both succeed.
 */
export async function exchangeCode(
  db: Db,
  input: { code: string; clientId: string; redirectUri: string; codeVerifier: string },
  now: Date,
): Promise<{ userId: string; scopes: Scope[]; clientName: string }> {
  const invalid = () => new OAuthError("invalid_grant", "The code is invalid, has expired or was already used. Connect again.");
  if (!VERIFIER.test(input.codeVerifier)) throw new OAuthError("invalid_grant", "The code verifier is malformed.");
  const [row] = await db
    .select()
    .from(oauthCodes)
    .where(and(eq(oauthCodes.codeHash, hashCode(input.code)), eq(oauthCodes.clientId, input.clientId), isNull(oauthCodes.usedAt), gt(oauthCodes.expiresAt, now)));
  if (!row) throw invalid();
  if (row.redirectUri !== input.redirectUri) throw invalid();
  // The challenge is S256 of the verifier, so the client that asked for the code is the one exchanging it.
  if (!sameText(sha256(input.codeVerifier), row.codeChallenge)) throw new OAuthError("invalid_grant", "The code verifier doesn't match the code.");
  const [spent] = await db
    .update(oauthCodes)
    .set({ usedAt: now })
    .where(and(eq(oauthCodes.codeHash, row.codeHash), isNull(oauthCodes.usedAt)))
    .returning({ codeHash: oauthCodes.codeHash });
  if (!spent) throw invalid();
  const client = await findClient(db, input.clientId);
  return { userId: row.userId, scopes: row.scopes as Scope[], clientName: client?.clientName ?? "Assistant" };
}

export const isValidChallenge = (value: string) => CHALLENGE.test(value);

/** A replaced refresh token still works for this long, so a client that retries after a lost reply isn't disconnected. */
const REPLAY_GRACE_MS = 60 * 1000;

/**
 * Renews an OAuth connection: a new access token and a new refresh token, and the old refresh token stops working. The
 * update matches only the refresh token it read, so two renewals racing can't both succeed. Presenting a refresh token
 * that was replaced more than a minute ago means a copy of it is in use somewhere else, so the connection is disconnected.
 */
export async function renewConnection(
  db: Db,
  input: { refreshToken: string; clientId: string },
  now: Date,
): Promise<{ accessToken: string; refreshToken: string; scopes: Scope[] }> {
  const invalid = () => new OAuthError("invalid_grant", "This connection can't be renewed. Connect again from your assistant.");
  const presented = hashToken(input.refreshToken);
  const [row] = await db.select().from(apiTokens).where(eq(apiTokens.refreshHash, presented));
  if (!row) {
    const [replaced] = await db
      .select({ id: apiTokens.id, rotatedAt: apiTokens.refreshRotatedAt, revokedAt: apiTokens.revokedAt })
      .from(apiTokens)
      .where(eq(apiTokens.previousRefreshHash, presented));
    if (replaced && !replaced.revokedAt && replaced.rotatedAt && now.getTime() - replaced.rotatedAt.getTime() > REPLAY_GRACE_MS) {
      await db.update(apiTokens).set({ revokedAt: now }).where(eq(apiTokens.id, replaced.id));
    }
    throw invalid();
  }
  if (row.revokedAt || row.clientId !== input.clientId || !row.refreshExpiresAt || row.refreshExpiresAt.getTime() <= now.getTime()) throw invalid();

  const accessToken = newToken();
  const refreshToken = newRefreshToken();
  const [renewed] = await db
    .update(apiTokens)
    .set({
      tokenHash: hashToken(accessToken),
      prefix: accessToken.slice(0, "vash_mcp_".length + 4),
      expiresAt: new Date(now.getTime() + ACCESS_LIFETIME_MS),
      previousRefreshHash: presented,
      refreshHash: hashToken(refreshToken),
      refreshRotatedAt: now,
      refreshExpiresAt: new Date(now.getTime() + REFRESH_LIFETIME_MS),
    })
    .where(and(eq(apiTokens.id, row.id), eq(apiTokens.refreshHash, presented), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id });
  if (!renewed) throw invalid();
  return { accessToken, refreshToken, scopes: row.scopes as Scope[] };
}
