import { createEmptyDoc, parseDoc, type GroupNode, type ShapeNode } from "@vash/schema";
import { expect, it } from "vitest";
import { EditorCore } from "./editor-core";
import { planAutoClipFrame } from "./creator-pro";
import { planMotionGhostTrail } from "./motion-pro";
import { runPlan } from "./edit-ops";
import { planGroup } from "./structure";

const shape = (id: string, x: number): ShapeNode => ({
  id, type: "shape", name: id, transform: { x, y: 100, rotation: 0, scaleX: 1, scaleY: 1 }, width: 100, height: 100, opacity: 1, visible: true, lock: "free",
  geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#FF0000" }, stroke: null,
});

/** Layers a and b in a group, with c beside it. */
function setup() {
  const doc = createEmptyDoc({ id: "d1", kind: "design", title: "T", format: "custom", size: { width: 1000, height: 1000 } });
  for (const n of [shape("a", 100), shape("b", 300), shape("c", 600)]) doc.nodes[n.id] = n;
  doc.root = ["a", "b", "c"];
  const core = new EditorCore(doc);
  runPlan(core, planGroup(core.doc, ["a", "b"], "design"));
  return { core, group: core.doc.root[0]! };
}

it("trails a group with whole copies of it, behind the original", () => {
  const { core, group } = setup();
  runPlan(core, planMotionGhostTrail(core.doc, [group], "design"));
  expect(core.doc.root).toHaveLength(5);
  expect(core.doc.root.indexOf(group)).toBe(3);
  const inside = core.doc.root.slice(0, 4).flatMap((id) => (core.doc.nodes[id] as GroupNode).children);
  expect(new Set(inside).size).toBe(8);
  expect(parseDoc(structuredClone(core.doc)).ok).toBe(true);
});

it("trails a layer inside a group next to that layer", () => {
  const { core, group } = setup();
  runPlan(core, planMotionGhostTrail(core.doc, ["a"], "design"));
  expect(core.doc.root).toEqual([group, "c"]);
  expect((core.doc.nodes[group] as GroupNode).children).toHaveLength(5);
});

it("clips a group without losing what is in it, and won't reach into one", () => {
  const { core, group } = setup();
  expect(planAutoClipFrame(core.doc, ["a", "c"], "design").ok).toBe(false);
  runPlan(core, planAutoClipFrame(core.doc, ["c", group], "design"));
  const mask = core.doc.nodes[core.doc.root[0]!] as GroupNode;
  expect(mask).toMatchObject({ type: "group", mask: true, children: [group, "c"] });
  expect((core.doc.nodes[group] as GroupNode).children).toEqual(["a", "b"]);
  expect(parseDoc(structuredClone(core.doc)).ok).toBe(true);
});
