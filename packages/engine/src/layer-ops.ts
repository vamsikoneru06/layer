import { LIMITS, type ChartNode, type Doc, type Node, type NodeId, type TextNode } from "@vash/schema";
import { cloneSubtree } from "./clipboard";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { runPlan } from "./edit-ops";
import { addOnTop, newNodeId } from "./insert";
import { encodeQr, qrCapacity, QR_MAX_VERSION, qrPath } from "./qr";
import type { EditMode } from "./policy";
import { parentOf } from "./scene";
import { checked, layerLimit, nodeCap, refuse, siblingsOf, topLevelSelection, type Plan } from "./selection-utils";
import { planGroup } from "./structure";
import { graphemeCount, graphemes, layoutText, type Measure } from "./text";

/**
 * Groups the selected layers as a mask: the bottom one becomes the mask and the others show only inside it.
 * Any layer can be the mask, text included, so a photo can show through letters.
 */
export function planMask(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  if (topLevelSelection(doc, ids).length < 2) return refuse("Select a mask layer and the layers to show through it.");
  const plan = planGroup(doc, ids, mode);
  if (!plan.ok || plan.command.type !== "batch") return plan;
  const commands = plan.command.commands.map((c): Command =>
    c.type === "insert" ? { ...c, nodes: c.nodes.map((n, i) => (i === 0 && n.type === "group" ? { ...n, name: "Mask", mask: true } : n)) } : c,
  );
  return { ...plan, command: { type: "batch", commands }, notice: "The bottom layer is now the mask." };
}

/** Turns a mask group back into a plain group, so every layer shows in full again. */
export function planReleaseMask(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const masks = topLevelSelection(doc, ids).filter((id) => {
    const n = doc.nodes[id];
    return n?.type === "group" && n.mask;
  });
  if (masks.length === 0) return refuse("Select a mask group to release it.");
  const commands = masks.map((id): Command => ({ type: "update", id, patch: { mask: false, name: "Group" } }));
  return checked(doc, { type: "batch", commands }, mode, masks);
}

/** Copies made in a line (each moved, turned and scaled a step from the last) or round a circle. */
export type RepeatSpec =
  | { kind: "line"; count: number; dx: number; dy: number; rotate: number; scale: number }
  | { kind: "circle"; count: number; radius: number };

export const REPEAT_MAX = 50;

/**
 * Step and repeat: `count` copies of the selected layer, stacked above it. In a line, copy k is moved k × (dx, dy),
 * turned k × `rotate` degrees and scaled by `scale`^k. Round a circle, the copies are spaced evenly on a circle
 * whose centre is `radius` below the layer, each turned to face outwards, the original being the top one.
 */
export function planRepeat(doc: Doc, ids: readonly NodeId[], mode: EditMode, spec: RepeatSpec): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length !== 1) return refuse("Select one layer to repeat.");
  const id = roots[0]!;
  const node = doc.nodes[id]!;
  const count = Math.round(spec.count);
  if (!(count >= 1 && count <= REPEAT_MAX)) return refuse(`Make between 1 and ${REPEAT_MAX} copies.`);
  const copies: Node[][] = [];
  for (let k = 1; k <= count; k++) {
    const [top, ...rest] = cloneSubtree((n) => doc.nodes[n], id, { dx: 0, dy: 0, freeLocks: mode === "design" });
    const t = top!.transform;
    let transform: typeof t;
    if (spec.kind === "line") {
      const s = spec.scale ** k;
      transform = { ...t, x: t.x + spec.dx * k, y: t.y + spec.dy * k, rotation: wrap(t.rotation + spec.rotate * k), scaleX: t.scaleX * s, scaleY: t.scaleY * s };
    } else {
      const a = (k / (count + 1)) * Math.PI * 2;
      const cx = t.x;
      const cy = t.y + spec.radius;
      transform = { ...t, x: cx + Math.sin(a) * spec.radius, y: cy - Math.cos(a) * spec.radius, rotation: wrap(t.rotation + (a * 180) / Math.PI) };
    }
    const outOfRange = Math.abs(transform.scaleX) < LIMITS.scaleMin || Math.abs(transform.scaleX) > LIMITS.scaleMax;
    if (outOfRange) return refuse("The copies would get too small or too large. Use a scale closer to 100%.");
    copies.push([{ ...top!, name: `${node.name} ${k + 1}`, transform }, ...rest]);
  }
  if (Object.keys(doc.nodes).length + copies.reduce((sum, c) => sum + c.length, 0) > nodeCap(doc)) return refuse(layerLimit(doc));
  const parent = parentOf(doc, id);
  const at = siblingsOf(doc, parent).indexOf(id) + 1;
  // One insert per copy, each above the last, so every copy is its own top-level layer.
  const commands = copies.map((c, i): Command => ({ type: "insert", nodes: c, parent, index: at + i }));
  return checked(doc, { type: "batch", commands }, mode, [id, ...copies.map((c) => c[0]!.id)]);
}

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** How many times `query` occurs in `text`. */
function occurrences(text: string, query: string, matchCase: boolean): number {
  if (!query) return 0;
  const hay = matchCase ? text : text.toLocaleLowerCase();
  const needle = matchCase ? query : query.toLocaleLowerCase();
  let count = 0;
  for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) count++;
  return count;
}

/** Text layers holding `query`, in every scene, with how many times each holds it. */
export function findText(doc: Doc, query: string, matchCase: boolean): Array<{ id: NodeId; count: number }> {
  const hits: Array<{ id: NodeId; count: number }> = [];
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "text") continue;
    const count = occurrences(node.content, query, matchCase);
    if (count > 0) hits.push({ id: node.id, count });
  }
  return hits;
}

function replaceAll(text: string, query: string, replacement: string, matchCase: boolean): string {
  if (matchCase) return text.split(query).join(replacement);
  const lower = text.toLocaleLowerCase();
  const needle = query.toLocaleLowerCase();
  let out = "";
  let from = 0;
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, at + needle.length)) {
    out += text.slice(from, at) + replacement;
    from = at + needle.length;
  }
  return out + text.slice(from);
}

/**
 * Replaces `query` in every text layer of the design, every scene of a video included, as one undo step. Locked
 * layers are left as they are, and the notice says so. A replacement that would pass a layer's character limit
 * leaves that layer unchanged too.
 */
export function planReplaceText(doc: Doc, query: string, replacement: string, matchCase: boolean, mode: EditMode): Plan {
  if (!query) return refuse("Type the text to find.");
  const hits = findText(doc, query, matchCase);
  if (hits.length === 0) return refuse("No text matches.");
  const commands: Command[] = [];
  let skipped = 0;
  let replaced = 0;
  for (const hit of hits) {
    const node = doc.nodes[hit.id] as TextNode;
    const content = replaceAll(node.content, query, replacement, matchCase);
    const limit = Math.min(LIMITS.textChars, node.maxChars ?? Infinity);
    const command: Command = { type: "update", id: node.id, patch: { content } };
    if (graphemeCount(content) > limit || !checked(doc, command, mode, []).ok) {
      skipped++;
      continue;
    }
    commands.push(command);
    replaced += hit.count;
  }
  if (commands.length === 0) return refuse("The matching text is locked or would be too long, so nothing was replaced.");
  const notice = `Replaced ${replaced} ${replaced === 1 ? "match" : "matches"}${skipped > 0 ? `. ${skipped} locked or full ${skipped === 1 ? "layer was" : "layers were"} left as ${skipped === 1 ? "it was" : "they were"}` : ""}.`;
  return { ok: true, command: { type: "batch", commands }, select: commands.map((c) => (c as { id: NodeId }).id), notice };
}

export type SplitBy = "letters" | "words" | "lines";

/**
 * Splits a text layer into one text layer per letter, word or line, placed where they were and grouped, so each
 * piece can be moved or animated on its own. The pieces keep the layer's style. Curved text is refused.
 */
export function planSplitText(doc: Doc, ids: readonly NodeId[], mode: EditMode, by: SplitBy, measure: Measure): Plan {
  const roots = topLevelSelection(doc, ids);
  const node = roots.length === 1 ? doc.nodes[roots[0]!] : undefined;
  if (node?.type !== "text") return refuse("Select one text layer to split.");
  if (node.curve) return refuse("Straighten the text before splitting it.");
  const layout = layoutText(node, measure);
  const size = layout.size;
  const width = (s: string) => measure(s, node.font, size) + node.letterSpacing * graphemeCount(s);
  const pieces: Array<{ text: string; x: number; y: number; w: number }> = [];
  for (const line of layout.lines) {
    const top = line.y;
    if (line.marker) pieces.push({ text: line.marker, x: 0, y: top, w: width(line.marker) });
    if (by === "lines") {
      if (line.text.trim()) pieces.push({ text: line.text, x: line.x, y: top, w: line.width + line.wordSpacing * (line.text.split(" ").length - 1) });
      continue;
    }
    let x = line.x;
    for (const word of line.text.split(" ")) {
      if (by === "words") {
        if (word) pieces.push({ text: word, x, y: top, w: width(word) });
      } else {
        let gx = x;
        for (const g of graphemes(word)) {
          if (g.trim()) pieces.push({ text: g, x: gx, y: top, w: width(g) });
          gx += width(g);
        }
      }
      x += width(`${word} `) + line.wordSpacing;
    }
  }
  if (pieces.length < 2) return refuse(`There is only one ${by.slice(0, -1)} to split.`);
  if (Object.keys(doc.nodes).length - 1 + pieces.length + 1 > nodeCap(doc)) return refuse(layerLimit(doc));
  const groupId = newNodeId();
  const children: TextNode[] = pieces.map((p) => ({
    ...node,
    id: newNodeId(),
    name: p.text.length > 20 ? `${p.text.slice(0, 20)}…` : p.text,
    content: p.text,
    size,
    // A whisker wider than the letters, so measuring differences never wrap a piece.
    width: Math.max(1, p.w + size * 0.1),
    height: layout.lineHeight,
    align: "left",
    fit: "none",
    maxChars: null,
    list: "none",
    transform: { x: p.x + p.w / 2 + size * 0.05 - node.width / 2, y: p.y + layout.lineHeight / 2 - node.height / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    opacity: 1,
    lock: "free",
  }));
  const group: Node = {
    id: groupId,
    type: "group",
    name: node.name,
    transform: node.transform,
    width: node.width,
    height: node.height,
    opacity: node.opacity,
    visible: true,
    lock: "free",
    children: children.map((c) => c.id),
  };
  const parent = parentOf(doc, node.id);
  const index = siblingsOf(doc, parent).indexOf(node.id);
  const command: Command = { type: "batch", commands: [{ type: "delete", id: node.id }, { type: "insert", nodes: [group, ...children], parent, index }] };
  return checked(doc, command, mode, [groupId], `Split into ${children.length} ${by}.`);
}

/** A bar chart to start from, centred and sized to the artboard, in the design's text colour. */
export function createChart(doc: Doc, id: string = newNodeId()): ChartNode {
  const { width: W, height: H } = doc.artboard;
  const w = Math.round(Math.min(W, H) * 0.6);
  return {
    id,
    type: "chart",
    name: "Chart",
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: Math.round(w * 0.7),
    opacity: 1,
    visible: true,
    lock: "free",
    chart: "bar",
    data: [
      { label: "Item 1", value: 4 },
      { label: "Item 2", value: 7 },
      { label: "Item 3", value: 3 },
      { label: "Item 4", value: 6 },
    ],
    colors: ["#1D1D1F", "#636366", "#AEAEB2", "#D1D1D6"],
    textColor: "#1D1D1F",
    font: { family: "Inter", weight: 500, style: "normal" },
    labels: true,
    values: true,
  };
}


/** Adds a chart on top and selects it. */
export const insertChart = (core: EditorCore): boolean => addOnTop(core, createChart(core.doc));

/** The most a QR code can hold, in bytes of UTF-8. */
export const QR_MAX_BYTES = qrCapacity(QR_MAX_VERSION);

/**
 * Adds a QR code for `text` (usually a link) on top: a group of a white tile and the code as a path shape in the
 * design's dark grey, so the light squares stay light over anything behind it. Both parts can be recoloured, and
 * the group resizes like any layer. Phones read it at any size the camera can see the squares clearly.
 */
export function insertQr(core: EditorCore, text: string): boolean {
  const code = text.trim() ? encodeQr(text.trim()) : null;
  if (!code) {
    core.setChrome({ notice: text.trim() ? `That's too long for a QR code. Keep it under ${QR_MAX_BYTES} characters.` : "Type a link or some text for the QR code." });
    return false;
  }
  const doc = core.doc;
  if (Object.keys(doc.nodes).length + 3 > nodeCap(doc)) {
    core.setChrome({ notice: layerLimit(doc) });
    return false;
  }
  const { width: W, height: H } = doc.artboard;
  const side = Math.round(Math.min(W, H) * 0.35);
  const at = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
  const base = { width: side, height: side, opacity: 1, visible: true, lock: "free" as const };
  const tile: Node = { ...base, id: newNodeId(), type: "shape", name: "QR background", transform: at, geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#FFFFFF" }, stroke: null };
  const dots: Node = { ...base, id: newNodeId(), type: "shape", name: "QR code", transform: at, geometry: { kind: "path", d: qrPath(code) }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null };
  const group: Node = { ...base, id: newNodeId(), type: "group", name: "QR code", transform: { ...at, x: W / 2, y: H / 2 }, children: [tile.id, dots.id] };
  if (!core.dispatch({ type: "insert", nodes: [group, tile, dots], parent: null, index: doc.root.length })) return false;
  core.select([group.id]);
  return true;
}

export const maskSelection = (core: EditorCore): boolean => runPlan(core, planMask(core.doc, core.getState().selection, core.mode));
export const releaseMaskSelection = (core: EditorCore): boolean => runPlan(core, planReleaseMask(core.doc, core.getState().selection, core.mode));
export const repeatSelection = (core: EditorCore, spec: RepeatSpec): boolean => runPlan(core, planRepeat(core.doc, core.getState().selection, core.mode, spec));
export const splitTextSelection = (core: EditorCore, by: SplitBy, measure: Measure): boolean =>
  runPlan(core, planSplitText(core.doc, core.getState().selection, core.mode, by, measure));
export const replaceText = (core: EditorCore, query: string, replacement: string, matchCase: boolean): boolean =>
  runPlan(core, planReplaceText(core.doc, query, replacement, matchCase, core.mode));

function pageNodeSet(doc: Doc): Set<NodeId> {
  const ids = new Set<NodeId>();
  const stack = [...doc.root];
  while (stack.length) {
    const id = stack.pop()!;
    if (ids.has(id)) continue;
    ids.add(id);
    const n = doc.nodes[id];
    if (n?.type === "group") stack.push(...n.children);
  }
  return ids;
}

/** Unique font family names currently used on text/chart/table layers across the active page or every scene. */
export function collectDocFonts(doc: Doc, scope: "page" | "all" = "all"): string[] {
  const active = scope === "page" ? pageNodeSet(doc) : null;
  const found = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    if (active && !active.has(node.id)) continue;
    if (node.type === "text" || node.type === "chart" || node.type === "table") {
      found.add(node.font.family);
    }
  }
  return [...found];
}

/** Replaces every occurrence of `fromFamily` with `toFamily` across text/chart/table layers in one undo step. */
export function planReplaceFont(doc: Doc, fromFamily: string, toFamily: string, mode: EditMode, scope: "page" | "all" = "all"): Plan {
  if (!fromFamily || !toFamily || fromFamily === toFamily) return refuse("Choose two different fonts to replace.");
  const active = scope === "page" ? pageNodeSet(doc) : null;
  const commands: Command[] = [];
  let skipped = 0;
  for (const node of Object.values(doc.nodes)) {
    if (active && !active.has(node.id)) continue;
    if (node.type !== "text" && node.type !== "chart" && node.type !== "table") continue;
    if (node.font.family !== fromFamily) continue;
    const cmd: Command = { type: "update", id: node.id, patch: { font: { family: toFamily, weight: node.font.weight, style: node.font.style } } };
    if (!checked(doc, cmd, mode, []).ok) {
      skipped++;
      continue;
    }
    commands.push(cmd);
  }
  if (commands.length === 0) return refuse(skipped > 0 ? "Matching layers are locked." : "That font isn't used in this design.");
  const notice = `Replaced ${fromFamily} with ${toFamily} on ${commands.length} ${commands.length === 1 ? "layer" : "layers"}${skipped > 0 ? ` (${skipped} locked skipped)` : ""}.`;
  return { ok: true, command: { type: "batch", commands }, select: [], notice };
}

export const replaceDocFont = (core: EditorCore, fromFamily: string, toFamily: string, scope: "page" | "all" = "all"): boolean =>
  runPlan(core, planReplaceFont(core.doc, fromFamily, toFamily, core.mode, scope));
