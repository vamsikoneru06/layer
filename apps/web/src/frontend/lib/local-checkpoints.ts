import { parseDoc, type Doc } from "@vash/schema";

export interface LocalCheckpoint {
  id: string;
  label: string;
  createdAt: number;
  doc: Doc;
}

const KEY_PREFIX = "vash:checkpoints:";
const MAX_CHECKPOINTS = 12;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function listLocalCheckpoints(designId: string): LocalCheckpoint[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = s.getItem(`${KEY_PREFIX}${designId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const r = item as { id?: unknown; label?: unknown; createdAt?: unknown; doc?: unknown };
        if (typeof r.id !== "string" || typeof r.label !== "string" || typeof r.createdAt !== "number") return null;
        const checked = parseDoc(r.doc);
        if (!checked.ok) return null;
        return { id: r.id, label: r.label, createdAt: r.createdAt, doc: checked.doc };
      })
      .filter((x): x is LocalCheckpoint => x !== null);
  } catch {
    return [];
  }
}

export function saveLocalCheckpoint(designId: string, doc: Doc, label?: string): LocalCheckpoint[] {
  const s = storage();
  const next: LocalCheckpoint = {
    id: `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: label?.trim() || `Checkpoint ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
    createdAt: Date.now(),
    doc: structuredClone(doc),
  };
  const updated = [next, ...listLocalCheckpoints(designId)].slice(0, MAX_CHECKPOINTS);
  if (s) {
    try {
      s.setItem(`${KEY_PREFIX}${designId}`, JSON.stringify(updated));
    } catch {
      // Storage quota hit: keep trimmed half
      try {
        s.setItem(`${KEY_PREFIX}${designId}`, JSON.stringify(updated.slice(0, Math.max(1, Math.floor(MAX_CHECKPOINTS / 2)))));
      } catch {
        // Ignore if storage is unavailable
      }
    }
  }
  return updated;
}

export function removeLocalCheckpoint(designId: string, checkpointId: string): LocalCheckpoint[] {
  const s = storage();
  const updated = listLocalCheckpoints(designId).filter((c) => c.id !== checkpointId);
  if (s) {
    try {
      s.setItem(`${KEY_PREFIX}${designId}`, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  }
  return updated;
}
