import { and, eq, isNull, or, sql } from "drizzle-orm";
import { designMembers, designs } from "../../database/schema";
import type { Db } from "../../database/types";
import { forbidden, notFound } from "../http/problem";

export type Role = "owner" | "editor";

/** Who may work on a design: its owner, and the editors the owner let in. `ownerId` is the design's real owner. */
export interface Access {
  ownerId: string;
  role: Role;
}

/**
 * The caller's access to a design they own or edit, or 404 for anyone else (never 403, so ids don't leak) and for one in Trash. Services
 * then filter by `ownerId` as before; row-level security lets an editor's queries through (migration 0013).
 */
export async function editAccess(db: Db, userId: string, designId: string): Promise<Access> {
  const member = sql`exists (select 1 from ${designMembers} where ${designMembers.designId} = ${designs.id} and ${designMembers.userId} = ${userId})`;
  const [row] = await db
    .select({ ownerId: designs.ownerId })
    .from(designs)
    .where(and(eq(designs.id, designId), isNull(designs.deletedAt), or(eq(designs.ownerId, userId), member)));
  if (!row) throw notFound();
  return { ownerId: row.ownerId, role: row.ownerId === userId ? "owner" : "editor" };
}

/** For actions only the owner may take (delete, folders, links, editors): 404 to strangers, 403 to editors. */
export async function ownerAccess(db: Db, userId: string, designId: string): Promise<Access> {
  const access = await editAccess(db, userId, designId);
  if (access.role !== "owner") throw forbidden("Only the design's owner can do this.");
  return access;
}
