import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { apiTokens, auditLog, user } from "../../database/schema";
import type { Db } from "../../database/types";
import { conflict, notFound } from "../http/problem";

export const TOKEN_PREFIX = "vash_mcp_";
export const MAX_ACTIVE_TOKENS = 10;
const TOKEN_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;
/** An OAuth connection's access token lasts an hour; its refresh token renews it for 180 days from the last renewal. */
export const ACCESS_LIFETIME_MS = 60 * 60 * 1000;
export const REFRESH_LIFETIME_MS = TOKEN_LIFETIME_MS;
/** A token's last use is written at most this often, so a busy assistant doesn't write on every call. */
const LAST_USED_EVERY_MS = 60 * 60 * 1000;
const TOKEN_SHAPE = /^vash_mcp_[A-Za-z0-9_-]{43}$/;

export type Scope = "read" | "write";
export type TokenRow = typeof apiTokens.$inferSelect;

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** 256 random bits, URL-safe. Only its hash is stored. */
export function newToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

/** An OAuth refresh token. Only its hash is stored, like a connection token. */
export function newRefreshToken(): string {
  return "vashr_" + randomBytes(32).toString("base64url");
}

/** A connection counts while it works now, or can still be renewed (an OAuth access token lapses hourly). */
const liveFor = (userId: string, now: Date) =>
  and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt), or(gt(apiTokens.expiresAt, now), gt(apiTokens.refreshExpiresAt, now)));

/** Makes a token and returns it once; the caller shows it to the owner and never stores it. */
export async function createToken(db: Db, userId: string, input: { name: string; scopes: Scope[] }, now: Date): Promise<{ row: TokenRow; token: string }> {
  const token = newToken();
  return db.transaction(async (tx) => {
    // Two creates at once must not both pass the cap: the transaction lock queues them per user.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
    const [live] = await tx.select({ active: count() }).from(apiTokens).where(liveFor(userId, now));
    if ((live?.active ?? 0) >= MAX_ACTIVE_TOKENS) throw conflict(`You can have ${MAX_ACTIVE_TOKENS} active connections. Disconnect one to add another.`);
    const [row] = await tx
      .insert(apiTokens)
      .values({
        userId,
        name: input.name,
        tokenHash: hashToken(token),
        prefix: token.slice(0, TOKEN_PREFIX.length + 4),
        scopes: input.scopes,
        expiresAt: new Date(now.getTime() + TOKEN_LIFETIME_MS),
        createdAt: now,
      })
      .returning();
    await tx.insert(auditLog).values({ actorId: userId, action: "mcp_token.create", targetType: "api_token", targetId: row!.id, meta: { scopes: input.scopes }, createdAt: now });
    return { row: row!, token };
  });
}

/**
 * An OAuth connection: a one-hour access token and a refresh token, both stored hashed. The client it belongs to is
 * recorded, so only that client can renew it. Shares the cap and the audit trail with createToken.
 */
export async function createConnection(
  db: Db,
  userId: string,
  input: { name: string; scopes: Scope[]; clientId: string },
  now: Date,
): Promise<{ row: TokenRow; accessToken: string; refreshToken: string }> {
  const accessToken = newToken();
  const refreshToken = newRefreshToken();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
    const [live] = await tx.select({ active: count() }).from(apiTokens).where(liveFor(userId, now));
    if ((live?.active ?? 0) >= MAX_ACTIVE_TOKENS) throw conflict(`You can have ${MAX_ACTIVE_TOKENS} active connections. Disconnect one to add another.`);
    const [row] = await tx
      .insert(apiTokens)
      .values({
        userId,
        name: input.name,
        tokenHash: hashToken(accessToken),
        prefix: accessToken.slice(0, TOKEN_PREFIX.length + 4),
        scopes: input.scopes,
        expiresAt: new Date(now.getTime() + ACCESS_LIFETIME_MS),
        createdAt: now,
        clientId: input.clientId,
        refreshHash: hashToken(refreshToken),
        refreshRotatedAt: now,
        refreshExpiresAt: new Date(now.getTime() + REFRESH_LIFETIME_MS),
      })
      .returning();
    await tx.insert(auditLog).values({ actorId: userId, action: "mcp_token.create", targetType: "api_token", targetId: row!.id, meta: { scopes: input.scopes, oauth: true }, createdAt: now });
    return { row: row!, accessToken, refreshToken };
  });
}

/** Tokens not yet disconnected, newest first. Expired ones stay listed until they are disconnected. */
export function listTokens(db: Db, userId: string): Promise<TokenRow[]> {
  return db
    .select()
    .from(apiTokens)
    .where(and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt)))
    .orderBy(desc(apiTokens.createdAt), desc(apiTokens.id));
}

export async function revokeToken(db: Db, userId: string, id: string, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(apiTokens)
      .set({ revokedAt: now })
      .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt)))
      .returning({ id: apiTokens.id });
    if (!row) throw notFound();
    await tx.insert(auditLog).values({ actorId: userId, action: "mcp_token.revoke", targetType: "api_token", targetId: id, meta: {}, createdAt: now });
  });
}

export interface AuthenticatedToken {
  id: string;
  userId: string;
  scopes: Scope[];
}

/**
 * The token's owner and scopes, or null when the token is malformed, unknown, revoked or expired. Runs outside the
 * user's row-level scope: the token is the only identity at this point.
 */
export async function authenticateToken(db: Db, token: string, now: Date): Promise<AuthenticatedToken | null> {
  if (!TOKEN_SHAPE.test(token)) return null;
  const [row] = await db
    .select({ id: apiTokens.id, userId: apiTokens.userId, scopes: apiTokens.scopes, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens)
    .innerJoin(user, eq(user.id, apiTokens.userId))
    .where(and(eq(apiTokens.tokenHash, hashToken(token)), isNull(apiTokens.revokedAt), gt(apiTokens.expiresAt, now)));
  if (!row) return null;
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() >= LAST_USED_EVERY_MS) {
    await db.update(apiTokens).set({ lastUsedAt: now }).where(eq(apiTokens.id, row.id));
  }
  return { id: row.id, userId: row.userId, scopes: row.scopes as Scope[] };
}
