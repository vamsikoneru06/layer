import { LIMITS, type Filters, type FrameNode, type GroupNode, type Node, type NodeId, type ShapeNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";

export type MockupKind = "phone" | "laptop" | "browser" | "polaroid";

const NEUTRAL_FILTERS: Filters = {
  preset: null,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vignette: 0,
  grain: 0,
  blur: 0,
  sharpen: 0,
};

function bezelRect(id: NodeId, name: string, x: number, y: number, w: number, h: number, cornerRadius: number, fillColor: string, strokeColor?: string): ShapeNode {
  return {
    id,
    type: "shape",
    name,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius },
    fill: { type: "solid", color: fillColor },
    stroke: strokeColor ? { color: strokeColor, width: 2 } : null,
  };
}

function screenFrame(id: NodeId, name: string, x: number, y: number, w: number, h: number, cornerRadius: number): FrameNode {
  return {
    id,
    type: "frame",
    name,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    shape: { kind: "rect", cornerRadius },
    content: null,
    filters: { ...NEUTRAL_FILTERS },
    placeholder: true,
  };
}

/** Inserts a grouped vector device/print mockup (`Phone`, `Laptop`, `Browser`, or `Polaroid`) with a ready photo frame. */
export function insertMockup(core: EditorCore, kind: MockupKind): boolean {
  const { doc } = core;
  const { width: W, height: H } = doc.artboard;
  const max = doc.kind === "template" ? LIMITS.templateNodes : LIMITS.designNodes;

  const groupId = newNodeId();
  let width: number;
  let height: number;
  let name = "Phone mockup";
  const children: Node[] = [];

  if (kind === "phone") {
    const scale = Math.min(1, (H * 0.72) / 660);
    width = Math.round(320 * scale);
    height = Math.round(640 * scale);
    children.push(
      bezelRect(newNodeId(), "Phone body", 0, 0, width, height, Math.round(42 * scale), "#1C1C1E", "#3A3A3C"),
      screenFrame(newNodeId(), "Screen photo", 0, 0, Math.round(292 * scale), Math.round(612 * scale), Math.round(30 * scale)),
      bezelRect(newNodeId(), "Dynamic island", 0, Math.round(-276 * scale), Math.round(86 * scale), Math.round(22 * scale), 11, "#000000"),
    );
  } else if (kind === "laptop") {
    name = "Laptop mockup";
    const scale = Math.min(1, (W * 0.78) / 720);
    width = Math.round(720 * scale);
    height = Math.round(440 * scale);
    const screenW = Math.round(620 * scale);
    const screenH = Math.round(388 * scale);
    children.push(
      bezelRect(newNodeId(), "Laptop lid", 0, Math.round(-14 * scale), screenW + Math.round(24 * scale), screenH + Math.round(24 * scale), Math.round(18 * scale), "#1C1C1E", "#3A3A3C"),
      screenFrame(newNodeId(), "Screen photo", 0, Math.round(-12 * scale), screenW, screenH, Math.round(8 * scale)),
      bezelRect(newNodeId(), "Laptop base", 0, Math.round(204 * scale), width, Math.round(20 * scale), 8, "#C7C7CC"),
    );
  } else if (kind === "browser") {
    name = "Browser window";
    const scale = Math.min(1, (W * 0.76) / 680);
    width = Math.round(680 * scale);
    height = Math.round(440 * scale);
    const barH = Math.round(36 * scale);
    children.push(
      bezelRect(newNodeId(), "Window card", 0, 0, width, height, 14, "#F5F5F7", "#D1D1D6"),
      bezelRect(newNodeId(), "Close dot", Math.round(-width / 2 + 20 * scale), Math.round(-height / 2 + barH / 2), 10, 10, 5, "#FF5F57"),
      bezelRect(newNodeId(), "Minimise dot", Math.round(-width / 2 + 36 * scale), Math.round(-height / 2 + barH / 2), 10, 10, 5, "#FEBC2E"),
      bezelRect(newNodeId(), "Zoom dot", Math.round(-width / 2 + 52 * scale), Math.round(-height / 2 + barH / 2), 10, 10, 5, "#28C840"),
      screenFrame(newNodeId(), "Viewport photo", 0, Math.round(barH / 2), width - 16, height - barH - 8, 8),
    );
  } else {
    name = "Polaroid frame";
    const scale = Math.min(1, (W * 0.56) / 400);
    width = Math.round(400 * scale);
    height = Math.round(480 * scale);
    children.push(
      bezelRect(newNodeId(), "Paper card", 0, 0, width, height, 6, "#FFFFFF", "#E5E5EA"),
      screenFrame(newNodeId(), "Photo", 0, Math.round(-36 * scale), Math.round(352 * scale), Math.round(352 * scale), 2),
    );
  }

  if (Object.keys(doc.nodes).length + 1 + children.length > max) {
    core.setChrome({ notice: `A design can have up to ${max} layers.` });
    return false;
  }

  const group: GroupNode = {
    id: groupId,
    type: "group",
    name,
    transform: { x: W / 2, y: H / 2, rotation: 0, scaleX: 1, scaleY: 1 },
    width,
    height,
    opacity: 1,
    visible: true,
    lock: "free",
    children: children.map((c) => c.id),
  };

  const ok = core.dispatch({ type: "insert", nodes: [group, ...children], parent: null, index: doc.root.length });
  if (ok) core.select([group.id]);
  return ok;
}
