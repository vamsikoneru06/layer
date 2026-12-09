import { DEFAULT_EDITOR_PREFS, type EditorPrefs } from "@vash/engine";
import { useSyncExternalStore } from "react";

/**
 * Editor preferences kept in this browser only (localStorage). They are never sent to the server. Stored
 * values are validated on every read, so a hand-edited or old value falls back to the defaults.
 */

export type { EditorPrefs };

export const EDITOR_PREFS_KEY = "vash:editor-prefs";
export const NUDGE_STEPS = [1, 2, 5, 10] as const;
export const GRID_SIZE_MIN = 8;
export const GRID_SIZE_MAX = 200;

const isBool = (v: unknown): v is boolean => typeof v === "boolean";

/** Clamps a grid spacing to the allowed range, rounded to whole artboard units. */
export function clampGridSize(n: number): number {
  return Math.min(GRID_SIZE_MAX, Math.max(GRID_SIZE_MIN, Math.round(n)));
}

/** Any value in, a complete valid preference set out. Unknown fields are dropped. */
export function parseEditorPrefs(raw: unknown): EditorPrefs {
  const o: Partial<Record<keyof EditorPrefs, unknown>> = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_EDITOR_PREFS;
  return {
    snapping: isBool(o.snapping) ? o.snapping : d.snapping,
    nudgeStep: NUDGE_STEPS.find((s) => s === o.nudgeStep) ?? d.nudgeStep,
    showGrid: isBool(o.showGrid) ? o.showGrid : d.showGrid,
    gridSize: typeof o.gridSize === "number" && Number.isFinite(o.gridSize) ? clampGridSize(o.gridSize) : d.gridSize,
    showSafeArea: isBool(o.showSafeArea) ? o.showSafeArea : d.showSafeArea,
  };
}

/** The saved preferences from a storage object, or the defaults when there are none or they can't be read. */
export function readEditorPrefs(storage: Pick<Storage, "getItem"> | null): EditorPrefs {
  try {
    const raw = storage?.getItem(EDITOR_PREFS_KEY);
    return parseEditorPrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return parseEditorPrefs(null);
  }
}

/** The current preferences with `patch` applied, validated. */
export function mergeEditorPrefs(current: EditorPrefs, patch: Partial<EditorPrefs>): EditorPrefs {
  return parseEditorPrefs({ ...current, ...patch });
}

const browserStorage = (): Storage | null => (typeof window === "undefined" ? null : window.localStorage);

// One shared snapshot, so every reader sees the same object until something changes (useSyncExternalStore).
let snapshot: EditorPrefs | null = null;
const listeners = new Set<() => void>();

function current(): EditorPrefs {
  snapshot ??= readEditorPrefs(browserStorage());
  return snapshot;
}

function notify(): void {
  for (const listener of listeners) listener();
}

// Another tab changed the preferences (or cleared storage): take its value.
function onStorage(e: StorageEvent): void {
  if (e.key !== null && e.key !== EDITOR_PREFS_KEY) return;
  snapshot = readEditorPrefs(browserStorage());
  notify();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** Saves a change (only the keys given) and tells every open editor and settings view. Browser only. */
export function setEditorPrefs(patch: Partial<EditorPrefs>): EditorPrefs {
  snapshot = mergeEditorPrefs(current(), patch);
  try {
    browserStorage()?.setItem(EDITOR_PREFS_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage is full or blocked: the change still applies for this page.
  }
  notify();
  return snapshot;
}

/** The editor preferences, re-rendering when they change here or in another tab. */
export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(subscribe, current, () => DEFAULT_EDITOR_PREFS);
}
