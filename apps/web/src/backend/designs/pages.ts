import { randomUUID } from "node:crypto";
import type { Doc } from "@vash/schema";
import type { Db } from "../../database/types";
import { conflict, notFound, unprocessable } from "../http/problem";
import { checkDoc, keepVersion, versionDue, type ServiceContext } from "./service";
import * as pages from "./pages-repository";
import * as repo from "./repository";

/** Pages per design, the first page included. Each page is a full document, so the cap bounds a design's size. */
export const PAGE_LIMITS = { perDesign: 20 } as const;

/** The id of a design's first page in every API response: that page is the design's own document. */
export const MAIN_PAGE = "main";

export interface PageView {
  id: string;
  position: number;
  version: number;
  doc: Doc;
}

const mainView = (design: repo.DesignRow): PageView => ({ id: MAIN_PAGE, position: 1, version: design.version, doc: design.doc });
const rowView = (row: Pick<pages.PageRow, "id" | "position" | "version" | "doc">): PageView => ({ id: row.id, position: row.position, version: row.version, doc: row.doc });

const changedSinceLoad = (currentVersion: number) => conflict("This page changed since you loaded it.", { currentVersion });

async function ownedDesign(db: Db, ownerId: string, designId: string): Promise<repo.DesignRow> {
  const design = await repo.getDesign(db, ownerId, designId);
  if (!design) throw notFound();
  return design;
}

/** The first page, then the rest by position. */
export async function listPages(ctx: ServiceContext, ownerId: string, designId: string): Promise<PageView[]> {
  const design = await ownedDesign(ctx.db, ownerId, designId);
  const rows = await pages.listPageRows(ctx.db, ownerId, designId);
  return [mainView(design), ...rows.map(rowView)];
}

export async function getPage(ctx: ServiceContext, ownerId: string, designId: string, pageId: string): Promise<PageView> {
  if (pageId === MAIN_PAGE) return mainView(await ownedDesign(ctx.db, ownerId, designId));
  const row = await pages.getPageRow(ctx.db, ownerId, designId, pageId);
  if (!row) throw notFound();
  return rowView(row);
}

/**
 * A new page gets the first page's artboard, whatever the client sends. Without a document it is blank: the same
 * artboard and meta, nothing on it. The count and the next position are taken under the design's row lock.
 */
export async function createPage(ctx: ServiceContext, ownerId: string, designId: string, input: { doc?: unknown }): Promise<PageView> {
  return ctx.db.transaction(async (tx) => {
    const design = await pages.lockDesign(tx, ownerId, designId);
    if (!design) throw notFound();
    const total = 1 + (await pages.countPageRows(tx, ownerId, designId));
    if (total >= PAGE_LIMITS.perDesign) {
      throw unprocessable(`A design can have at most ${PAGE_LIMITS.perDesign} pages. Delete a page to make room.`, { limit: PAGE_LIMITS.perDesign });
    }
    const id = randomUUID();
    const { artboard, meta, kind, schemaVersion } = design.doc;
    const doc: Doc =
      input.doc === undefined
        ? { schemaVersion, id, kind, meta: { ...meta }, artboard: { ...artboard }, root: [], nodes: {}, assets: {}, video: null }
        : { ...(await checkDoc(tx, ownerId, input.doc, id, { actorId: ctx.actorId, designId })), artboard: { ...artboard } };
    const position = (await pages.highestPosition(tx, designId)) + 1;
    const now = ctx.now();
    const row = await pages.insertPageRow(tx, { id, designId, ownerId, position, doc, createdAt: now, updatedAt: now });
    await pages.touchDesign(tx, ownerId, designId, now);
    return rowView(row);
  });
}

/**
 * Saves a page 2..n. The first page is saved with the design itself (PUT /api/designs/:id). The design's row is locked
 * first, as a design save or restore locks it, so a page save and a restore never wait on each other's rows. A page
 * save keeps a version of the whole design on the same terms as a design save: when one is due, or on `checkpoint`.
 */
export async function savePage(
  ctx: ServiceContext,
  ownerId: string,
  designId: string,
  pageId: string,
  input: { doc: unknown; version: number; checkpoint?: boolean },
): Promise<PageView> {
  if (pageId === MAIN_PAGE) throw unprocessable("The first page is saved with the design. Save it with PUT /api/designs/{id}.");
  return ctx.db.transaction(async (tx) => {
    const design = await pages.lockDesign(tx, ownerId, designId);
    if (!design) throw notFound();
    const current = await pages.getPageRowForUpdate(tx, ownerId, designId, pageId);
    if (!current) throw notFound();
    const doc = await checkDoc(tx, ownerId, input.doc, pageId, { actorId: ctx.actorId, designId });
    if (current.version !== input.version) throw changedSinceLoad(current.version);
    const now = ctx.now();
    if (input.checkpoint || (await versionDue(tx, ownerId, designId, now))) await keepVersion(tx, ownerId, design, now);
    const saved = await pages.updatePageDoc(tx, ownerId, designId, pageId, input.version, doc, now);
    if (!saved) throw changedSinceLoad(current.version);
    await pages.touchDesign(tx, ownerId, designId, now);
    return rowView(saved);
  });
}

/** Locks the design first, for the same reason as a save. */
export async function deletePage(ctx: ServiceContext, ownerId: string, designId: string, pageId: string): Promise<void> {
  if (pageId === MAIN_PAGE) throw unprocessable("The first page can't be deleted. It is the design itself; delete the design instead.");
  await ctx.db.transaction(async (tx) => {
    if (!(await pages.lockDesign(tx, ownerId, designId))) throw notFound();
    if (!(await pages.deletePageRow(tx, ownerId, designId, pageId))) throw notFound();
    await pages.touchDesign(tx, ownerId, designId, ctx.now());
  });
}
