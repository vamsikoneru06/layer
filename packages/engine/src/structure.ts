import { LIMITS, type AutoLayout, type Doc, type GroupNode, type Node, type NodeId } from "@vash/schema";
import type { Command } from "./commands";
import { newNodeId } from "./insert";
import { aabb, boxCorners, decompose, fromTransform, matricesClose, multiply } from "./math";
import { checkPolicy, type EditMode } from "./policy";
import { parentOf } from "./scene";
import { refuse, siblingsOf, subtreeOf, topLevelSelection, type Plan } from "./selection-utils";

const positionOf = (doc: Doc, id: NodeId) => siblingsOf(doc, parentOf(doc, id)).indexOf(id);

/** Turns a plan into a refusal when a lock forbids its commands. */
function allowed(doc: Doc, command: Command, mode: EditMode, select: NodeId[]): Plan {
  const verdict = checkPolicy(doc, command, mode);
  return verdict.ok ? { ok: true, command, select } : refuse(verdict.reason);
}

/**
 * Wraps two or more layers of the same level in a new group. The group only translates (to the centre
 * of its members), so each member keeps its own rotation and scale and stays exactly where it was.
 */
export function planGroup(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, ids);
  if (roots.length < 2) return refuse("Select two or more layers to group.");
  const parent = parentOf(doc, roots[0]!);
  if (roots.some((id) => parentOf(doc, id) !== parent)) return refuse("Select layers at the same level to group them.");

  const list = siblingsOf(doc, parent);
  const ordered = [...roots].sort((a, b) => list.indexOf(a) - list.indexOf(b));
  const members = ordered.map((id) => doc.nodes[id]!);
  const box = aabb(members.flatMap((n) => boxCorners(n.width, n.height, fromTransform(n.transform))));
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;

  const created: GroupNode = {
    id: newNodeId(),
    type: "group",
    name: "Group",
    transform: { x: cx, y: cy, rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(1, box.maxX - box.minX),
    height: Math.max(1, box.maxY - box.minY),
    opacity: 1,
    visible: true,
    lock: "free",
    children: ordered,
  };
  const moved = ordered.flatMap((id): Node[] => {
    const [top, ...rest] = subtreeOf((n) => doc.nodes[n], id);
    return [{ ...top!, transform: { ...top!.transform, x: top!.transform.x - cx, y: top!.transform.y - cy } }, ...rest];
  });
  const command: Command = {
    type: "batch",
    commands: [
      ...ordered.map((id): Command => ({ type: "delete", id })),
      // Every member sits below the topmost one, and they are all removed first, so the group takes its place.
      { type: "insert", nodes: [created, ...moved], parent, index: list.indexOf(ordered.at(-1)!) - (ordered.length - 1) },
    ],
  };
  return allowed(doc, command, mode, [created.id]);
}

/**
 * Replaces each selected group by its children, in the group's place in the stack. A child's new
 * transform is the group's matrix times its own; if that would need shear the drawing could change,
 * so the whole ungroup is refused.
 */
export function planUngroup(doc: Doc, ids: readonly NodeId[], mode: EditMode): Plan {
  const top = topLevelSelection(doc, ids);
  const groups = top.filter((id) => doc.nodes[id]?.type === "group");
  if (groups.length === 0) return refuse("Select a group to ungroup.");

  const commands: Command[] = [];
  const select = top.filter((id) => !groups.includes(id));
  // Highest position first, so replacing one group never shifts the index of another in the same list.
  for (const id of [...groups].sort((a, b) => positionOf(doc, b) - positionOf(doc, a))) {
    const g = doc.nodes[id] as GroupNode;
    const parent = parentOf(doc, id);
    const at = positionOf(doc, id);
    const groupMatrix = fromTransform(g.transform);
    const lifted: Node[][] = [];
    for (const childId of g.children) {
      const child = doc.nodes[childId];
      if (!child) continue;
      const m = multiply(groupMatrix, fromTransform(child.transform));
      const transform = decompose(m);
      if (!matricesClose(fromTransform(transform), m)) return refuse("This group is stretched too far to ungroup.");
      const scales = [transform.scaleX, transform.scaleY].map(Math.abs);
      const outOfRange =
        scales.some((s) => s < LIMITS.scaleMin || s > LIMITS.scaleMax) ||
        Math.abs(transform.x) > LIMITS.coordinate ||
        Math.abs(transform.y) > LIMITS.coordinate;
      if (outOfRange) return refuse("This group is scaled too far to ungroup.");
      const [self, ...rest] = subtreeOf((n) => doc.nodes[n], childId);
      lifted.push([{ ...self!, transform, opacity: self!.opacity * g.opacity, visible: self!.visible && g.visible }, ...rest]);
    }
    commands.push({ type: "delete", id }, ...lifted.map((nodes, i): Command => ({ type: "insert", nodes, parent, index: at + i })));
    select.push(...lifted.map((nodes) => nodes[0]!.id));
  }
  return allowed(doc, { type: "batch", commands }, mode, select);
}

/** Builds commands to flow a group's children into a clean row or column auto-layout stack and fit the group box. */
export function relayoutGroupCommands(doc: Doc, groupId: NodeId, layoutOverride?: AutoLayout | null): Command[] {
  const g = doc.nodes[groupId];
  if (g?.type !== "group") return [];
  const layout = layoutOverride === undefined ? g.layout : layoutOverride;
  if (!layout) return [{ type: "update", id: groupId, patch: { layout: null } }];

  const items = g.children.map((id) => doc.nodes[id]).filter((n): n is Node => n !== undefined && n.visible);
  if (items.length === 0) return [{ type: "update", id: groupId, patch: { layout } }];

  const isRow = layout.direction === "row";
  const sizes = items.map((n) => ({
    id: n.id,
    transform: n.transform,
    w: Math.max(1, n.width * Math.abs(n.transform.scaleX)),
    h: Math.max(1, n.height * Math.abs(n.transform.scaleY)),
  }));
  const mainSum = sizes.reduce((sum, s) => sum + (isRow ? s.w : s.h), 0);
  const crossMax = Math.max(...sizes.map((s) => (isRow ? s.h : s.w)));
  const totalMain = mainSum + layout.gap * Math.max(0, sizes.length - 1) + layout.padding * 2;
  const totalCross = crossMax + layout.padding * 2;

  const commands: Command[] = [{
    type: "update",
    id: groupId,
    patch: {
      layout,
      width: Math.max(1, Math.round(isRow ? totalMain : totalCross)),
      height: Math.max(1, Math.round(isRow ? totalCross : totalMain)),
    },
  }];

  let cursor = -totalMain / 2 + layout.padding;
  for (const s of sizes) {
    const mainSize = isRow ? s.w : s.h;
    const crossSize = isRow ? s.h : s.w;
    const mainPos = cursor + mainSize / 2;
    const crossPos =
      layout.align === "start"
        ? -totalCross / 2 + layout.padding + crossSize / 2
        : layout.align === "end"
          ? totalCross / 2 - layout.padding - crossSize / 2
          : 0;
    commands.push({
      type: "update",
      id: s.id,
      patch: { transform: { ...s.transform, x: isRow ? mainPos : crossPos, y: isRow ? crossPos : mainPos } },
    });
    cursor += mainSize + layout.gap;
  }
  return commands;
}

/** Enables, updates, or clears auto-layout stack positioning on the selected group. */
export function planSetGroupLayout(doc: Doc, ids: readonly NodeId[], mode: EditMode, layout: AutoLayout | null): Plan {
  const roots = topLevelSelection(doc, ids);
  const g = roots.length === 1 ? doc.nodes[roots[0]!] : undefined;
  if (g?.type !== "group") return refuse("Select a group to configure auto-layout.");
  if (g.mask) return refuse("Release the mask before enabling auto-layout.");
  const commands = relayoutGroupCommands(doc, g.id, layout);
  if (commands.length === 0) return refuse("Nothing to lay out.");
  return allowed(doc, { type: "batch", commands }, mode, [g.id]);
}
