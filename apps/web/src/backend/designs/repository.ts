import { and, desc, eq, getTableColumns, isNotNull, isNull, lt, notInArray, sql } from "drizzle-orm";
import type { Doc } from "@vash/schema";
import { designs, designVersions } from "../../database/schema";
import type { Db } from "../../database/types";
import type { Cursor } from "../http/cursor";

export type DesignRow = typeof designs.$inferSelect;
export type DesignSummary = Omit<DesignRow, "doc" | "ownerId" | "sourceTemplateId" | "sourceTemplateVersion" | "deletedAt"> & {
  format: string;
  width: number;
  height: number;
};

// Cards need the format and aspect ratio, but lists must not ship whole documents.
const summaryColumns = {
  id: designs.id,
  title: designs.title,
  folderId: designs.folderId,
  thumbnailAssetId: designs.thumbnailAssetId,
  version: designs.version,
  createdAt: designs.createdAt,
  updatedAt: designs.updatedAt,
  // Stored generated columns (migration 0015): reading them never loads the document itself.
  format: sql<string>`${designs.format}`,
  width: sql<number>`${designs.width}`,
  height: sql<number>`${designs.height}`,
};

/** A design of this owner that isn't in Trash. Everything but the Trash itself reads and writes through this. */
export const liveDesign = (ownerId: string, id: string) => and(eq(designs.id, id), eq(designs.ownerId, ownerId), isNull(designs.deletedAt));
/** A design in this owner's Trash. */
export const trashedDesign = (ownerId: string, id: string) => and(eq(designs.id, id), eq(designs.ownerId, ownerId), isNotNull(designs.deletedAt));

export function listDesigns(db: Db, ownerId: string, q: { folderId?: string; cursor?: Cursor; limit: number }): Promise<DesignSummary[]> {
  return db
    .select(summaryColumns)
    .from(designs)
    .where(
      and(
        eq(designs.ownerId, ownerId),
        isNull(designs.deletedAt),
        q.folderId ? eq(designs.folderId, q.folderId) : undefined,
        q.cursor ? sql`(${designs.updatedAt}, ${designs.id}) < (${q.cursor.at}::timestamptz, ${q.cursor.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(designs.updatedAt), desc(designs.id))
    .limit(q.limit + 1);
}

export async function getDesign(db: Db, ownerId: string, id: string): Promise<DesignRow | undefined> {
  const [row] = await db.select().from(designs).where(liveDesign(ownerId, id));
  return row;
}

/** Reads a design and holds a shared row lock until the transaction ends, so a thumbnail change or delete waits for it. */
export async function getDesignForShare(db: Db, ownerId: string, id: string): Promise<DesignRow | undefined> {
  const [row] = await db.select().from(designs).where(liveDesign(ownerId, id)).for("share");
  return row;
}

export async function getDesignVersion(db: Db, ownerId: string, id: string): Promise<number | undefined> {
  const [row] = await db.select({ version: designs.version }).from(designs).where(liveDesign(ownerId, id));
  return row?.version;
}

/** Reads the design and locks its row until the transaction ends, so concurrent saves and restores queue up. */
export async function getDesignForUpdate(db: Db, ownerId: string, id: string): Promise<DesignRow | undefined> {
  const [row] = await db.select().from(designs).where(liveDesign(ownerId, id)).for("update");
  return row;
}

/** Every column but the document: writes hand the document back from memory instead of reading it from Postgres. */
const { doc: _doc, ...withoutDoc } = getTableColumns(designs);

export async function insertDesign(db: Db, values: typeof designs.$inferInsert): Promise<DesignRow> {
  const [row] = await db.insert(designs).values(values).returning(withoutDoc);
  return { ...row!, doc: values.doc };
}

/**
 * Compare-and-swap on `version`: the WHERE clause makes concurrent saves of one version mutually exclusive.
 * Returns everything but the document, which the caller already has (it can be hundreds of KB).
 */
export async function updateDesignDoc(db: Db, ownerId: string, id: string, expectedVersion: number, doc: Doc, now: Date): Promise<Omit<DesignRow, "doc"> | undefined> {
  const [row] = await db
    .update(designs)
    .set({ doc, title: doc.meta.title, version: sql`${designs.version} + 1`, updatedAt: now })
    .where(and(liveDesign(ownerId, id), eq(designs.version, expectedVersion)))
    .returning(withoutDoc);
  return row;
}

export async function updateDesignMeta(
  db: Db,
  ownerId: string,
  id: string,
  patch: { title?: string; folderId?: string | null },
  now: Date,
  opts: { withDoc: boolean } = { withDoc: true },
): Promise<(Omit<DesignRow, "doc"> & { doc?: Doc }) | undefined> {
  const [row] = await db
    .update(designs)
    .set({
      updatedAt: now,
      ...(patch.folderId !== undefined ? { folderId: patch.folderId } : {}),
      ...(patch.title !== undefined
        ? {
            title: patch.title,
            doc: sql`jsonb_set(${designs.doc}, '{meta,title}', to_jsonb(${patch.title}::text))`,
            version: sql`${designs.version} + 1`,
          }
        : {}),
    })
    .where(liveDesign(ownerId, id))
    .returning(opts.withDoc ? getTableColumns(designs) : withoutDoc);
  return row;
}

export async function trashDesign(db: Db, ownerId: string, id: string, now: Date): Promise<boolean> {
  return (await db.update(designs).set({ deletedAt: now }).where(liveDesign(ownerId, id)).returning({ id: designs.id })).length > 0;
}

export async function untrashDesign(db: Db, ownerId: string, id: string): Promise<boolean> {
  return (await db.update(designs).set({ deletedAt: null }).where(trashedDesign(ownerId, id)).returning({ id: designs.id })).length > 0;
}

/** Newest in Trash first. */
export async function listTrash(db: Db, ownerId: string, q: { cursor?: Cursor; limit: number }): Promise<(DesignSummary & { deletedAt: Date })[]> {
  const rows = await db
    .select({ ...summaryColumns, deletedAt: designs.deletedAt })
    .from(designs)
    .where(
      and(
        eq(designs.ownerId, ownerId),
        isNotNull(designs.deletedAt),
        q.cursor ? sql`(${designs.deletedAt}, ${designs.id}) < (${q.cursor.at}::timestamptz, ${q.cursor.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(designs.deletedAt), desc(designs.id))
    .limit(q.limit + 1);
  return rows.map((r) => ({ ...r, deletedAt: r.deletedAt! }));
}

/** Up to `limit` designs put in Trash before `before`, of one owner or (the daily cleanup) of everyone. */
export function trashedBefore(db: Db, q: { ownerId?: string; before: Date; limit: number }): Promise<{ id: string; ownerId: string }[]> {
  return db
    .select({ id: designs.id, ownerId: designs.ownerId })
    .from(designs)
    .where(and(isNotNull(designs.deletedAt), lt(designs.deletedAt, q.before), q.ownerId ? eq(designs.ownerId, q.ownerId) : undefined))
    .orderBy(designs.deletedAt)
    .limit(q.limit);
}

export type VersionRow = typeof designVersions.$inferSelect;

/** Newest first. Snapshots of one design are ordered by time, then by version (versions only ever grow). */
const newestFirst = [desc(designVersions.createdAt), desc(designVersions.version)];

export async function latestVersionAt(db: Db, ownerId: string, designId: string): Promise<Date | undefined> {
  const [row] = await db
    .select({ createdAt: designVersions.createdAt })
    .from(designVersions)
    .where(and(eq(designVersions.designId, designId), eq(designVersions.ownerId, ownerId)))
    .orderBy(...newestFirst)
    .limit(1);
  return row?.createdAt;
}

export async function insertVersion(db: Db, values: typeof designVersions.$inferInsert): Promise<void> {
  await db.insert(designVersions).values(values);
}

/** Keeps the newest `keep` versions of a design and deletes the rest. */
export async function pruneVersions(db: Db, ownerId: string, designId: string, keep: number): Promise<void> {
  const scope = and(eq(designVersions.designId, designId), eq(designVersions.ownerId, ownerId));
  const newest = db.select({ id: designVersions.id }).from(designVersions).where(scope).orderBy(...newestFirst).limit(keep);
  await db.delete(designVersions).where(and(scope, notInArray(designVersions.id, newest)));
}

/** `pageCount` counts page 1; it is null for versions kept before pages had history. */
export async function listVersionRows(
  db: Db,
  ownerId: string,
  designId: string,
): Promise<(Pick<VersionRow, "id" | "version" | "title" | "createdAt"> & { pageCount: number | null })[]> {
  return db
    .select({
      id: designVersions.id,
      version: designVersions.version,
      title: designVersions.title,
      createdAt: designVersions.createdAt,
      pageCount: sql<number | null>`1 + jsonb_array_length(${designVersions.pages})`,
    })
    .from(designVersions)
    .where(and(eq(designVersions.designId, designId), eq(designVersions.ownerId, ownerId)))
    .orderBy(...newestFirst);
}

export async function getVersionRow(db: Db, ownerId: string, designId: string, versionId: string): Promise<VersionRow | undefined> {
  const [row] = await db
    .select()
    .from(designVersions)
    .where(and(eq(designVersions.id, versionId), eq(designVersions.designId, designId), eq(designVersions.ownerId, ownerId)));
  return row;
}
