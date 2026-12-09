import { useSyncExternalStore } from "react";

/**
 * Two lists of sticker ids kept in this browser only (localStorage) and never sent to the server: the
 * stickers last added (newest first) and the ones starred as favourites (newest first). Ids that no longer
 * match a bundled sticker are dropped by the panel, not here.
 */

export const RECENT_STICKERS_KEY = "vash:recent-stickers";
export const FAVOURITE_STICKERS_KEY = "vash:favourite-stickers";
export const RECENT_MAX = 12;
export const FAVOURITE_MAX = 200;

const ID = /^[0-9a-f-]{36}$/;

/** Any value in, a clean list out: unique sticker ids, at most `max`. */
export function parseIds(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((v): v is string => typeof v === "string" && ID.test(v)))].slice(0, max);
}

/** `id` moved to the front of `list`, without repeats or going over `max`. */
export function pushId(list: readonly string[], id: string, max: number): string[] {
  return parseIds([id, ...list.filter((v) => v !== id)], max);
}

/** `id` added to the front of `list` when it's missing, removed when it's there. */
export function toggleId(list: readonly string[], id: string, max: number): string[] {
  return list.includes(id) ? list.filter((v) => v !== id) : pushId(list, id, max);
}

const EMPTY: string[] = [];

/** A list saved under `key`, shared by every reader in this tab and kept in step with other tabs. */
function idListStore(key: string, max: number) {
  let snapshot: string[] | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const l of listeners) l();
  };

  const read = (): string[] => {
    try {
      const raw = window.localStorage.getItem(key);
      return parseIds(raw ? JSON.parse(raw) : null, max);
    } catch {
      return EMPTY;
    }
  };
  const current = () => (snapshot ??= read());

  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== key) return;
    snapshot = read();
    notify();
  };
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  };

  /** Replaces the list (browser only). */
  const set = (next: string[]) => {
    snapshot = next;
    try {
      if (next.length) window.localStorage.setItem(key, JSON.stringify(next));
      else window.localStorage.removeItem(key);
    } catch {
      // Storage is full or blocked: the list still updates for this page.
    }
    notify();
  };

  return {
    current,
    set,
    useList: (): readonly string[] => useSyncExternalStore(subscribe, current, () => EMPTY),
  };
}

const recent = idListStore(RECENT_STICKERS_KEY, RECENT_MAX);
const favourites = idListStore(FAVOURITE_STICKERS_KEY, FAVOURITE_MAX);

/** Records that a sticker was added. Browser only. */
export const rememberSticker = (id: string) => recent.set(pushId(recent.current(), id, RECENT_MAX));
/** Forgets the recent stickers. Browser only. */
export const clearRecentStickers = () => recent.set([]);
/** Stars a sticker, or un-stars it. Browser only. */
export const toggleFavouriteSticker = (id: string) => favourites.set(toggleId(favourites.current(), id, FAVOURITE_MAX));

/** The recent sticker ids, newest first, re-rendering when they change here or in another tab. */
export const useRecentStickers = recent.useList;
/** The favourite sticker ids, newest first, re-rendering when they change here or in another tab. */
export const useFavouriteStickers = favourites.useList;
