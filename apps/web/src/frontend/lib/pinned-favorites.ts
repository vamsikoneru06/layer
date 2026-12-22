const KEY = "vash:pinned-shapes";
const DEFAULT_PINS = ["gear", "squircle", "callout", "seal"] as const;

export function readPinnedShapes(): string[] {
  try {
    if (typeof window === "undefined") return [...DEFAULT_PINS];
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [...DEFAULT_PINS];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, 8) : [...DEFAULT_PINS];
  } catch {
    return [...DEFAULT_PINS];
  }
}

export function togglePinnedShape(id: string): string[] {
  const cur = readPinnedShapes();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur].slice(0, 8);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
