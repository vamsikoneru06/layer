import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { assets, designInvites, designMembers, designPages, designPresence, designs, user } from "../../database/schema";
import type { Db } from "../../database/types";
import { liveDesign } from "../designs/repository";

export type InviteRow = typeof designInvites.$inferSelect;

export async function insertInvite(db: Db, v: { designId: string; createdBy: string; tokenHash: string; now: Date }): Promise<InviteRow> {
  const [row] = await db.insert(designInvites).values({ designId: v.designId, createdBy: v.createdBy, tokenHash: v.tokenHash, createdAt: v.now }).returning();
  return row!;
}

/** Newest first; the caller has already checked that the design is theirs. */
export function listActiveInvites(db: Db, designId: string): Promise<InviteRow[]> {
  return db
    .select()
    .from(designInvites)
    .where(and(eq(designInvites.designId, designId), isNull(designInvites.revokedAt)))
    .orderBy(desc(designInvites.createdAt), desc(designInvites.id))
    .limit(100);
}

/** Idempotent. False when the invite doesn't exist or the design isn't the owner's. */
export async function revokeInvite(db: Db, ownerId: string, designId: string, inviteId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(designInvites)
    .set({ revokedAt: sql`coalesce(${designInvites.revokedAt}, ${now.toISOString()}::timestamptz)` })
    .where(
      and(
        eq(designInvites.id, inviteId),
        eq(designInvites.designId, designId),
        sql`exists (select 1 from ${designs} where ${designs.id} = ${designInvites.designId} and ${designs.ownerId} = ${ownerId})`,
      ),
    )
    .returning({ id: designInvites.id });
  return rows.length > 0;
}

/** System scope only (the token is the check). */
export async function findInviteByTokenHash(db: Db, tokenHash: string) {
  const [row] = await db
    .select({ invite: designInvites, designId: designs.id, title: designs.title, ownerId: designs.ownerId, ownerName: user.name })
    .from(designInvites)
    .innerJoin(designs, and(eq(designs.id, designInvites.designId), isNull(designs.deletedAt)))
    .innerJoin(user, eq(user.id, designs.ownerId))
    .where(eq(designInvites.tokenHash, tokenHash));
  return row;
}

/** System scope only, after the invite token was checked. Joining twice changes nothing. */
export async function addMember(db: Db, designId: string, userId: string, now: Date): Promise<void> {
  await db.insert(designMembers).values({ designId, userId, addedAt: now }).onConflictDoNothing();
}

export async function countMembers(db: Db, designId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(designMembers).where(eq(designMembers.designId, designId));
  return row?.n ?? 0;
}

export async function isMember(db: Db, designId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: designMembers.userId })
    .from(designMembers)
    .where(and(eq(designMembers.designId, designId), eq(designMembers.userId, userId)));
  return Boolean(row);
}

/** Oldest first. Names only: editors never see each other's email addresses. */
export function listMembers(db: Db, designId: string) {
  return db
    .select({ userId: designMembers.userId, name: user.name, addedAt: designMembers.addedAt })
    .from(designMembers)
    .innerJoin(user, eq(user.id, designMembers.userId))
    .where(eq(designMembers.designId, designId))
    .orderBy(asc(designMembers.addedAt), asc(designMembers.userId));
}

export async function removeMember(db: Db, designId: string, userId: string): Promise<boolean> {
  const rows = await db
    .delete(designMembers)
    .where(and(eq(designMembers.designId, designId), eq(designMembers.userId, userId)))
    .returning({ userId: designMembers.userId });
  // Someone who leaves stops showing as here at once (an owner can't clear an editor's row; it ages out in 30 s).
  await db.delete(designPresence).where(and(eq(designPresence.designId, designId), eq(designPresence.userId, userId)));
  return rows.length > 0;
}

/** One row per person and design, overwritten on every poll. */
export async function upsertPresence(db: Db, v: { designId: string; userId: string; pageId: string; now: Date }): Promise<void> {
  await db
    .insert(designPresence)
    .values({ designId: v.designId, userId: v.userId, pageId: v.pageId, seenAt: v.now })
    .onConflictDoUpdate({ target: [designPresence.designId, designPresence.userId], set: { pageId: v.pageId, seenAt: v.now } });
}

/** Everyone else seen on the design since `since`, longest there first. */
export function listPresence(db: Db, designId: string, exceptUserId: string, since: Date) {
  return db
    .select({ userId: designPresence.userId, name: user.name, pageId: designPresence.pageId })
    .from(designPresence)
    .innerJoin(user, eq(user.id, designPresence.userId))
    .where(and(eq(designPresence.designId, designId), ne(designPresence.userId, exceptUserId), gt(designPresence.seenAt, since)))
    .orderBy(asc(designPresence.userId));
}

/** The version of every page, without the documents, so polling stays cheap. */
export async function pageVersions(db: Db, ownerId: string, designId: string) {
  const [design] = await db
    .select({ version: designs.version })
    .from(designs)
    .where(liveDesign(ownerId, designId));
  const pages = await db
    .select({ id: designPages.id, version: designPages.version })
    .from(designPages)
    .where(and(eq(designPages.designId, designId), eq(designPages.ownerId, ownerId)))
    .orderBy(asc(designPages.position));
  return { main: design?.version, pages };
}

/** Designs the user edits but doesn't own, last edited first. */
export function listSharedWithUser(db: Db, userId: string, limit: number) {
  return db
    .select({
      id: designs.id,
      title: designs.title,
      updatedAt: designs.updatedAt,
      version: designs.version,
      format: sql<string>`${designs.doc}->'meta'->>'format'`,
      width: sql<number>`(${designs.doc}->'artboard'->>'width')::int`,
      height: sql<number>`(${designs.doc}->'artboard'->>'height')::int`,
      ownerName: user.name,
    })
    .from(designMembers)
    .innerJoin(designs, and(eq(designs.id, designMembers.designId), isNull(designs.deletedAt)))
    .innerJoin(user, eq(user.id, designs.ownerId))
    .where(eq(designMembers.userId, userId))
    .orderBy(desc(designs.updatedAt), desc(designs.id))
    .limit(limit);
}

/**
 * The photos among `ids` that belong to the design's owner or one of its current editors, ready to show. System scope
 * only: the caller has checked the viewer may see this design, and `ids` are the ones its pages reference.
 */
export function findDesignPeopleAssets(db: Db, designId: string, ownerId: string, ids: string[]) {
  if (ids.length === 0) return Promise.resolve([]);
  const members = db.select({ userId: designMembers.userId }).from(designMembers).where(eq(designMembers.designId, designId));
  return db
    .select()
    .from(assets)
    .where(and(inArray(assets.id, ids), eq(assets.status, "ready"), or(eq(assets.ownerId, ownerId), inArray(assets.ownerId, members))));
}
