import { and, desc, eq, inArray, isNull, or, sql, type AnyColumn } from "drizzle-orm";
import { assets, designMembers, designPages, designs, storageDeletions, templates } from "../../database/schema";
import type { Db } from "../../database/types";
import type { Cursor } from "../http/cursor";
import { isUuid } from "../http/ids";
import { bundledStickerById } from "../../shared/stickers";

/**
 * Returns the ids from `refs` the owner may NOT place in a document: anything that isn't a ready
 * asset of the claimed kind that the owner owns, the system owns, or that is public. The stickers that
 * come with VASH (files of the app, not uploads) are always usable.
 */
export async function findUnusableAssets(db: Db, ownerId: string, all: { id: string; kind: "photo" | "sticker" | "video" | "audio" | "font" }[]): Promise<string[]> {
  const refs = all.filter((r) => !(r.kind === "sticker" && bundledStickerById(r.id)));
  const candidates = refs.map((r) => r.id).filter(isUuid).map((id) => id.toLowerCase());
  const rows =
    candidates.length === 0
      ? []
      : await db
          .select({ id: assets.id, kind: assets.kind })
          .from(assets)
          .where(
            and(
              inArray(assets.id, candidates),
              eq(assets.status, "ready"),
              or(eq(assets.ownerId, ownerId), isNull(assets.ownerId), eq(assets.visibility, "public")),
            ),
          );
  const usable = new Map(rows.map((r) => [r.id, r.kind]));
  return refs.filter((r) => usable.get(r.id.toLowerCase()) !== r.kind).map((r) => r.id);
}

export type AssetRow = typeof assets.$inferSelect;

/** Inserts or refreshes system-owned assets (the bundled sample photos) by id. Safe to rerun. */
export async function upsertSystemAssets(db: Db, rows: (typeof assets.$inferInsert)[]): Promise<void> {
  if (rows.length === 0) return;
  await db
    .insert(assets)
    .values(rows.map((r) => ({ ...r, ownerId: null })))
    .onConflictDoUpdate({
      target: assets.id,
      set: { storageKey: sql`excluded.storage_key`, bytes: sql`excluded.bytes`, width: sql`excluded.width`, height: sql`excluded.height` },
    });
}

export const assetKey = (ownerId: string, assetId: string) => `u/${ownerId}/${assetId}`;
/** Where the browser uploads. Only the server writes assetKey, by copying from here once the bytes are checked. */
export const stagingKey = (ownerId: string, assetId: string) => `staging/${ownerId}/${assetId}`;

/** Outbox row for an asset's object. Owner and size ride along so the bytes keep counting toward the quota until it's gone. */
export const objectDeletion = (a: Pick<AssetRow, "id" | "ownerId" | "visibility" | "storageKey" | "bytes">, now: Date) => ({
  bucket: a.visibility,
  storageKey: a.storageKey,
  ownerId: a.ownerId,
  assetId: a.id,
  bytes: a.bytes,
  createdAt: now,
  notBefore: now,
});

export async function insertPendingAsset(
  db: Db,
  v: { id: string; ownerId: string; kind: AssetRow["kind"]; mime: AssetRow["mime"]; bytes: number; name?: string | null; now: Date },
): Promise<AssetRow> {
  const [row] = await db
    .insert(assets)
    .values({ id: v.id, ownerId: v.ownerId, kind: v.kind, mime: v.mime, bytes: v.bytes, name: v.name ?? null, storageKey: assetKey(v.ownerId, v.id), createdAt: v.now, updatedAt: v.now })
    .returning();
  return row!;
}

export async function getOwnedAsset(db: Db, ownerId: string, id: string): Promise<AssetRow | undefined> {
  const [row] = await db.select().from(assets).where(and(eq(assets.id, id), eq(assets.ownerId, ownerId)));
  return row;
}

/** The asset with this id whoever owns it. Only for checking whether a client-chosen upload id is taken. */
export async function findAssetById(db: Db, id: string): Promise<AssetRow | undefined> {
  const [row] = await db.select().from(assets).where(eq(assets.id, id));
  return row;
}

export async function markAssetReady(
  db: Db,
  ownerId: string,
  id: string,
  dims: { width: number | null; height: number | null; durationMs?: number },
  now: Date,
): Promise<AssetRow | undefined> {
  const [row] = await db
    .update(assets)
    .set({ status: "ready", width: dims.width, height: dims.height, durationMs: dims.durationMs ?? null, updatedAt: now })
    .where(and(eq(assets.id, id), eq(assets.ownerId, ownerId), eq(assets.status, "pending")))
    .returning();
  return row;
}

/**
 * Bytes counted against the quota: every asset row (pending included, so a burst of requests can't
 * overshoot it), plus queued deletions whose asset is gone but whose object may still exist: a
 * staging object an unexpired upload URL can still write, or a removal storage refused), and the
 * public copies of every template the owner published.
 */
export async function storageUsedBytes(db: Db, ownerId: string): Promise<number> {
  // One round trip: the three totals are scalar subqueries of a single statement.
  const owned = db.select({ used: sql<string>`coalesce(sum(${assets.bytes}), 0)` }).from(assets).where(eq(assets.ownerId, ownerId));
  const queued = db
    .select({ used: sql<string>`coalesce(sum(${storageDeletions.bytes}), 0)` })
    .from(storageDeletions)
    .where(and(eq(storageDeletions.ownerId, ownerId), sql`not exists (select 1 from ${assets} where ${assets.id} = ${storageDeletions.assetId})`));
  const published = db
    .select({ used: sql<string>`coalesce(sum(${assets.bytes}), 0)` })
    .from(assets)
    .innerJoin(templates, eq(templates.id, assets.templateId))
    .where(eq(templates.authorId, ownerId));
  const [row] = await db.select({ used: sql<string>`(${owned}) + (${queued}) + (${published})` }).from(sql`(select 1) as one`);
  return Number(row?.used ?? 0);
}

export function listReadyAssets(db: Db, ownerId: string, q: { kind?: AssetRow["kind"]; cursor?: Cursor; limit: number }): Promise<AssetRow[]> {
  return db
    .select()
    .from(assets)
    .where(
      and(
        eq(assets.ownerId, ownerId),
        eq(assets.status, "ready"),
        q.kind ? eq(assets.kind, q.kind) : undefined,
        q.cursor ? sql`(${assets.createdAt}, ${assets.id}) < (${q.cursor.at}::timestamptz, ${q.cursor.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(assets.createdAt), desc(assets.id))
    .limit(q.limit + 1);
}

/**
 * Ready assets the viewer may see: their own, system-owned, or public. Guests (null) see only the latter two.
 * A hidden template's copies are left out for everyone but its author and admins, so hiding stops handing out links.
 */
export function findResolvableAssets(db: Db, viewerId: string | null, ids: string[], opts: { admin?: boolean } = {}): Promise<AssetRow[]> {
  const templateVisible = sql`exists (select 1 from ${templates} where ${templates.id} = ${assets.templateId} and (${templates.status} = 'published'${
    viewerId ? sql` or ${templates.authorId} = ${viewerId}` : sql``
  }))`;
  return db
    .select()
    .from(assets)
    .where(
      and(
        inArray(assets.id, ids),
        eq(assets.status, "ready"),
        or(isNull(assets.ownerId), eq(assets.visibility, "public"), viewerId ? eq(assets.ownerId, viewerId) : undefined),
        opts.admin ? undefined : or(isNull(assets.templateId), templateVisible),
      ),
    );
}

/**
 * True when a design the user owns or edits (or one of its extra pages) still contains this photo. Matches the id
 * text in the stored document: ids are random uuids, so a match means a reference.
 */
export async function isAssetInDesigns(db: Db, ownerId: string, assetId: string): Promise<boolean> {
  const edits = (designId: AnyColumn) =>
    sql`exists (select 1 from ${designMembers} where ${designMembers.designId} = ${designId} and ${designMembers.userId} = ${ownerId})`;
  const [design] = await db
    .select({ id: designs.id })
    .from(designs)
    .where(and(or(eq(designs.ownerId, ownerId), edits(designs.id)), sql`strpos(${designs.doc}::text, ${assetId}) > 0`))
    .limit(1);
  if (design) return true;
  const [page] = await db
    .select({ id: designPages.id })
    .from(designPages)
    .where(and(or(eq(designPages.ownerId, ownerId), edits(designPages.designId)), sql`strpos(${designPages.doc}::text, ${assetId}) > 0`))
    .limit(1);
  return Boolean(page);
}
