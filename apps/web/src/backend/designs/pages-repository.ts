import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Doc } from "@vash/schema";
import { designPages, designs } from "../../database/schema";
import type { Db } from "../../database/types";
import type { DesignRow } from "./repository";

export type PageRow = typeof designPages.$inferSelect;

const ofDesign = (ownerId: string, designId: string) => and(eq(designPages.designId, designId), eq(designPages.ownerId, ownerId));

/**
 * Locks the design row (no key update, so the child inserts it guards don't queue behind it), for the duration of the
 * transaction. Creating a page holds it while it counts the pages and takes the next position.
 */
export async function lockDesign(db: Db, ownerId: string, id: string): Promise<DesignRow | undefined> {
  const [row] = await db
    .select()
    .from(designs)
    .where(and(eq(designs.id, id), eq(designs.ownerId, ownerId)))
    .for("no key update");
  return row;
}

/** Pages 2..n in order. The caller has already checked that the design is theirs. */
export function listPageRows(db: Db, ownerId: string, designId: string): Promise<Pick<PageRow, "id" | "position" | "version" | "doc">[]> {
  return db
    .select({ id: designPages.id, position: designPages.position, version: designPages.version, doc: designPages.doc })
    .from(designPages)
    .where(ofDesign(ownerId, designId))
    .orderBy(asc(designPages.position));
}

export async function getPageRow(db: Db, ownerId: string, designId: string, pageId: string): Promise<PageRow | undefined> {
  const [row] = await db
    .select()
    .from(designPages)
    .where(and(eq(designPages.id, pageId), ofDesign(ownerId, designId)));
  return row;
}

/** Locks the page row until the transaction ends, so concurrent saves of one page queue up. */
export async function getPageRowForUpdate(db: Db, ownerId: string, designId: string, pageId: string): Promise<PageRow | undefined> {
  const [row] = await db
    .select()
    .from(designPages)
    .where(and(eq(designPages.id, pageId), ofDesign(ownerId, designId)))
    .for("update");
  return row;
}

/** Pages 2..n only; page 1 is the design itself. */
export async function countPageRows(db: Db, ownerId: string, designId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(designPages).where(ofDesign(ownerId, designId));
  return row?.n ?? 0;
}

/** The highest position in use, counting page 1 as position 1. Gaps left by deletes are not reused. */
export async function highestPosition(db: Db, designId: string): Promise<number> {
  const [row] = await db.select({ max: sql<number>`coalesce(max(${designPages.position}), 1)::int` }).from(designPages).where(eq(designPages.designId, designId));
  return row?.max ?? 1;
}

export async function insertPageRow(db: Db, values: typeof designPages.$inferInsert): Promise<PageRow> {
  const [row] = await db.insert(designPages).values(values).returning();
  return row!;
}

/** Compare-and-swap on `version`, like the design's own save: the WHERE clause makes concurrent saves of one version exclusive. */
export async function updatePageDoc(db: Db, ownerId: string, designId: string, pageId: string, expectedVersion: number, doc: Doc, now: Date): Promise<PageRow | undefined> {
  const [row] = await db
    .update(designPages)
    .set({ doc, version: sql`${designPages.version} + 1`, updatedAt: now })
    .where(and(eq(designPages.id, pageId), ofDesign(ownerId, designId), eq(designPages.version, expectedVersion)))
    .returning();
  return row;
}

/** A page change counts as an edit of the design, so it sorts by last edit in Designs. */
export async function touchDesign(db: Db, ownerId: string, designId: string, now: Date): Promise<void> {
  await db
    .update(designs)
    .set({ updatedAt: now })
    .where(and(eq(designs.id, designId), eq(designs.ownerId, ownerId)));
}

/** Deletes pages 2..n of a design and returns what they were, for a restore that puts others in their place. */
export function deleteAllPageRows(db: Db, ownerId: string, designId: string): Promise<{ id: string; version: number }[]> {
  return db.delete(designPages).where(ofDesign(ownerId, designId)).returning({ id: designPages.id, version: designPages.version });
}

export async function deletePageRow(db: Db, ownerId: string, designId: string, pageId: string): Promise<boolean> {
  const rows = await db
    .delete(designPages)
    .where(and(eq(designPages.id, pageId), ofDesign(ownerId, designId)))
    .returning({ id: designPages.id });
  return rows.length > 0;
}
