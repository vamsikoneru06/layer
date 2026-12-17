import { LIMITS, type Color, type Doc, type Fill, type Node, type NodeId, type Shadow, type VideoTimeline } from "@vash/schema";
import type { Command, NodePatch } from "./commands";
import type { EditorCore } from "./editor-core";
import { runPlan } from "./edit-ops";
import { worldBounds } from "./hit-test";
import { apply, IDENTITY, invert } from "./math";
import type { EditMode } from "./policy";
import { parentOf, worldMatrix } from "./scene";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

function shiftTransform(doc: Doc, id: NodeId, dx: number, dy: number, rotation?: number): Command | null {
  const node = doc.nodes[id];
  if (!node) return null;
  const parent = parentOf(doc, id);
  const m = parent ? worldMatrix(doc, parent) : IDENTITY;
  const back = invert([m[0], m[1], m[2], m[3], 0, 0]);
  if (!back) return null;
  const local = apply(back, { x: dx, y: dy });
  const t = node.transform;
  const patch = {
    ...t,
    x: t.x + local.x,
    y: t.y + local.y,
    ...(rotation === undefined ? {} : { rotation: wrap(rotation) }),
  };
  return { type: "update", id, patch: { transform: patch } };
}

/**
 * Arranges 2 or more selected layers evenly around a circle centred on their shared bounds.
 * When `rotateToCenter` is true, turns each layer to face outward along the circle.
 */
export function planArrangeCircle(
  doc: Doc,
  ids: readonly NodeId[],
  mode: EditMode,
  options: { radius?: number; rotateToCenter?: boolean } = {},
): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length < 2) return refuse("Select two or more layers to arrange in a circle.");
  const items = roots.map((id) => ({ id, box: worldBounds(doc, id)! })).filter((x) => x.box);
  if (items.length < 2) return refuse("Select two or more visible layers.");

  const minX = Math.min(...items.map((x) => x.box.minX));
  const maxX = Math.max(...items.map((x) => x.box.maxX));
  const minY = Math.min(...items.map((x) => x.box.minY));
  const maxY = Math.max(...items.map((x) => x.box.maxY));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const autoRadius = Math.max(80, Math.min(Math.max(maxX - minX, maxY - minY) / 2, Math.min(doc.artboard.width, doc.artboard.height) * 0.35));
  const radius = options.radius !== undefined && Number.isFinite(options.radius) && options.radius > 0 ? options.radius : autoRadius;

  const commands: Command[] = [];
  items.forEach(({ id, box }, i) => {
    const a = -Math.PI / 2 + (i / items.length) * Math.PI * 2;
    const tx = cx + Math.cos(a) * radius;
    const ty = cy + Math.sin(a) * radius;
    const curX = (box.minX + box.maxX) / 2;
    const curY = (box.minY + box.maxY) / 2;
    const rot = options.rotateToCenter ? (a * 180) / Math.PI + 90 : undefined;
    const cmd = shiftTransform(doc, id, tx - curX, ty - curY, rot);
    if (cmd) commands.push(cmd);
  });
  if (commands.length === 0) return refuse("Already arranged in a circle.");
  return checked(doc, { type: "batch", commands }, mode, roots);
}

/**
 * Tidies 2 or more selected layers into neat rows and columns with even gaps, keeping their top-left origin.
 * By default infers columns from existing rows (or uses `Math.ceil(sqrt(n))` when they aren't yet in rows).
 */
export function planTidyGrid(
  doc: Doc,
  ids: readonly NodeId[],
  mode: EditMode,
  options: { gapX?: number; gapY?: number; columns?: number } = {},
): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length < 2) return refuse("Select two or more layers to tidy up.");
  const items = roots
    .map((id) => ({ id, box: worldBounds(doc, id)! }))
    .filter((x) => x.box)
    .map((x) => ({ ...x, w: x.box.maxX - x.box.minX, h: x.box.maxY - x.box.minY }));
  if (items.length < 2) return refuse("Select two or more visible layers.");

  const gapX = Math.max(0, options.gapX ?? 24);
  const gapY = Math.max(0, options.gapY ?? 24);
  const originX = Math.min(...items.map((x) => x.box.minX));
  const originY = Math.min(...items.map((x) => x.box.minY));

  const byY = [...items].sort((a, b) => a.box.minY - b.box.minY || a.box.minX - b.box.minX);
  let rows: Array<typeof items> = [];
  if (options.columns && options.columns >= 1) {
    const cols = Math.max(1, Math.trunc(options.columns));
    for (let i = 0; i < byY.length; i += cols) rows.push(byY.slice(i, i + cols).sort((a, b) => a.box.minX - b.box.minX));
  } else {
    // Group layers that overlap vertically into the same visual row.
    for (const item of byY) {
      const midY = (item.box.minY + item.box.maxY) / 2;
      const row = rows.find((r) => midY >= Math.min(...r.map((x) => x.box.minY)) && midY <= Math.max(...r.map((x) => x.box.maxY)));
      if (row) row.push(item);
      else rows.push([item]);
    }
    for (const r of rows) r.sort((a, b) => a.box.minX - b.box.minX);
    if (rows.length === 1 && items.length >= 4) {
      const cols = Math.ceil(Math.sqrt(items.length));
      const sorted = [...items].sort((a, b) => a.box.minY - b.box.minY || a.box.minX - b.box.minX);
      rows = [];
      for (let i = 0; i < sorted.length; i += cols) rows.push(sorted.slice(i, i + cols));
    }
  }

  const colCount = Math.max(...rows.map((r) => r.length));
  const colWidths = Array.from({ length: colCount }, (_, c) => Math.max(...rows.map((r) => r[c]?.w ?? 0)));
  const rowHeights = rows.map((r) => Math.max(...r.map((item) => item.h)));

  const commands: Command[] = [];
  let y = originY;
  rows.forEach((row, r) => {
    let x = originX;
    const rh = rowHeights[r]!;
    row.forEach((item, c) => {
      const cw = colWidths[c]!;
      const targetCx = x + cw / 2;
      const targetCy = y + rh / 2;
      const curCx = (item.box.minX + item.box.maxX) / 2;
      const curCy = (item.box.minY + item.box.maxY) / 2;
      const dx = targetCx - curCx;
      const dy = targetCy - curCy;
      if (Math.abs(dx) > 1e-3 || Math.abs(dy) > 1e-3) {
        const cmd = shiftTransform(doc, item.id, dx, dy);
        if (cmd) commands.push(cmd);
      }
      x += cw + gapX;
    });
    y += rh + gapY;
  });

  if (commands.length === 0) return refuse("Already tidied into a grid.");
  return checked(doc, { type: "batch", commands }, mode, roots);
}

export type SelectSameBy = "fill" | "stroke" | "font" | "type";

function fillSignature(fill: Fill | null | undefined): string | null {
  if (!fill) return null;
  if (fill.type === "solid") return `solid:${fill.color.toLowerCase()}`;
  if (fill.type === "pattern") return `pattern:${fill.pattern}:${fill.color.toLowerCase()}:${fill.background.toLowerCase()}`;
  if (fill.type === "linear" || fill.type === "radial" || fill.type === "conic") {
    return `${fill.type}:${fill.stops.map((s) => `${s.offset}:${s.color.toLowerCase()}`).join(",")}`;
  }
  return null;
}

function signatureOf(node: Node, by: SelectSameBy): string | null {
  switch (by) {
    case "type":
      return node.type;
    case "fill":
      if (node.type === "shape") return fillSignature(node.fill);
      if (node.type === "text") return node.fill ? fillSignature(node.fill) : `solid:${node.color.toLowerCase()}`;
      if (node.type === "chart") return `chart:${node.colors.map((c) => c.toLowerCase()).join(",")}`;
      if (node.type === "table") return `table:${node.cellFill.toLowerCase()}`;
      return null;
    case "stroke":
      if (node.type === "shape") return node.stroke ? node.stroke.color.toLowerCase() : null;
      if (node.type === "text") return node.outline ? node.outline.color.toLowerCase() : null;
      if (node.type === "table") return node.borderColor.toLowerCase();
      return null;
    case "font":
      if (node.type === "text" || node.type === "chart" || node.type === "table") return node.font.family;
      return null;
  }
}

/** Finds every top-level layer on the current page/scene sharing the same attribute as the first selected layer. */
export function selectSameIds(doc: Doc, selection: readonly NodeId[], by: SelectSameBy): { ok: true; ids: NodeId[] } | { ok: false; reason: string } {
  const roots = topLevelSelection(doc, selection);
  if (roots.length === 0) return { ok: false, reason: "Select a layer first." };
  const ref = doc.nodes[roots[0]!];
  if (!ref) return { ok: false, reason: "Select a layer first." };
  const sig = signatureOf(ref, by);
  if (!sig) return { ok: false, reason: `This layer has no ${by} to match.` };
  const ids = doc.root.filter((id) => {
    const n = doc.nodes[id];
    return n !== undefined && signatureOf(n, by) === sig;
  });
  return { ok: true, ids };
}

export function selectSame(core: EditorCore, by: SelectSameBy): boolean {
  const res = selectSameIds(core.doc, core.getState().selection, by);
  if (!res.ok) {
    core.setChrome({ notice: res.reason });
    return false;
  }
  core.select(res.ids);
  core.setChrome({ notice: `Selected ${res.ids.length} ${res.ids.length === 1 ? "layer" : "layers"}.` });
  return true;
}

const sameHex = (a: Color, b: Color) => a.toLowerCase() === b.toLowerCase();

function fillColors(fill: Fill | null | undefined, out: Set<string>): void {
  if (!fill) return;
  if (fill.type === "solid") out.add(fill.color.toUpperCase());
  else if (fill.type === "pattern") {
    out.add(fill.color.toUpperCase());
    out.add(fill.background.toUpperCase());
  } else if (fill.type === "linear" || fill.type === "radial" || fill.type === "conic") {
    for (const s of fill.stops) out.add(s.color.toUpperCase());
  }
}

function replaceFill(fill: Fill, from: Color, to: Color): { fill: Fill; count: number } {
  let count = 0;
  if (fill.type === "solid") {
    if (!sameHex(fill.color, from)) return { fill, count: 0 };
    return { fill: { ...fill, color: to }, count: 1 };
  }
  if (fill.type === "pattern") {
    let color = fill.color;
    let background = fill.background;
    if (sameHex(color, from)) { color = to; count++; }
    if (sameHex(background, from)) { background = to; count++; }
    return count > 0 ? { fill: { ...fill, color, background }, count } : { fill, count: 0 };
  }
  if (fill.type === "linear" || fill.type === "radial" || fill.type === "conic") {
    const stops = fill.stops.map((s) => {
      if (!sameHex(s.color, from)) return s;
      count++;
      return { ...s, color: to };
    });
    return count > 0 ? { fill: { ...fill, stops }, count } : { fill, count: 0 };
  }
  return { fill, count: 0 };
}

function activeSceneNodeIds(doc: Doc): Set<NodeId> {
  const ids = new Set<NodeId>();
  const walk = (id: NodeId) => {
    if (ids.has(id)) return;
    ids.add(id);
    const n = doc.nodes[id];
    if (n?.type === "group") n.children.forEach(walk);
  };
  doc.root.forEach(walk);
  return ids;
}

/** Distinct hex colours currently used in the page or entire document. */
export function collectDocColors(doc: Doc, scope: "page" | "all" = "all"): Color[] {
  const out = new Set<string>();
  fillColors(doc.artboard.background, out);
  const active = scope === "page" ? activeSceneNodeIds(doc) : null;
  for (const node of Object.values(doc.nodes)) {
    if (active && !active.has(node.id)) continue;
    if (node.shadow) out.add(node.shadow.color.toUpperCase());
    if (node.glow) out.add(node.glow.color.toUpperCase());
    if (node.innerShadow) out.add(node.innerShadow.color.toUpperCase());
    if (node.type === "shape") {
      fillColors(node.fill, out);
      if (node.stroke) out.add(node.stroke.color.toUpperCase());
      if (node.texture) out.add(node.texture.color.toUpperCase());
      if (node.extrude) out.add(node.extrude.color.toUpperCase());
    } else if (node.type === "text") {
      out.add(node.color.toUpperCase());
      fillColors(node.fill, out);
      if (node.outline) out.add(node.outline.color.toUpperCase());
      if (node.highlight) out.add(node.highlight.color.toUpperCase());
      if (node.extrude) out.add(node.extrude.color.toUpperCase());
    } else if (node.type === "frame" || node.type === "sticker") {
      if (node.dieCut) out.add(node.dieCut.color.toUpperCase());
    } else if (node.type === "chart") {
      node.colors.forEach((c) => out.add(c.toUpperCase()));
      out.add(node.textColor.toUpperCase());
    } else if (node.type === "table") {
      out.add(node.headerFill.toUpperCase());
      out.add(node.headerTextColor.toUpperCase());
      out.add(node.cellFill.toUpperCase());
      if (node.altRowFill) out.add(node.altRowFill.toUpperCase());
      out.add(node.textColor.toUpperCase());
      out.add(node.borderColor.toUpperCase());
    }
  }
  if (scope === "all" && doc.video) {
    for (const s of doc.video.scenes) fillColors(s.background, out);
    if (doc.video.fx) for (const fx of Object.values(doc.video.fx)) out.add(fx.color.toUpperCase());
  }
  return [...out];
}

function replaceShadow(sh: Shadow | null | undefined, from: Color, to: Color): { next: Shadow | null | undefined; count: number } {
  if (!sh || !sameHex(sh.color, from)) return { next: sh, count: 0 };
  return { next: { ...sh, color: to }, count: 1 };
}

/** Replaces every matching colour across the active page (or every scene) as one undoable command. */
export function planReplaceColor(doc: Doc, fromColor: Color, toColor: Color, mode: EditMode, scope: "page" | "all" = "all"): Plan {
  if (sameHex(fromColor, toColor)) return refuse("Pick a different replacement colour.");
  const commands: Command[] = [];
  let replaced = 0;
  let skipped = 0;
  const active = scope === "page" ? activeSceneNodeIds(doc) : null;

  const bg = replaceFill(doc.artboard.background, fromColor, toColor);
  if (bg.count > 0) {
    const cmd: Command = { type: "artboard", patch: { background: bg.fill } };
    if (checked(doc, cmd, mode, []).ok) {
      commands.push(cmd);
      replaced += bg.count;
    } else {
      skipped++;
    }
  }

  for (const node of Object.values(doc.nodes)) {
    if (active && !active.has(node.id)) continue;
    const patch: Record<string, unknown> = {};
    let nodeHits = 0;
    const sh = replaceShadow(node.shadow, fromColor, toColor);
    if (sh.count > 0) { patch.shadow = sh.next; nodeHits += sh.count; }
    const ish = replaceShadow(node.innerShadow, fromColor, toColor);
    if (ish.count > 0) { patch.innerShadow = ish.next; nodeHits += ish.count; }
    if (node.glow && sameHex(node.glow.color, fromColor)) { patch.glow = { ...node.glow, color: toColor }; nodeHits++; }

    if (node.type === "shape") {
      if (node.fill) {
        const f = replaceFill(node.fill, fromColor, toColor);
        if (f.count > 0) { patch.fill = f.fill; nodeHits += f.count; }
      }
      if (node.stroke && sameHex(node.stroke.color, fromColor)) { patch.stroke = { ...node.stroke, color: toColor }; nodeHits++; }
      if (node.texture && sameHex(node.texture.color, fromColor)) { patch.texture = { ...node.texture, color: toColor }; nodeHits++; }
      if (node.extrude && sameHex(node.extrude.color, fromColor)) { patch.extrude = { ...node.extrude, color: toColor }; nodeHits++; }
    } else if (node.type === "text") {
      if (sameHex(node.color, fromColor)) { patch.color = toColor; nodeHits++; }
      if (node.fill) {
        const f = replaceFill(node.fill, fromColor, toColor);
        if (f.count > 0) { patch.fill = f.fill; nodeHits += f.count; }
      }
      if (node.outline && sameHex(node.outline.color, fromColor)) { patch.outline = { ...node.outline, color: toColor }; nodeHits++; }
      if (node.highlight && sameHex(node.highlight.color, fromColor)) { patch.highlight = { ...node.highlight, color: toColor }; nodeHits++; }
      if (node.extrude && sameHex(node.extrude.color, fromColor)) { patch.extrude = { ...node.extrude, color: toColor }; nodeHits++; }
    } else if (node.type === "frame" || node.type === "sticker") {
      if (node.dieCut && sameHex(node.dieCut.color, fromColor)) { patch.dieCut = { ...node.dieCut, color: toColor }; nodeHits++; }
    } else if (node.type === "chart") {
      let cHits = 0;
      const colors = node.colors.map((c) => (sameHex(c, fromColor) ? (cHits++, toColor) : c));
      if (cHits > 0) { patch.colors = colors; nodeHits += cHits; }
      if (sameHex(node.textColor, fromColor)) { patch.textColor = toColor; nodeHits++; }
    } else if (node.type === "table") {
      for (const field of ["headerFill", "headerTextColor", "cellFill", "textColor", "borderColor"] as const) {
        if (sameHex(node[field], fromColor)) { patch[field] = toColor; nodeHits++; }
      }
      if (node.altRowFill && sameHex(node.altRowFill, fromColor)) { patch.altRowFill = toColor; nodeHits++; }
    }

    if (nodeHits === 0) continue;
    const cmd: Command = { type: "update", id: node.id, patch: patch as NodePatch };
    if (!checked(doc, cmd, mode, []).ok) {
      skipped++;
      continue;
    }
    commands.push(cmd);
    replaced += nodeHits;
  }

  if (scope === "all" && doc.video) {
    let timelineChanged = false;
    const scenes = doc.video.scenes.map((s) => {
      if (!s.background) return s;
      const f = replaceFill(s.background, fromColor, toColor);
      if (f.count === 0) return s;
      timelineChanged = true;
      replaced += f.count;
      return { ...s, background: f.fill };
    });
    let fx = doc.video.fx;
    if (fx) {
      const nextFx: NonNullable<VideoTimeline["fx"]> = { ...fx };
      let fxHit = false;
      for (const [k, v] of Object.entries(fx)) {
        if (sameHex(v.color, fromColor)) {
          nextFx[k] = { ...v, color: toColor };
          fxHit = true;
          timelineChanged = true;
          replaced++;
        }
      }
      if (fxHit) fx = nextFx;
    }
    if (timelineChanged) {
      const tCmd: Command = { type: "timeline", video: { ...doc.video, scenes, fx }, root: doc.root, background: bg.fill };
      if (checked(doc, tCmd, mode, []).ok) commands.push(tCmd);
    }
  }

  if (commands.length === 0) return refuse(skipped > 0 ? "The matching colours are on locked layers." : "That colour is not in the design.");
  const notice = `Replaced ${replaced} ${replaced === 1 ? "colour" : "colours"}${skipped > 0 ? `. ${skipped} locked ${skipped === 1 ? "item was" : "items were"} skipped.` : "."}`;
  return { ok: true, command: { type: "batch", commands }, select: [], notice };
}

export const arrangeCircleSelection = (core: EditorCore, options?: { radius?: number; rotateToCenter?: boolean }): boolean =>
  runPlan(core, planArrangeCircle(core.doc, core.getState().selection, core.mode, options));

export const tidyGridSelection = (core: EditorCore, options?: { gapX?: number; gapY?: number; columns?: number }): boolean =>
  runPlan(core, planTidyGrid(core.doc, core.getState().selection, core.mode, options));

export const replaceDocColor = (core: EditorCore, fromColor: Color, toColor: Color, scope: "page" | "all" = "all"): boolean =>
  runPlan(core, planReplaceColor(core.doc, fromColor, toColor, core.mode, scope));

/** Selects all top-level layers on the current page not currently in `selection`. */
export function selectInvert(core: EditorCore): boolean {
  const doc = core.doc;
  if (doc.root.length === 0) {
    core.setChrome({ notice: "Nothing to select." });
    return false;
  }
  const picked = new Set(core.getState().selection);
  const next = doc.root.filter((id) => !picked.has(id));
  core.select(next);
  core.setChrome({ notice: next.length > 0 ? `Selected ${next.length} ${next.length === 1 ? "layer" : "layers"}.` : "Selection cleared." });
  return true;
}

export type SelectCondition = "locked" | "hidden" | "overlapping";

/** Selects top-level layers matching `condition` (locked, hidden, or overlapping the current selection). */
export function selectByCondition(core: EditorCore, kind: SelectCondition): boolean {
  const doc = core.doc;
  const sel = core.getState().selection;
  let ids: NodeId[];
  if (kind === "locked") {
    ids = doc.root.filter((id) => {
      const l = doc.nodes[id]?.lock;
      return l === "locked" || l === "content-only";
    });
  } else if (kind === "hidden") {
    ids = doc.root.filter((id) => doc.nodes[id]?.visible === false);
  } else {
    if (sel.length === 0) {
      core.setChrome({ notice: "Select a layer first to find overlapping layers." });
      return false;
    }
    const selBoxes = sel.map((id) => worldBounds(doc, id)).filter((b): b is NonNullable<typeof b> => b !== null);
    const touches = (a: NonNullable<typeof selBoxes[number]>, b: NonNullable<typeof selBoxes[number]>) =>
      a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
    ids = doc.root.filter((id) => {
      const b = worldBounds(doc, id);
      return b !== null && selBoxes.some((sb) => touches(sb, b));
    });
  }
  if (ids.length === 0) {
    core.setChrome({ notice: `No ${kind} layers on this page.` });
    return false;
  }
  core.select(ids);
  core.setChrome({ notice: `Selected ${ids.length} ${kind} ${ids.length === 1 ? "layer" : "layers"}.` });
  return true;
}

export type MatchSizeAxis = "width" | "height" | "both";

/** Resizes selected layers to match the first selected key layer's visual width, height, or both. */
export function planMatchSize(doc: Doc, ids: readonly NodeId[], mode: EditMode, axis: MatchSizeAxis): Plan {
  const roots = ids.filter((id) => doc.nodes[id] && parentOf(doc, id) === null);
  if (roots.length < 2) return refuse("Select at least two top-level layers to match sizes.");
  const key = doc.nodes[roots[0]!]!;
  const targetW = Math.max(1, key.width * Math.abs(key.transform.scaleX));
  const targetH = Math.max(1, key.height * Math.abs(key.transform.scaleY));
  const commands: Command[] = [];
  for (const id of roots.slice(1)) {
    const n = doc.nodes[id]!;
    const sx = Math.abs(n.transform.scaleX) || 1;
    const sy = Math.abs(n.transform.scaleY) || 1;
    const patch: { width?: number; height?: number } = {};
    if (axis === "width" || axis === "both") patch.width = Math.max(1, Math.min(LIMITS.coordinate, Math.round(targetW / sx)));
    if (axis === "height" || axis === "both") patch.height = Math.max(1, Math.min(LIMITS.coordinate, Math.round(targetH / sy)));
    commands.push({ type: "update", id, patch });
  }
  return checked(doc, { type: "batch", commands }, mode, roots, `Matched ${axis} to ${key.name}.`);
}

export const matchSizeSelection = (core: EditorCore, axis: MatchSizeAxis): boolean =>
  runPlan(core, planMatchSize(core.doc, core.getState().selection, core.mode, axis));

/** Swaps the centres of two selected top-level layers. */
export function planSwapPositions(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = ids.filter((id) => doc.nodes[id] && parentOf(doc, id) === null);
  if (roots.length !== 2) return refuse("Select two top-level layers to swap their positions.");
  const a = doc.nodes[roots[0]!]!;
  const b = doc.nodes[roots[1]!]!;
  return checked(
    doc,
    {
      type: "batch",
      commands: [
        { type: "update", id: a.id, patch: { transform: { ...a.transform, x: b.transform.x, y: b.transform.y } } },
        { type: "update", id: b.id, patch: { transform: { ...b.transform, x: a.transform.x, y: a.transform.y } } },
      ],
    },
    mode,
    roots,
    "Swapped positions.",
  );
}

export const swapPositionsSelection = (core: EditorCore): boolean =>
  runPlan(core, planSwapPositions(core.doc, core.getState().selection, core.mode));

/** Swaps the visual widths and heights of two selected top-level layers. */
export function planSwapSizes(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = ids.filter((id) => doc.nodes[id] && parentOf(doc, id) === null);
  if (roots.length !== 2) return refuse("Select two top-level layers to swap their sizes.");
  const a = doc.nodes[roots[0]!]!;
  const b = doc.nodes[roots[1]!]!;
  return checked(
    doc,
    {
      type: "batch",
      commands: [
        { type: "update", id: a.id, patch: { width: b.width, height: b.height } },
        { type: "update", id: b.id, patch: { width: a.width, height: a.height } },
      ],
    },
    mode,
    roots,
    "Swapped sizes.",
  );
}

export const swapSizesSelection = (core: EditorCore): boolean =>
  runPlan(core, planSwapSizes(core.doc, core.getState().selection, core.mode));

/** Distributes selected top-level layers with an explicit fixed gap (`gapPx`) along X or Y. */
export function planSetSpacing(doc: Doc, ids: readonly NodeId[], mode: EditMode, axis: "x" | "y", gapPx: number): Plan {
  const roots = ids.filter((id) => doc.nodes[id] && parentOf(doc, id) === null);
  if (roots.length < 2) return refuse("Select at least two layers to set explicit spacing.");
  const gap = Math.max(-500, Math.min(2000, gapPx));
  const entries = roots
    .map((id) => ({ id, node: doc.nodes[id]!, box: worldBounds(doc, id) }))
    .filter((e): e is { id: NodeId; node: NonNullable<typeof e.node>; box: NonNullable<typeof e.box> } => e.box !== null);
  if (entries.length < 2) return refuse("Select at least two visible layers.");
  entries.sort((a, b) => (axis === "x" ? a.box.minX - b.box.minX : a.box.minY - b.box.minY));

  let cursor = axis === "x" ? entries[0]!.box.maxX + gap : entries[0]!.box.maxY + gap;
  const commands: Command[] = [];
  for (let i = 1; i < entries.length; i++) {
    const e = entries[i]!;
    const currentMin = axis === "x" ? e.box.minX : e.box.minY;
    const span = axis === "x" ? e.box.maxX - e.box.minX : e.box.maxY - e.box.minY;
    const delta = cursor - currentMin;
    if (Math.abs(delta) > 1e-4) {
      commands.push({
        type: "update",
        id: e.id,
        patch: {
          transform: {
            ...e.node.transform,
            x: axis === "x" ? e.node.transform.x + delta : e.node.transform.x,
            y: axis === "y" ? e.node.transform.y + delta : e.node.transform.y,
          },
        },
      });
    }
    cursor += span + gap;
  }
  if (commands.length === 0) return refuse(`Layers are already spaced ${gap} px apart.`);
  return checked(doc, { type: "batch", commands }, mode, roots, `Spaced layers ${gap} px apart.`);
}

export const setSpacingSelection = (core: EditorCore, axis: "x" | "y", gapPx: number): boolean =>
  runPlan(core, planSetSpacing(core.doc, core.getState().selection, core.mode, axis, gapPx));

/** Resets rotation, scale, flip and skew on selected layers while preserving position and size. */
export function planResetTransform(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = ids.filter((id) => doc.nodes[id] && parentOf(doc, id) === null);
  if (roots.length === 0) return refuse("Select a layer to reset its transform.");
  const commands: Command[] = roots.map((id) => {
    const n = doc.nodes[id]!;
    return {
      type: "update",
      id,
      patch: { transform: { x: n.transform.x, y: n.transform.y, rotation: 0, scaleX: 1, scaleY: 1 } },
    };
  });
  return checked(doc, { type: "batch", commands }, mode, roots, "Reset rotation, scale and skew.");
}

export const resetTransformSelection = (core: EditorCore): boolean =>
  runPlan(core, planResetTransform(core.doc, core.getState().selection, core.mode));
