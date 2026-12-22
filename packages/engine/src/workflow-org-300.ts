import type { Doc, Node, NodeId } from "@vash/schema";
import type { Command } from "./commands";
import type { EditMode } from "./policy";
import { checked, refuse, type Plan } from "./selection-utils";

/** Infers a clear human-readable name from a node's content, geometry, or dimensions. */
export function suggestMeaningfulLayerName(node: Node): string {
  if (node.type === "text") {
    const firstLine = node.content.trim().split(/\r?\n/)[0]?.trim() ?? "";
    const snippet = firstLine.slice(0, 22);
    if (!snippet) return "Empty Text";
    return node.size >= 36 ? `Heading: ${snippet}` : `Copy: ${snippet}`;
  }
  if (node.type === "frame") return node.content ? "Photo Frame" : "Empty Photo Slot";
  if (node.type === "chart") return `${node.chart.toUpperCase()} Chart`;
  if (node.type === "table") return `Table (${node.rows.length}r)`;
  if (node.type === "group") return `Group (${node.children.length})`;
  if (node.type === "sticker") return "Sticker Layer";
  if (node.geometry.kind === "ellipse") return Math.abs(node.width - node.height) < 4 ? "Circle" : "Ellipse";
  if (node.geometry.kind === "polygon") return `Polygon (${node.geometry.sides})`;
  if (node.geometry.kind === "path") return "Vector Path";
  return node.width > node.height * 2 ? "Banner / Strip" : "Rectangle";
}

/** Auto-renames generic or unnamed layers across the document using their semantic role. */
export function planAutoNameLayers(doc: Doc, mode: EditMode): Plan {
  const genericRe = /^(Layer|Shape|Rect|Circle|Ellipse|Text|Frame|Sticker|Group|Path|Untitled|Clip|Grid cell)(\s*\d+)?$/i;
  const cmds: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (!genericRe.test(node.name.trim()) && node.name.trim().length > 1) continue;
    const next = suggestMeaningfulLayerName(node);
    if (next !== node.name) cmds.push({ type: "update", id: node.id, patch: { name: next } });
  }
  if (cmds.length === 0) return refuse("Every layer already has a descriptive name.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Auto-named ${cmds.length} layers.`);
}

/** Reorders root layers in the canvas stack cleanly by Y coordinate, title, or layer kind. */
export function planSortRootLayers(doc: Doc, order: "y" | "alpha" | "kind", mode: EditMode): Plan {
  if (doc.root.length < 2) return refuse("Need at least 2 layers to sort stack order.");
  const desired = [...doc.root].sort((a, b) => {
    const na = doc.nodes[a];
    const nb = doc.nodes[b];
    if (!na || !nb) return 0;
    if (order === "alpha") return na.name.localeCompare(nb.name);
    if (order === "kind") return na.type.localeCompare(nb.type) || na.name.localeCompare(nb.name);
    return na.transform.y - nb.transform.y || na.transform.x - nb.transform.x;
  });
  const cmds: Command[] = [];
  const sim = [...doc.root];
  for (let targetIdx = 0; targetIdx < desired.length; targetIdx++) {
    const id = desired[targetIdx]!;
    const curIdx = sim.indexOf(id);
    if (curIdx !== targetIdx && curIdx >= 0) {
      sim.splice(curIdx, 1);
      sim.splice(targetIdx, 0, id);
      cmds.push({ type: "reorder", id, index: targetIdx });
    }
  }
  if (cmds.length === 0) return refuse("Layer stack is already in that order.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Sorted layers by ${order}.`);
}

/** Toggles visibility off for all non-selected root layers ("Isolate selection"), or restores if none hidden. */
export function planIsolateSelection(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  if (selection.length === 0) return refuse("Select layer(s) to isolate.");
  const keep = new Set(selection);
  const cmds: Command[] = [];
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (!n) continue;
    const shouldShow = keep.has(id);
    if (n.visible !== shouldShow) cmds.push({ type: "update", id, patch: { visible: shouldShow } });
  }
  if (cmds.length === 0) return refuse("Selection is already isolated.");
  return checked(doc, { type: "batch", commands: cmds }, mode, selection, "Isolated selected layers.");
}

/** Reveals every hidden node in the document. */
export function planRevealAllLayers(doc: Doc, mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (!node.visible) cmds.push({ type: "update", id: node.id, patch: { visible: true } });
  }
  if (cmds.length === 0) return refuse("All layers are already visible.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Revealed ${cmds.length} hidden layers.`);
}

/** Unlocks all layers cleanly across the document (when allowed by mode). */
export function planUnlockAllLayers(doc: Doc, mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.lock !== "free") cmds.push({ type: "update", id: node.id, patch: { lock: "free" } });
  }
  if (cmds.length === 0) return refuse("No locked layers found.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Unlocked ${cmds.length} layers.`);
}

/** Clamps all text layers up to at least `minPx` font size for mobile/print legibility. */
export function planEnforceMinFontSize(doc: Doc, minPx = 12, mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "text" && node.size < minPx) {
      cmds.push({ type: "update", id: node.id, patch: { size: minPx } });
    }
  }
  if (cmds.length === 0) return refuse(`Every text layer is already >= ${minPx}px.`);
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Raised ${cmds.length} text layers to ${minPx}px.`);
}

/** Finds sliver / sub-4px dust shapes and over-nested groups (`depth >= 4`). */
export function findLayerHealthIssues(doc: Doc): { microSlivers: NodeId[]; deepGroups: NodeId[] } {
  const microSlivers: NodeId[] = [];
  const deepGroups: NodeId[] = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.width < 4 || node.height < 4) microSlivers.push(node.id);
  }
  const walk = (id: NodeId, depth: number) => {
    const n = doc.nodes[id];
    if (!n || n.type !== "group") return;
    if (depth >= 4) deepGroups.push(id);
    for (const ch of n.children) walk(ch, depth + 1);
  };
  for (const id of doc.root) walk(id, 1);
  return { microSlivers, deepGroups };
}

/** Deletes root layers smaller than 4px wide or tall (`microSlivers`). */
export function planPruneMicroSlivers(doc: Doc, mode: EditMode): Plan {
  const cmds: Command[] = [];
  for (const id of doc.root) {
    const n = doc.nodes[id];
    if (n && (n.width < 4 || n.height < 4)) cmds.push({ type: "delete", id });
  }
  if (cmds.length === 0) return refuse("No <4px sliver layers found on canvas.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], `Cleaned ${cmds.length} micro sliver layers.`);
}

/** Mirrors guide coordinates across `span / 2` and deduplicates sorted positions. */
export function mirrorGuidePositions(positions: readonly number[], span: number): number[] {
  const out = new Set<number>();
  for (const p of positions) {
    out.add(Math.round(p));
    out.add(Math.round(span - p));
  }
  return [...out].sort((a, b) => a - b);
}

/** Symmetrizes or applies a balanced 12-column artboard layout grid. */
export function planMirrorGuidesAcrossCenter(doc: Doc, mode: EditMode): Plan {
  const cur = doc.artboard.layoutGrid;
  const next = cur
    ? { ...cur, columns: cur.columns % 2 === 0 ? cur.columns : cur.columns + 1, visible: true }
    : { columns: 12, gutter: 20, margin: 48, visible: true };
  return checked(
    doc,
    { type: "artboard", patch: { layoutGrid: next } },
    mode,
    [],
    "Applied symmetrical layout grid guides.",
  );
}

/** Exports selected nodes cleanly as a portable JSON bundle (for copying into templates or snippets). */
export function exportNodesAsJson(doc: Doc, selection: readonly NodeId[]): string {
  const nodes = selection.map((id) => doc.nodes[id]).filter((n): n is Node => Boolean(n));
  return JSON.stringify({ format: "vash-nodes-v1", nodes }, null, 2);
}
