import { request } from "./api";

/** Comments on a shared design. The server lists the newest 200 visible comments, newest first. */
export type ShareComment = { id: string; authorName: string; body: string; createdAt: string };
export type OwnerComment = ShareComment & { reportedAt: string | null };

export const COMMENT_NAME_MAX = 40;
export const COMMENT_BODY_MAX = 500;
/** The server lists at most this many comments, newest first (see server/comments/repository.ts). */
export const COMMENT_LIST_MAX = 200;

export const listShareComments = (token: string) => request<{ comments: ShareComment[] }>(`/api/shared/${token}/comments`);

export const postShareComment = (token: string, input: { name: string; body: string }) =>
  request<ShareComment>(`/api/shared/${token}/comments`, { method: "POST", json: input });

export const reportShareComment = (token: string, commentId: string) =>
  request<void>(`/api/shared/${token}/comments/${commentId}/report`, { method: "POST" });

export const listOwnerComments = (designId: string) => request<{ comments: OwnerComment[] }>(`/api/designs/${designId}/comments`);

export const deleteOwnerComment = (designId: string, commentId: string) =>
  request<void>(`/api/designs/${designId}/comments/${commentId}`, { method: "DELETE" });

export const restoreOwnerComment = (designId: string, commentId: string) =>
  request<void>(`/api/designs/${designId}/comments/${commentId}/restore`, { method: "POST" });

/** "30 Oct 2026, 14:05" in the reader's time zone, 24-hour clock. */
export function commentTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}
