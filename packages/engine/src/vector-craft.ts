import { LIMITS, type Doc, type Node, type NodeId, type ShapeNode } from "@vash/schema";
import { combineRings, outlineRings, ringsToPath } from "./boolean";
import { planOffsetPath } from "./path-ops";
import type { Command } from "./commands";
import { simplify } from "./draw";
import { newNodeId } from "./insert";
import { apply, type Point } from "./math";
import { flattenPath } from "./outline";
import { anchorsOf, corner, pointsCommand, type Anchor } from "./pen";
import type { EditMode } from "./policy";
import { parentOf, worldMatrix } from "./scene";
import { checked, layerLimit, nodeCap, refuse, siblingsOf, topLevelSelection, type Plan } from "./selection-utils";

type Ring = Point[];

function worldRingsOf(doc: Doc, node: ShapeNode): Ring[] | null {
  const m = worldMatrix(doc, node.id);
  if (node.geometry.kind === "path") {
    const raw = flattenPath(node.geometry.d, 3);
    if (raw.length === 0) return null;
    return raw
      .map((ring) => ring.map((p) => apply(m, { x: (p.x - 0.5) * node.width, y: (p.y - 0.5) * node.height })))
      .filter((r) => r.length >= 3);
  }
  return outlineRings(node.geometry, node.width, node.height).map((ring) => ring.map((p) => apply(m, p)));
}

function makePathShape(
  rings: Ring[],
  template: ShapeNode,
  name: string,
  id: NodeId = newNodeId(),
): ShapeNode | null {
  const built = ringsToPath(rings);
  if (!built || built.d.length > LIMITS.pathChars) return null;
  const { id: _id, geometry: _g, transform: _t, width: _w, height: _h, name: _n, ...rest } = template;
  return {
    ...rest,
    id,
    name,
    transform: { x: built.x, y: built.y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: built.width,
    height: built.height,
    geometry: { kind: "path", d: built.d },
  };
}

/**
 * Slices each selected closed shape along the line segment `a -> b` (in artboard coordinates)
 * into two independent closed shape layers, replacing the original shape.
 */
export function planSlicePath(
  doc: Doc,
  ids: readonly NodeId[],
  a: Point,
  b: Point,
  mode: EditMode,
): Plan {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) return refuse("Drag a longer line across a shape to slice it.");

  const roots = topLevelSelection(doc, ids);
  const targets = (roots.length > 0 ? roots : doc.root)
    .map((id) => doc.nodes[id])
    .filter((n): n is ShapeNode => n?.type === "shape");
  if (targets.length === 0) return refuse("Select or place a shape to slice.");

  // Two large half-planes on either side of line a->b to intersect with shape geometry.
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const big = Math.max(doc.artboard.width, doc.artboard.height, 4000) * 4;
  const p0 = { x: a.x - ux * big, y: a.y - uy * big };
  const p1 = { x: b.x + ux * big, y: b.y + uy * big };
  const leftHalf: Ring = [
    p0,
    p1,
    { x: p1.x + nx * big, y: p1.y + ny * big },
    { x: p0.x + nx * big, y: p0.y + ny * big },
  ];
  const rightHalf: Ring = [
    p0,
    { x: p0.x - nx * big, y: p0.y - ny * big },
    { x: p1.x - nx * big, y: p1.y - ny * big },
    p1,
  ];

  const commands: Command[] = [];
  const createdIds: NodeId[] = [];
  let deltaNodes = 0;

  for (const node of targets) {
    const rings = worldRingsOf(doc, node);
    if (!rings || rings.length === 0) continue;
    const partA = combineRings("intersect", [rings, [leftHalf]]);
    const partB = combineRings("intersect", [rings, [rightHalf]]);
    if (partA.length === 0 || partB.length === 0) continue;

    const sA = makePathShape(partA, node, `${node.name} (A)`);
    const sB = makePathShape(partB, node, `${node.name} (B)`);
    if (!sA || !sB) continue;

    deltaNodes += 1;
    if (Object.keys(doc.nodes).length + deltaNodes > nodeCap(doc)) return refuse(layerLimit(doc));

    const parent = parentOf(doc, node.id);
    const list = siblingsOf(doc, parent);
    const idx = Math.max(0, list.indexOf(node.id));
    commands.push({ type: "insert", nodes: [sA], parent, index: idx });
    commands.push({ type: "insert", nodes: [sB], parent, index: idx + 1 });
    commands.push({ type: "delete", id: node.id });
    createdIds.push(sA.id, sB.id);
  }

  if (commands.length === 0) return refuse("The slice line didn't cross a closed shape.");
  return checked(
    doc,
    commands.length === 1 ? commands[0]! : { type: "batch", commands },
    mode,
    createdIds,
    `Sliced ${createdIds.length / 2} shape${createdIds.length === 2 ? "" : "s"} in two.`,
  );
}

function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Subdivides outline segments and adds deterministic hand-cut edge jitter to selected shapes. */
export function planRoughenPath(
  doc: Doc,
  ids: readonly NodeId[],
  mode: EditMode,
  options: { amplitude?: number; detail?: number; seed?: number } = {},
): Plan {
  const roots = topLevelSelection(doc, ids);
  const targets = roots.map((id) => doc.nodes[id]).filter((n): n is ShapeNode => n?.type === "shape");
  if (targets.length === 0) return refuse("Select a shape to roughen its outline.");

  const amp = Math.max(1, Math.min(40, options.amplitude ?? 5));
  const segLen = Math.max(4, Math.min(60, options.detail ?? 14));
  const rand = lcg(options.seed ?? 42);
  const commands: Command[] = [];

  for (const node of targets) {
    const rings = worldRingsOf(doc, node);
    if (!rings || rings.length === 0) continue;
    const roughRings: Ring[] = [];
    for (const ring of rings) {
      if (ring.length < 3) continue;
      const out: Ring = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % ring.length]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.min(40, Math.round(len / segLen)));
        const nx = len > 1e-6 ? -dy / len : 0;
        const ny = len > 1e-6 ? dx / len : 0;
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const jitter = (rand() - 0.5) * 2 * amp;
          out.push({ x: a.x + dx * t + nx * jitter, y: a.y + dy * t + ny * jitter });
        }
      }
      if (out.length >= 3) roughRings.push(out);
    }
    const built = ringsToPath(roughRings);
    if (!built || built.d.length > LIMITS.pathChars) return refuse("That shape is too complex to roughen.");
    commands.push({
      type: "update",
      id: node.id,
      patch: {
        geometry: { kind: "path", d: built.d },
        width: built.width,
        height: built.height,
        transform: { x: built.x, y: built.y, rotation: 0, scaleX: 1, scaleY: 1 },
      },
    });
  }

  if (commands.length === 0) return refuse("Select a closed shape to roughen.");
  return checked(
    doc,
    commands.length === 1 ? commands[0]! : { type: "batch", commands },
    mode,
    targets.map((t) => t.id),
    "Roughened shape outline.",
  );
}

/** Generates `count` stepped concentric outline rings around the selected shape. */
export function planConcentricRings(
  doc: Doc,
  ids: readonly NodeId[],
  mode: EditMode,
  options: { count?: number; step?: number } = {},
): Plan {
  const roots = topLevelSelection(doc, ids);
  const id = roots.length === 1 ? roots[0] : undefined;
  const node = id ? doc.nodes[id] : undefined;
  if (node?.type !== "shape") return refuse("Select one shape to build concentric rings.");

  const count = Math.max(1, Math.min(8, Math.round(options.count ?? 3)));
  const step = Math.max(4, Math.min(120, options.step ?? 16));
  const rings = worldRingsOf(doc, node);
  if (!rings || rings.length === 0) return refuse("Select a closed shape to build concentric rings.");
  if (Object.keys(doc.nodes).length + count > nodeCap(doc)) return refuse(layerLimit(doc));

  const parent = parentOf(doc, node.id);
  const idx = Math.max(0, siblingsOf(doc, parent).indexOf(node.id));
  const strokeColor = node.stroke?.color ?? (node.fill?.type === "solid" ? node.fill.color : "#1D1D1F");
  const strokeWidth = node.stroke?.width && node.stroke.width > 0 ? node.stroke.width : 2;

  const created: Node[] = [];
  for (let i = 1; i <= count; i++) {
    const p = planOffsetPath(doc, [node.id], mode, step * i, { keepOriginal: true });
    if (!p.ok || p.command.type !== "batch") continue;
    const ins = p.command.commands.find((c): c is Extract<Command, { type: "insert" }> => c.type === "insert");
    const built = ins?.nodes[0];
    if (!built || built.type !== "shape") continue;
    created.push({
      ...built,
      id: newNodeId(),
      name: `${node.name} ring ${i}`,
      opacity: Math.max(0.25, node.opacity * (1 - (i - 1) * (0.65 / count))),
      fill: null,
      stroke: { color: strokeColor, width: strokeWidth, dash: node.stroke?.dash, cap: node.stroke?.cap ?? "round" },
    });
  }
  if (created.length === 0) return refuse("Couldn't generate concentric rings for that shape.");
  const commands: Command[] = created.map((n, i) => ({ type: "insert", nodes: [n], parent, index: idx + 1 + i }));
  return checked(
    doc,
    { type: "batch", commands },
    mode,
    created.map((n) => n.id),
    `Added ${created.length} concentric ring${created.length === 1 ? "" : "s"}.`,
  );
}

/** Converts all anchors of a path shape to smooth Catmull-Rom Bezier handles. */
export function planSmoothAllAnchors(doc: Doc, id: NodeId | null | undefined, mode: EditMode, tension = 0.28): Plan {
  if (!id) return refuse("Select a vector path to smooth its curves.");
  const path = anchorsOf(doc, id);
  if (!path || path.anchors.length < 3) return refuse("Select a path with at least 3 anchors.");
  const n = path.anchors.length;
  const smoothed: Anchor[] = path.anchors.map((a, i) => {
    if (!path.closed && (i === 0 || i === n - 1)) return corner(a.p);
    const prev = path.anchors[(i - 1 + n) % n]!.p;
    const next = path.anchors[(i + 1) % n]!.p;
    const tx = (next.x - prev.x) * tension;
    const ty = (next.y - prev.y) * tension;
    return { p: a.p, in: { x: a.p.x - tx, y: a.p.y - ty }, out: { x: a.p.x + tx, y: a.p.y + ty } };
  });
  const cmd = pointsCommand(doc, id, { ...path, anchors: smoothed });
  if (!cmd) return refuse("Path is too complex to smooth.");
  return checked(doc, cmd, mode, [id], "Smoothed path anchors.");
}

/** Reduces redundant points along a path shape using Douglas-Peucker simplification. */
export function planSimplifyAnchors(doc: Doc, id: NodeId | null | undefined, mode: EditMode, tolerance = 4): Plan {
  if (!id) return refuse("Select a vector path to simplify.");
  const path = anchorsOf(doc, id);
  if (!path || path.anchors.length < 4) return refuse("Path already has minimal anchor points.");
  const reduced = simplify(
    path.anchors.map((a) => a.p),
    tolerance,
  );
  if (reduced.length < 2 || reduced.length >= path.anchors.length) return refuse("No redundant anchors to remove at this tolerance.");
  const cmd = pointsCommand(doc, id, { closed: path.closed, anchors: reduced.map(corner) });
  if (!cmd) return refuse("Simplified path couldn't fit constraints.");
  return checked(doc, cmd, mode, [id], `Reduced ${path.anchors.length} anchors to ${reduced.length}.`);
}

/** Toggles one anchor point between a sharp corner and smooth mirrored handles. */
export function planToggleAnchorCorner(doc: Doc, id: NodeId | null | undefined, index: number, mode: EditMode): Plan {
  if (!id) return refuse("Select a vector path first.");
  const path = anchorsOf(doc, id);
  const a = path?.anchors[index];
  if (!path || !a) return refuse("Anchor not found.");
  const isCorner = Math.hypot(a.in.x - a.p.x, a.in.y - a.p.y) < 1e-4 && Math.hypot(a.out.x - a.p.x, a.out.y - a.p.y) < 1e-4;
  const n = path.anchors.length;
  const prev = path.anchors[(index - 1 + n) % n]!.p;
  const next = path.anchors[(index + 1) % n]!.p;
  const updated = path.anchors.map((pt, i) => {
    if (i !== index) return pt;
    if (!isCorner) return corner(pt.p);
    const tx = (next.x - prev.x) * 0.25;
    const ty = (next.y - prev.y) * 0.25;
    return { p: pt.p, in: { x: pt.p.x - tx, y: pt.p.y - ty }, out: { x: pt.p.x + tx, y: pt.p.y + ty } };
  });
  const cmd = pointsCommand(doc, id, { ...path, anchors: updated });
  if (!cmd) return refuse("Couldn't update anchor.");
  return checked(doc, cmd, mode, [id], isCorner ? "Converted anchor to smooth curve." : "Converted anchor to corner.");
}

export type SafeAreaPreset = "reels" | "shorts" | "bleed-3mm" | "poster-safe";

/** Returns calibrated X/Y guide positions (in document px) for social HUD safe areas and print bleeds. */
export function safeAreaGuides(width: number, height: number, preset: SafeAreaPreset): { x: number[]; y: number[] } {
  const r = (v: number) => Math.round(v * 10) / 10;
  switch (preset) {
    case "reels":
      return {
        x: [r(width * 0.06), r(width * 0.84), r(width * 0.94)],
        y: [r(height * 0.14), r(height * 0.72), r(height * 0.88)],
      };
    case "shorts":
      return {
        x: [r(width * 0.05), r(width * 0.83), r(width * 0.95)],
        y: [r(height * 0.12), r(height * 0.76), r(height * 0.9)],
      };
    case "bleed-3mm": {
      // 3mm at 96 DPI (~11.3px) scaled softly if huge artboard
      const bleed = Math.round(Math.min(width, height) * 0.035);
      return {
        x: [bleed, r(width - bleed)],
        y: [bleed, r(height - bleed)],
      };
    }
    case "poster-safe":
      return {
        x: [r(width * 0.08), r(width * 0.5), r(width * 0.92)],
        y: [r(height * 0.08), r(height * 0.5), r(height * 0.92)],
      };
  }
}
