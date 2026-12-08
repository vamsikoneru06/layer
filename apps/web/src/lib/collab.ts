import { request, resolveAssets } from "./api";

/** Browser client for co-editing: invite links, the people on a design, and the editor's live poll. */

export type Role = "owner" | "editor";
export type Person = { userId: string; name: string; role: Role; addedAt: string | null; you: boolean };
export type Invite = { id: string; createdAt: string };
export type Here = { userId: string; name: string; pageId: string };
export type Live = { main: number; pages: { id: string; version: number }[]; here: Here[] };
export type SharedDesign = { id: string; title: string; updatedAt: string; format: string; width: number; height: number; ownerName: string };

/** The address is returned once here; the server keeps only a hash of it. */
export const createInvite = (designId: string) => request<{ id: string; url: string; createdAt: string }>(`/api/designs/${designId}/invites`, { method: "POST" });
export const listInvites = async (designId: string) => (await request<{ items: Invite[] }>(`/api/designs/${designId}/invites`)).items;
export const revokeInvite = (designId: string, inviteId: string) => request<void>(`/api/designs/${designId}/invites/${inviteId}`, { method: "DELETE" });

export const previewInvite = (token: string) => request<{ designId: string; title: string; ownerName: string; joined: boolean }>(`/api/invites/${token}`);
export const acceptInvite = (token: string) => request<{ designId: string }>(`/api/invites/${token}`, { method: "POST" });

export const listPeople = async (designId: string) => (await request<{ items: Person[] }>(`/api/designs/${designId}/members`)).items;
/** The owner removes an editor; an editor passes their own id to leave. */
export const removePerson = (designId: string, userId: string) => request<void>(`/api/designs/${designId}/members/${userId}`, { method: "DELETE" });

/** Says which page this person is on, and returns every page's version and who else is here. */
export const pollLive = (designId: string, pageId: string) => request<Live>(`/api/designs/${designId}/live?${new URLSearchParams({ page: pageId })}`);

/** Signed links for every photo the design uses, including ones the other people on it added. */
export const designAssets = (designId: string) => request<{ assets: { id: string; url: string }[] }>(`/api/designs/${designId}/assets`);

export const listSharedWithMe = async () => (await request<{ items: SharedDesign[] }>("/api/designs/shared")).items;

/**
 * Photo links for a design: the signed-in lookup first, then the design's own list only for photos that lookup can't
 * show (ones other people on the design added).
 */
export const designPhotoLookup = (designId: string) => async (ids: string[]) => {
  const own = await resolveAssets(ids);
  const found = new Set(own.assets.map((a) => a.id));
  const missing = new Set(ids.filter((id) => !found.has(id)));
  if (missing.size === 0) return own;
  const shared = await designAssets(designId).catch(() => ({ assets: [] }));
  return { assets: [...own.assets, ...shared.assets.filter((a) => missing.has(a.id))] };
};
