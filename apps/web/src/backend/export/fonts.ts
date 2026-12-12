import { FONT_FILES } from "./font-manifest";

/** Reads one bundled font file's bytes. The server fetches them from the app's own /fonts folder. */
export type FontLoader = (file: string) => Promise<Uint8Array>;

const cache = new Map<string, Promise<Uint8Array>>();

/** Fetches each font once per server instance; a failed fetch is retried next time. */
export function fontFilesFrom(origin: string): FontLoader {
  return (file) => {
    let hit = cache.get(file);
    if (!hit) {
      hit = fetch(`${origin}/fonts/${file}`).then(async (res) => {
        if (!res.ok) throw new Error(`font ${file} returned ${res.status}`);
        return new Uint8Array(await res.arrayBuffer());
      });
      cache.set(file, hit);
      hit.catch(() => cache.delete(file));
    }
    return hit;
  };
}

/**
 * The bundled file for a text style: the same family and style, with the weight range that holds the weight asked for,
 * or else the nearest one. Italic falls back to the upright face when the family has no italic. Null when the family
 * isn't bundled (the renderer then uses the system font, as the editor does for unknown families).
 */
export function fontFileFor(family: string, weight: number, style: string): string | null {
  const ofFamily = FONT_FILES.filter((f) => f.family === family);
  if (ofFamily.length === 0) return null;
  const styled = ofFamily.filter((f) => f.style === style);
  const candidates = styled.length > 0 ? styled : ofFamily.filter((f) => f.style === "normal");
  if (candidates.length === 0) return null;
  const distance = (f: (typeof candidates)[number]) => (weight < f.weight[0] ? f.weight[0] - weight : weight > f.weight[1] ? weight - f.weight[1] : 0);
  return [...candidates].sort((a, b) => distance(a) - distance(b))[0]!.file;
}

export const familyOf = (file: string): string | undefined => FONT_FILES.find((f) => f.file === file)?.family;
