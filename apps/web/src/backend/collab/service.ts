import { referencedAssetIds, type Doc } from "@vash/schema";
import { and, count, eq, isNull } from "drizzle-orm";
import { findResolvableAssets } from "../assets/repository";
import { signAssets } from "../assets/service";
import { designInvites, designs, user } from "../../database/schema";
import type { Db } from "../../database/types";
import { outsideUserScope } from "../../database/user-scope";
import { listPageRows } from "../designs/pages-repository";
import { getDesign } from "../designs/repository";
import { isUuid } from "../http/ids";
import { HttpError, notFound, unprocessable } from "../http/problem";
import { hashToken, newShareToken, SHARE_TOKEN } from "../shares/repository";
import type { ObjectStorage } from "../storage/types";
import * as repo from "./repository";

export const COLLAB_LIMITS = {
  /** Keeps every active invite on one page of the owner's list, like share links. */
  activeInvitesPerDesign: 20,
  /** Polling and merging stay workable for a small group. */
  editorsPerDesign: 10,
  /** Someone not seen for this long has closed the design (the editor polls every 2 to 15 seconds). */
  presenceSeconds: 30,
} as const;

interface Ctx {
  db: Db;
  now: () => Date;
}

export async function createInvite(ctx: Ctx, ownerId: string, designId: string) {
  const token = newShareToken();
  const invite = await ctx.db.transaction(async (tx) => {
    // Locks the design, so two creates at the cap can't both pass the count.
    const [design] = await tx
      .select({ id: designs.id })
      .from(designs)
      .where(and(eq(designs.id, designId), eq(designs.ownerId, ownerId)))
      .for("no key update");
    if (!design) throw notFound();
    const [active] = await tx.select({ n: count() }).from(designInvites).where(and(eq(designInvites.designId, designId), isNull(designInvites.revokedAt)));
    if ((active?.n ?? 0) >= COLLAB_LIMITS.activeInvitesPerDesign) {
      throw unprocessable(`A design can have at most ${COLLAB_LIMITS.activeInvitesPerDesign} active invite links. Turn one off to make a new one.`, {
        limit: COLLAB_LIMITS.activeInvitesPerDesign,
      });
    }
    return repo.insertInvite(tx, { designId, createdBy: ownerId, tokenHash: hashToken(token), now: ctx.now() });
  });
  return { invite, token };
}

/** 404 for a token that never existed; 410 for a turned-off one, so the page can say so. Reads in system scope. */
async function openInvite(db: Db, token: string) {
  if (!SHARE_TOKEN.test(token)) throw notFound();
  const found = await outsideUserScope(() => repo.findInviteByTokenHash(db, hashToken(token)));
  if (!found) throw notFound();
  if (found.invite.revokedAt) throw new HttpError(410, "Gone", "This invite link has been turned off by the design's owner.");
  return found;
}

/** What the invite page shows before the user joins: the design's title and who owns it. */
export async function previewInvite(ctx: Ctx, userId: string, token: string) {
  const found = await openInvite(ctx.db, token);
  const joined = found.ownerId === userId || (await outsideUserScope(() => repo.isMember(ctx.db, found.designId, userId)));
  return { designId: found.designId, title: found.title, ownerName: found.ownerName, joined };
}

/**
 * Joins the design as an editor. The token is the permission, so the insert runs in system scope (there is no insert
 * policy on design_members). Joining twice, or the owner opening their own link, changes nothing.
 */
export async function acceptInvite(ctx: Ctx, userId: string, token: string) {
  const found = await openInvite(ctx.db, token);
  if (found.ownerId === userId) return { designId: found.designId };
  await outsideUserScope(() =>
    ctx.db.transaction(async (tx) => {
      // Locks the design, so two joins at the cap can't both pass the count.
      await tx.select({ id: designs.id }).from(designs).where(eq(designs.id, found.designId)).for("no key update");
      if (await repo.isMember(tx, found.designId, userId)) return;
      if ((await repo.countMembers(tx, found.designId)) >= COLLAB_LIMITS.editorsPerDesign) {
        throw unprocessable(`A design can have at most ${COLLAB_LIMITS.editorsPerDesign} editors. Ask the owner to remove someone first.`, {
          limit: COLLAB_LIMITS.editorsPerDesign,
        });
      }
      await repo.addMember(tx, found.designId, userId, ctx.now());
    }),
  );
  return { designId: found.designId };
}

/** The owner first, then editors in the order they joined. */
export async function listPeople(ctx: Ctx, ownerId: string, designId: string) {
  const [owner, members] = await Promise.all([
    outsideUserScope(() => ownerName(ctx.db, ownerId)),
    repo.listMembers(ctx.db, designId),
  ]);
  return [
    { userId: ownerId, name: owner, role: "owner" as const, addedAt: null },
    ...members.map((m) => ({ userId: m.userId, name: m.name, role: "editor" as const, addedAt: m.addedAt.toISOString() })),
  ];
}

async function ownerName(db: Db, ownerId: string): Promise<string> {
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, ownerId));
  return row?.name ?? "";
}

/** Writes the caller's presence and returns every page's version plus who else is here, for the editor's poll. */
export async function live(ctx: Ctx, userId: string, ownerId: string, designId: string, pageId: string) {
  const now = ctx.now();
  await repo.upsertPresence(ctx.db, { designId, userId, pageId, now });
  const since = new Date(now.getTime() - COLLAB_LIMITS.presenceSeconds * 1000);
  const [versions, here] = await Promise.all([repo.pageVersions(ctx.db, ownerId, designId), repo.listPresence(ctx.db, designId, userId, since)]);
  if (versions.main === undefined) throw notFound();
  return {
    main: versions.main,
    pages: versions.pages,
    here: here.map((h) => ({ userId: h.userId, name: h.name, pageId: h.pageId })),
  };
}

/** The photo ids every page of a design references. */
export async function designAssetIds(db: Db, ownerId: string, designId: string, firstPage?: Doc): Promise<string[]> {
  const main = firstPage ?? (await getDesign(db, ownerId, designId))?.doc;
  if (!main) return [];
  const extra = await listPageRows(db, ownerId, designId);
  return [...new Set([main, ...extra.map((p) => p.doc)].flatMap((doc) => [...referencedAssetIds(doc)]))].filter(isUuid).map((id) => id.toLowerCase());
}

/**
 * Signed links for every photo a design uses: system and public ones, plus the private photos of its owner and its
 * current editors, so everyone working on (or shown) the design sees the same pictures. The caller has checked access.
 */
export async function resolveDesignAssets(
  ctx: Ctx & { storage: ObjectStorage | null },
  viewerId: string | null,
  ownerId: string,
  designId: string,
  ids: string[],
) {
  if (ids.length === 0) return [];
  const [open, people] = await Promise.all([
    findResolvableAssets(ctx.db, viewerId, ids),
    outsideUserScope(() => repo.findDesignPeopleAssets(ctx.db, designId, ownerId, ids)),
  ]);
  const rows = new Map([...open, ...people].map((a) => [a.id, a]));
  return signAssets(ctx, [...rows.values()]);
}
