import type { NodeId } from "@vash/schema";

const KEY_PREFIX = "vash:layer-notes:";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readLayerNotes(designId: string): Record<NodeId, string> {
  const s = storage();
  if (!s) return {};
  try {
    const raw = s.getItem(`${KEY_PREFIX}${designId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<NodeId, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v.trim()) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeLayerNote(designId: string, nodeId: NodeId, note: string): Record<NodeId, string> {
  const notes = readLayerNotes(designId);
  const trimmed = note.trim();
  if (trimmed) notes[nodeId] = trimmed;
  else delete notes[nodeId];
  const s = storage();
  if (s) {
    try {
      s.setItem(`${KEY_PREFIX}${designId}`, JSON.stringify(notes));
    } catch {
      // Ignore storage errors
    }
  }
  return notes;
}
