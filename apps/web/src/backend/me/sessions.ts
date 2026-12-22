import { and, desc, eq, gt, ne } from "drizzle-orm";
import { session } from "../../database/schema";
import type { Db } from "../../database/types";

/** Where a user is signed in, last used first. The session token never leaves the database. */
export function listSessions(db: Db, userId: string, now: Date) {
  return db
    .select({ id: session.id, createdAt: session.createdAt, lastUsedAt: session.updatedAt, ipAddress: session.ipAddress, userAgent: session.userAgent })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.updatedAt), desc(session.id))
    .limit(100);
}

export async function endSession(db: Db, userId: string, id: string): Promise<boolean> {
  return (await db.delete(session).where(and(eq(session.id, id), eq(session.userId, userId))).returning({ id: session.id })).length > 0;
}

export async function endOtherSessions(db: Db, userId: string, currentId: string): Promise<number> {
  return (await db.delete(session).where(and(eq(session.userId, userId), ne(session.id, currentId))).returning({ id: session.id })).length;
}
