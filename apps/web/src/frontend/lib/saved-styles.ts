import { styleOf, type Style } from "@vash/engine";
import type { Node, NodeType } from "@vash/schema";

export interface SavedStyleItem {
  id: string;
  name: string;
  previewColor: string;
  style: Style;
}

const KEY = "vash.savedStyles.v1";
const MAX_STYLES = 40;

const listeners = new Set<() => void>();
let cached: SavedStyleItem[] | null = null;

function notify(): void {
  for (const fn of listeners) fn();
}

function previewOf(node: Node): string {
  if (node.type === "shape") {
    if (node.fill?.type === "solid") return node.fill.color;
    if (node.fill?.type === "linear" || node.fill?.type === "radial" || node.fill?.type === "conic") return node.fill.stops[0]?.color ?? "#1D1D1F";
    if (node.fill?.type === "pattern") return node.fill.color;
    if (node.stroke) return node.stroke.color;
    return "#1D1D1F";
  }
  if (node.type === "text") {
    if (node.fill?.type === "solid") return node.fill.color;
    if (node.fill?.type === "linear" || node.fill?.type === "radial" || node.fill?.type === "conic") return node.fill.stops[0]?.color ?? node.color;
    return node.color;
  }
  if (node.type === "chart") return node.colors[0] ?? "#1D1D1F";
  if (node.type === "table") return node.headerFill;
  if (node.glow) return node.glow.color;
  return "#636366";
}

function readStorage(): SavedStyleItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SavedStyleItem =>
        Boolean(x) &&
        typeof x === "object" &&
        typeof x.id === "string" &&
        typeof x.name === "string" &&
        typeof x.previewColor === "string" &&
        x.style &&
        typeof x.style.type === "string" &&
        typeof x.style.fields === "object",
    );
  } catch {
    return [];
  }
}

function writeStorage(next: SavedStyleItem[]): void {
  cached = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage full or disabled; keep the in-memory list for this session.
    }
  }
  notify();
}

export function getSavedStyles(): SavedStyleItem[] {
  if (!cached) cached = readStorage();
  return cached;
}

export function subscribeSavedStyles(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function saveNodeStyle(node: Node, name?: string): SavedStyleItem {
  const label = (name?.trim() || node.name.trim() || `${node.type} style`).slice(0, 40);
  const item: SavedStyleItem = {
    id: `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: label,
    previewColor: previewOf(node),
    style: styleOf(node),
  };
  const next = [item, ...getSavedStyles()].slice(0, MAX_STYLES);
  writeStorage(next);
  return item;
}

export function removeSavedStyle(id: string): void {
  writeStorage(getSavedStyles().filter((s) => s.id !== id));
}

export function stylesForType(list: readonly SavedStyleItem[], type: NodeType): SavedStyleItem[] {
  return list.filter((s) => s.style.type === type);
}
