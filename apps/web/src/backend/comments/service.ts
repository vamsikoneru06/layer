import { getDesignVersion } from "../designs/repository";
import type { Db } from "../../database/types";
import { notFound, unprocessable } from "../http/problem";
import { openShare } from "../shares/service";
import { type CommentRow, deleteComment, insertComment, listAllComments, listVisibleComments, reportComment, restoreComment } from "./repository";

export const COMMENT_LIMITS = { nameChars: 40, bodyChars: 500 } as const;

/** Characters, counted as people count them (an emoji is one). */
const charCount = (text: string) => Array.from(text).length;
const hasControl = (text: string, allowNewlines: boolean) => Array.from(text).some((ch) => /\p{Cc}/u.test(ch) && !(allowNewlines && ch === "\n"));

export interface CommentInput {
  name: string;
  body: string;
}

/** Trims both fields, then checks length and that the text is plain: no control characters except line breaks in the comment. */
export function validateComment(input: CommentInput): { authorName: string; body: string } {
  const authorName = input.name.trim();
  const body = input.body.trim();
  const nameLength = charCount(authorName);
  if (nameLength < 1 || nameLength > COMMENT_LIMITS.nameChars) {
    throw unprocessable(`Enter a name of 1 to ${COMMENT_LIMITS.nameChars} characters.`);
  }
  if (hasControl(authorName, false)) throw unprocessable("The name can't contain line breaks or other control characters.");
  const bodyLength = charCount(body);
  if (bodyLength < 1 || bodyLength > COMMENT_LIMITS.bodyChars) {
    throw unprocessable(`Write a comment of 1 to ${COMMENT_LIMITS.bodyChars} characters.`);
  }
  if (hasControl(body, true)) throw unprocessable("The comment can't contain control characters. Line breaks are fine.");
  return { authorName, body };
}

const view = (c: CommentRow) => ({ id: c.id, authorName: c.authorName, body: c.body, createdAt: c.createdAt.toISOString() });

/** Visitors with a live link. A revoked or unknown link is 410 or 404, from openShare. */
export async function postCommentOnShare(ctx: { db: Db; now: () => Date }, token: string, input: CommentInput) {
  const { design } = await openShare(ctx.db, token);
  const { authorName, body } = validateComment(input);
  const row = await insertComment(ctx.db, { designId: design.id, ownerId: design.ownerId, authorName, body, now: ctx.now() });
  return view(row);
}

export async function listShareComments(db: Db, token: string) {
  const { design } = await openShare(db, token);
  return { comments: (await listVisibleComments(db, design.id)).map(view) };
}

/** Hides the comment from the public list at once. 404 when it isn't on the design the link opens. */
export async function reportShareComment(ctx: { db: Db; now: () => Date }, token: string, commentId: string): Promise<void> {
  const { design } = await openShare(ctx.db, token);
  if (!(await reportComment(ctx.db, design.id, commentId, ctx.now()))) throw notFound();
}

/** The owner's view. 404 for a design that isn't theirs, so other people's designs look like missing ones. */
async function ownDesign(db: Db, ownerId: string, designId: string): Promise<void> {
  if ((await getDesignVersion(db, ownerId, designId)) === undefined) throw notFound();
}

export async function listOwnerComments(db: Db, ownerId: string, designId: string) {
  await ownDesign(db, ownerId, designId);
  const rows = await listAllComments(db, designId);
  return { comments: rows.map((c) => ({ ...view(c), reportedAt: c.reportedAt?.toISOString() ?? null })) };
}

export async function removeOwnerComment(db: Db, ownerId: string, designId: string, commentId: string): Promise<void> {
  await ownDesign(db, ownerId, designId);
  if (!(await deleteComment(db, designId, commentId))) throw notFound();
}

export async function restoreOwnerComment(db: Db, ownerId: string, designId: string, commentId: string): Promise<void> {
  await ownDesign(db, ownerId, designId);
  if (!(await restoreComment(db, designId, commentId))) throw notFound();
}
