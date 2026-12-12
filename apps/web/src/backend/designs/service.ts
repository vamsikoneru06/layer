import { randomUUID } from "node:crypto";
import { LIMITS, parseDoc, type Doc } from "@vash/schema";
import { findUnusableAssets } from "../assets/repository";
import { isForeignKeyViolation, isUniqueViolation } from "../../database/errors";
import type { Db } from "../../database/types";
import { folderExists } from "../folders/repository";
import { conflict, notFound, unprocessable } from "../http/problem";
import { insertWithinQuota } from "../quotas";
import { truncate } from "../text";
import { deleteAllPageRows, insertPageRow, listPageRows } from "./pages-repository";
import * as repo from "./repository";

export interface ServiceContext {
  db: Db;
  now: () => Date;
  /** Who is acting, when it isn't the owner (an editor). Their own photos are the ones they may add. */
  actorId?: string;
}

/**
 * Validates a document from a client (`docId` becomes its id) and checks its photos: the person acting may use their
 * own photos, system and public ones, and any photo already in the design (`designId`, every page), which is how an
 * owner and their editors keep each other's photos in a shared design. Also used for pages (designs/pages.ts).
 */
export async function checkDoc(db: Db, ownerId: string, raw: unknown, docId: string, opts: { actorId?: string; designId?: string } = {}): Promise<Doc> {
  const parsed = parseDoc(raw);
  if (!parsed.ok) throw unprocessable("The document is invalid.", { issues: parsed.issues.slice(0, 50) });
  const doc: Doc = { ...parsed.doc, id: docId };
  const refs = Object.values(doc.assets);
  let unusable = await findUnusableAssets(db, opts.actorId ?? ownerId, refs);
  if (unusable.length > 0) {
    const inDesign = await assetKindsInDesign(db, ownerId, opts.designId ?? docId);
    const kindOf = new Map(refs.map((r) => [r.id, r.kind]));
    unusable = unusable.filter((id) => inDesign.get(id.toLowerCase()) !== kindOf.get(id));
  }
  if (unusable.length > 0) throw unprocessable("The document references assets you can't use.", { assetIds: unusable });
  return doc;
}

/** The photos a design's pages already hold, by id, with the kind each was placed as. */
async function assetKindsInDesign(db: Db, ownerId: string, designId: string): Promise<Map<string, string>> {
  const design = await repo.getDesign(db, ownerId, designId);
  if (!design) return new Map();
  const docs = [design.doc, ...(await listPageRows(db, ownerId, designId)).map((p) => p.doc)];
  return new Map(docs.flatMap((d) => Object.values(d.assets).map((a) => [a.id.toLowerCase(), a.kind] as const)));
}

const folderMissing = () => unprocessable("folderId does not refer to one of your folders.");

async function assertFolder(db: Db, ownerId: string, folderId: string | null | undefined): Promise<void> {
  if (folderId && !(await folderExists(db, ownerId, folderId))) throw folderMissing();
}

/** The folder can be deleted between assertFolder and the write; the FK then fails and it's still the caller's 422. */
async function writingFolder<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (err) {
    if (isForeignKeyViolation(err)) throw folderMissing();
    throw err;
  }
}

/**
 * A client may choose the id (designs made on a device before signing in): then a repeat of the same create
 * returns the stored design (`created: false`), so an interrupted move to the account is safe to retry.
 */
export async function createDesign(
  ctx: ServiceContext,
  ownerId: string,
  input: { id?: string; title?: string; folderId?: string | null; doc: unknown },
): Promise<{ design: repo.DesignRow; created: boolean }> {
  const id = input.id ?? randomUUID();
  if (input.id) {
    const existing = await repo.getDesign(ctx.db, ownerId, id);
    if (existing) return { design: existing, created: false };
  }
  const doc = await checkDoc(ctx.db, ownerId, input.doc, id);
  if (input.title !== undefined) doc.meta = { ...doc.meta, title: input.title };
  await assertFolder(ctx.db, ownerId, input.folderId);
  const now = ctx.now();
  try {
    const design = await writingFolder(
      insertWithinQuota(ctx.db, ownerId, "designs", (tx) =>
        repo.insertDesign(tx, { id, ownerId, folderId: input.folderId ?? null, title: doc.meta.title, doc, createdAt: now, updatedAt: now }),
      ),
    );
    return { design, created: true };
  } catch (err) {
    if (!input.id || !isUniqueViolation(err)) throw err;
    // A concurrent repeat won the race, or the id belongs to someone else (never say whose).
    const existing = await repo.getDesign(ctx.db, ownerId, id);
    if (existing) return { design: existing, created: false };
    throw conflict("That design id is already taken. Try again with a new one.");
  }
}

/** A save or restore keeps the content it replaces when the newest kept version is older than this, or none exists. */
const VERSION_INTERVAL_MS = 10 * 60_000;
/** Versions kept per design; the oldest are deleted when a new one is kept. */
export const MAX_VERSIONS = 30;

const changedSinceLoad = (currentVersion: number) => conflict("This design changed since you loaded it.", { currentVersion });

/** Keeps the design's current content, every page included, as a version, then prunes the oldest beyond MAX_VERSIONS. */
export async function keepVersion(db: Db, ownerId: string, design: repo.DesignRow, now: Date): Promise<void> {
  const pages = (await listPageRows(db, ownerId, design.id)).map(({ id, position, doc }) => ({ id, position, doc }));
  await repo.insertVersion(db, { designId: design.id, ownerId, version: design.version, title: design.title, doc: design.doc, pages, createdAt: now });
  await repo.pruneVersions(db, ownerId, design.id, MAX_VERSIONS);
}

export async function versionDue(db: Db, ownerId: string, designId: string, now: Date): Promise<boolean> {
  const latest = await repo.latestVersionAt(db, ownerId, designId);
  return latest === undefined || now.getTime() - latest.getTime() > VERSION_INTERVAL_MS;
}

/**
 * One transaction: the row lock serialises saves and restores of a design, so a stale save is refused before it can
 * keep a version. `checkpoint` (Ctrl+S, File > Save) always keeps the content it replaces.
 */
export async function saveDesignDoc(
  ctx: ServiceContext,
  ownerId: string,
  id: string,
  input: { doc: unknown; version: number; checkpoint?: boolean },
): Promise<repo.DesignRow> {
  return ctx.db.transaction(async (tx) => {
    const current = await repo.getDesignForUpdate(tx, ownerId, id);
    if (!current) throw notFound();
    const doc = await checkDoc(tx, ownerId, input.doc, id, { actorId: ctx.actorId });
    if (current.version !== input.version) throw changedSinceLoad(current.version);
    const now = ctx.now();
    if (input.checkpoint || (await versionDue(tx, ownerId, id, now))) await keepVersion(tx, ownerId, current, now);
    const saved = await repo.updateDesignDoc(tx, ownerId, id, input.version, doc, now);
    if (!saved) throw changedSinceLoad(current.version);
    return { ...saved, doc };
  });
}

/** Restoring keeps the content it replaces (always, not only past the interval) and is saved as a new version. */
export async function restoreVersion(ctx: ServiceContext, ownerId: string, designId: string, versionId: string, expectedVersion: number): Promise<repo.DesignRow> {
  return ctx.db.transaction(async (tx) => {
    const current = await repo.getDesignForUpdate(tx, ownerId, designId);
    if (!current) throw notFound();
    if (current.version !== expectedVersion) throw changedSinceLoad(current.version);
    const version = await repo.getVersionRow(tx, ownerId, designId, versionId);
    if (!version) throw notFound();
    // The photos it used may have been deleted since; the same check as a save keeps the design's references valid.
    const doc = await checkDoc(tx, ownerId, version.doc, designId, { actorId: ctx.actorId });
    const pages =
      version.pages === null ? null : await Promise.all(version.pages.map(async (p) => ({ ...p, doc: await checkDoc(tx, ownerId, p.doc, p.id, { actorId: ctx.actorId, designId }) })));
    const now = ctx.now();
    await keepVersion(tx, ownerId, current, now);
    const restored = await repo.updateDesignDoc(tx, ownerId, designId, expectedVersion, doc, now);
    if (!restored) throw changedSinceLoad(current.version);
    if (pages) await replacePages(tx, ownerId, designId, pages, now);
    return { ...restored, doc };
  });
}

/**
 * Puts a version's pages 2..n back in place of the current ones. A page that still exists keeps its id and its version
 * moves forward, so an editor holding the replaced content gets a conflict on its next save instead of overwriting.
 */
async function replacePages(db: Db, ownerId: string, designId: string, pages: { id: string; position: number; doc: Doc }[], now: Date): Promise<void> {
  const before = new Map((await deleteAllPageRows(db, ownerId, designId)).map((row) => [row.id, row.version]));
  for (const page of pages) {
    await insertPageRow(db, { id: page.id, designId, ownerId, position: page.position, doc: page.doc, version: (before.get(page.id) ?? 0) + 1, createdAt: now, updatedAt: now });
  }
}

export async function listVersions(ctx: ServiceContext, ownerId: string, designId: string) {
  if ((await repo.getDesignVersion(ctx.db, ownerId, designId)) === undefined) throw notFound();
  return repo.listVersionRows(ctx.db, ownerId, designId);
}

export async function getVersion(ctx: ServiceContext, ownerId: string, designId: string, versionId: string): Promise<repo.VersionRow> {
  const row = await repo.getVersionRow(ctx.db, ownerId, designId, versionId);
  if (!row) throw notFound();
  return row;
}

export async function updateDesignMeta(
  ctx: ServiceContext,
  ownerId: string,
  id: string,
  patch: { title?: string; folderId?: string | null },
  opts: { withDoc: boolean } = { withDoc: true },
): Promise<Omit<repo.DesignRow, "doc"> & { doc?: Doc }> {
  // A move checks the design and the folder at once; someone else's design still answers 404 before a bad folder's
  // 422. A rename needs no check: the owner-scoped update finds nothing for someone else's design.
  if (patch.folderId) {
    const [version, folderOk] = await Promise.all([repo.getDesignVersion(ctx.db, ownerId, id), folderExists(ctx.db, ownerId, patch.folderId)]);
    if (version === undefined) throw notFound();
    if (!folderOk) throw folderMissing();
  }
  const row = await writingFolder(repo.updateDesignMeta(ctx.db, ownerId, id, patch, ctx.now(), opts));
  if (!row) throw notFound();
  return row;
}

export async function duplicateDesign(ctx: ServiceContext, ownerId: string, id: string): Promise<repo.DesignRow> {
  const copyId = randomUUID();
  const now = ctx.now();
  return ctx.db.transaction(async (tx) => {
    // The shared lock makes a concurrent thumbnail change or delete wait until this copy commits, so it sees the copy.
    const source = await repo.getDesignForShare(tx, ownerId, id);
    if (!source) throw notFound();
    const title = truncate(`Copy of ${source.title}`, LIMITS.titleChars);
    const extraPages = await listPageRows(tx, ownerId, id);
    // The copy gets its extra pages in the same transaction, so a duplicate never loses pages 2..n.
    return insertWithinQuota(tx, ownerId, "designs", async (within) => {
      const copy = await repo.insertDesign(within, {
        id: copyId,
        ownerId,
        folderId: source.folderId,
        title,
        doc: { ...source.doc, id: copyId, meta: { ...source.doc.meta, title } },
        sourceTemplateId: source.sourceTemplateId,
        sourceTemplateVersion: source.sourceTemplateVersion,
        thumbnailAssetId: source.thumbnailAssetId,
        createdAt: now,
        updatedAt: now,
      });
      for (const page of extraPages) {
        await insertPageRow(within, { designId: copyId, ownerId, position: page.position, doc: page.doc, version: 1, createdAt: now, updatedAt: now });
      }
      return copy;
    });
  });
}
