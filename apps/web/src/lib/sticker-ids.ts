function fnv1a(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The id of a generated library sticker, from its file path under `/stickers` (for example
 * `a/party-popper`). It depends only on the path, so adding or reordering stickers never changes the
 * id a saved design uses. A v4-formatted UUID like the hand-drawn stickers' ids (which use 8000).
 */
export function libraryStickerId(path: string): string {
  const hi = fnv1a(path, 2166136261).toString(16).padStart(8, "0");
  const lo = (fnv1a(path, 0x5bd1e995) & 0xffff).toString(16).padStart(4, "0");
  return `a571c4e0-0000-4000-8001-${hi}${lo}`;
}
