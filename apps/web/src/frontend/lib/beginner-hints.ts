import { useSyncExternalStore } from "react";

const KEY = "vash:beginner-hints";
const listeners = new Set<() => void>();

export function readBeginnerHints(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setBeginnerHints(on: boolean): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      // ignore storage quota errors
    }
  }
  for (const fn of listeners) fn();
}

export function subscribeBeginnerHints(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Reactive preference controlling inline What/Why/How beginner cards in the editor. */
export function useBeginnerHints(): boolean {
  return useSyncExternalStore(subscribeBeginnerHints, readBeginnerHints, () => true);
}
