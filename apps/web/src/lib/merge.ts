import type { Doc } from "@vash/schema";

type Nodes = Doc["nodes"];

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** One side's change wins over no change; when both changed, `mine` wins. */
const pick = <T>(base: T, mine: T, theirs: T): T => (same(mine, base) ? theirs : mine);

/**
 * Three-way merge of one page, for two editors saving the same page: `base` is what this editor last loaded, `theirs`
 * the server's newer copy. Layers only one side changed keep that change; a layer both changed keeps `mine`; a layer
 * one side deleted stays deleted unless the other side changed it (nothing anyone edited is lost). The layer order
 * follows whichever side reordered it (`mine` if both). The result is normalised so every layer is reachable exactly
 * once, which the document validator requires.
 */
export function mergeDocs(base: Doc, mine: Doc, theirs: Doc): Doc {
  const nodes: Nodes = {};
  const ids = new Set([...Object.keys(base.nodes), ...Object.keys(mine.nodes), ...Object.keys(theirs.nodes)]);
  for (const id of ids) {
    const b = base.nodes[id];
    const m = mine.nodes[id];
    const t = theirs.nodes[id];
    if (!b) {
      // Added on one side (ids are unique, so both adding the same id means the same layer: prefer mine).
      const added = m ?? t;
      if (added) nodes[id] = added;
    } else if (m && t) {
      nodes[id] = pick(b, m, t);
    } else if (m && !t) {
      if (!same(m, b)) nodes[id] = m; // they deleted it, I changed it: keep mine
    } else if (t && !m) {
      if (!same(t, b)) nodes[id] = t; // I deleted it, they changed it: keep theirs
    }
  }

  const root = same(mine.root, base.root) ? theirs.root : same(theirs.root, base.root) ? mine.root : [...mine.root, ...theirs.root.filter((id) => !mine.root.includes(id))];

  const merged: Doc = {
    ...theirs,
    meta: { ...theirs.meta, ...changedKeys(base.meta, mine.meta) },
    artboard: { ...theirs.artboard, ...changedKeys(base.artboard, mine.artboard) },
    assets: { ...theirs.assets, ...mine.assets },
    nodes,
    root,
  };
  return normalise(merged);
}

/** The keys of `mine` that differ from `base`, so they override the other side's values. */
function changedKeys<T extends object>(base: T, mine: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(mine) as (keyof T)[]) {
    if (!same(mine[key], base[key])) out[key] = mine[key];
  }
  return out;
}

/**
 * Drops references to missing or already-placed layers (this also breaks any cycle), and puts layers nothing refers
 * to at the top of the page, so the result passes the validator's "reachable exactly once" rule.
 */
export function normalise(doc: Doc): Doc {
  const nodes: Nodes = { ...doc.nodes };
  const seen = new Set<string>();
  const place = (id: string): boolean => {
    const node = nodes[id];
    if (!node || seen.has(id)) return false;
    seen.add(id);
    if (node.type === "group") {
      const children = node.children.filter(place);
      if (children.length !== node.children.length) nodes[id] = { ...node, children };
    }
    return true;
  };
  const root = doc.root.filter(place);
  for (const id of Object.keys(nodes)) {
    if (!seen.has(id) && place(id)) root.push(id);
  }
  return { ...doc, nodes, root };
}
