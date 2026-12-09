import { and, desc, eq, isNull } from "drizzle-orm";
import { designComments } from "../../database/schema";
import type { Db } from "../../database/types";

export type CommentRow = typeof designComments.$inferSelect;

/** Visitors and the owner both see at most this many, newest first. Older comments stay stored but aren't listed. */
export const LIST_LIMIT = 200;

export function insertComment(db: Db, v: { designId: string; ownerId: string; authorName: string; body: string; now: Date }): Promise<CommentRow> {
  return db
    .insert(designComments)
    .values({ designId: v.designId, ownerId: v.ownerId, authorName: v.authorName, body: v.body, createdAt: v.now })
    .returning()
    .then(([row]) => row!);
}

/** What visitors see: reported comments are left out. The caller has already checked the design. */
export function listVisibleComments(db: Db, designId: string): Promise<CommentRow[]> {
  return db
    .select()
    .from(designComments)
    .where(and(eq(designComments.designId, designId), isNull(designComments.reportedAt)))
    .orderBy(desc(designComments.createdAt), desc(designComments.id))
    .limit(LIST_LIMIT);
}

/** What the owner sees: every comment, reported ones included. The caller has already checked the design. */
export function listAllComments(db: Db, designId: string): Promise<CommentRow[]> {
  return db
    .select()
    .from(designComments)
    .where(eq(designComments.designId, designId))
    .orderBy(desc(designComments.createdAt), desc(designComments.id))
    .limit(LIST_LIMIT);
}

/** Idempotent: the first report time is kept. False when the comment isn't on this design. */
export async function reportComment(db: Db, designId: string, commentId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(designComments)
    .set({ reportedAt: now })
    .where(and(eq(designComments.id, commentId), eq(designComments.designId, designId), isNull(designComments.reportedAt)))
    .returning({ id: designComments.id });
  if (rows.length > 0) return true;
  // Already reported (or not on this design): tell the two apart.
  const [row] = await db
    .select({ id: designComments.id })
    .from(designComments)
    .where(and(eq(designComments.id, commentId), eq(designComments.designId, designId)));
  return row !== undefined;
}

/** False when the comment isn't on this design. */
export async function restoreComment(db: Db, designId: string, commentId: string): Promise<boolean> {
  const rows = await db
    .update(designComments)
    .set({ reportedAt: null })
    .where(and(eq(designComments.id, commentId), eq(designComments.designId, designId)))
    .returning({ id: designComments.id });
  return rows.length > 0;
}

/** False when the comment isn't on this design. */
export async function deleteComment(db: Db, designId: string, commentId: string): Promise<boolean> {
  const rows = await db
    .delete(designComments)
    .where(and(eq(designComments.id, commentId), eq(designComments.designId, designId)))
    .returning({ id: designComments.id });
  return rows.length > 0;
}
