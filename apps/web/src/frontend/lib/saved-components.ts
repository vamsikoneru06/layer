import type { EditorCore } from "@vash/engine";
import { newNodeId } from "@vash/engine";
import type { Doc, Node, NodeId } from "@vash/schema";

const KEY = "vash:saved-components";
const MAX = 16;

export interface SavedComponent {
  id: string;
  name: string;
  nodes: Node[];
  rootIndex: number;
  kind: Node["type"];
}

const listeners = new Set<() => void>();
let cache: SavedComponent[] | null = null;

function notify() {
  cache = null;
  for (const fn of listeners) fn();
}

export function subscribeSavedComponents(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSavedComponents(): SavedComponent[] {
  if (cache) return cache;
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as SavedComponent[]) : [];
    return cache;
  } catch {
    return [];
  }
}

function collectSubtree(doc: Doc, id: NodeId, out: Node[]): void {
  const n = doc.nodes[id];
  if (!n) return;
  out.push(structuredClone(n));
  if (n.type === "group") {
    for (const cid of n.children) collectSubtree(doc, cid, out);
  }
}

/** Saves the selected top-level layer (including any group children) into local reusable components. */
export function saveNodeComponent(doc: Doc, id: NodeId, customName?: string): SavedComponent | null {
  const root = doc.nodes[id];
  if (!root) return null;
  const nodes: Node[] = [];
  collectSubtree(doc, id, nodes);
  if (nodes.length === 0) return null;
  const item: SavedComponent = {
    id: `cmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: (customName ?? root.name).trim() || root.name,
    nodes,
    rootIndex: 0,
    kind: root.type,
  };
  const next = [item, ...getSavedComponents()].slice(0, MAX);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      return null;
    }
  }
  notify();
  return item;
}

export function removeSavedComponent(id: string): void {
  const next = getSavedComponents().filter((c) => c.id !== id);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      return;
    }
  }
  notify();
}

/** Instantiates a saved component onto the current page with fresh node IDs centred on the artboard. */
export function insertSavedComponent(core: EditorCore, cmp: SavedComponent): boolean {
  const idMap = new Map<NodeId, NodeId>();
  for (const n of cmp.nodes) idMap.set(n.id, newNodeId());
  const clones = cmp.nodes.map((n, idx) => {
    const clone = structuredClone(n);
    clone.id = idMap.get(n.id)!;
    if (clone.type === "group") {
      clone.children = clone.children.map((cid) => idMap.get(cid) ?? cid);
    }
    if (idx === cmp.rootIndex) {
      clone.transform = {
        ...clone.transform,
        x: Math.round(core.doc.artboard.width / 2),
        y: Math.round(core.doc.artboard.height / 2),
      };
    }
    return clone;
  });
  const ok = core.dispatch({ type: "insert", nodes: clones, parent: null, index: core.doc.root.length });
  if (ok) {
    core.select([clones[0]!.id]);
    core.setChrome({ notice: `Inserted component "${cmp.name}".` });
  }
  return ok;
}
