import type { Color, Doc, Node, NodeId, ShapeNode, TextNode } from "@vash/schema";
import { auditDesign } from "./audit";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { encodeQr, qrPath } from "./qr";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Batch renames selected layers with prefix, suffix, or sequential numbering (`01, 02...`). */
export function planBatchRenameLayers(
  doc: Doc,
  selection: readonly NodeId[],
  pattern: { base?: string; prefix?: string; suffix?: string; numbered?: boolean },
  mode: EditMode,
): Plan {
  const targets = selection.filter((id) => Boolean(doc.nodes[id]));
  if (targets.length === 0) return refuse("Select layers to rename.");
  const cmds: Command[] = targets.map((id, i) => {
    const n = doc.nodes[id]!;
    const coreName = pattern.base?.trim() ? pattern.base.trim() : n.name;
    const num = pattern.numbered ? ` ${String(i + 1).padStart(2, "0")}` : "";
    const next = `${pattern.prefix ?? ""}${coreName}${pattern.suffix ?? ""}${num}`.slice(0, 80);
    return { type: "update", id, patch: { name: next } };
  });
  return checked(doc, { type: "batch", commands: cmds }, mode, targets, `Renamed ${targets.length} layer(s).`);
}

/** Computes layer tree summary metrics across the active page. */
export function layerTreeStats(doc: Doc): { total: number; groups: number; hidden: number; locked: number; assets: number } {
  const all = Object.values(doc.nodes);
  return {
    total: all.length,
    groups: all.filter((n) => n.type === "group").length,
    hidden: all.filter((n) => !n.visible).length,
    locked: all.filter((n) => n.lock !== "free").length,
    assets: Object.keys(doc.assets).length,
  };
}

/** Locks or unlocks all layers matching a given layer type. */
export function planLockByKind(doc: Doc, kind: Node["type"] | "all", lock: Node["lock"], mode: EditMode): Plan {
  const ids = Object.values(doc.nodes)
    .filter((n) => (kind === "all" ? true : n.type === kind))
    .map((n) => n.id);
  if (ids.length === 0) return refuse("No matching layers found.");
  return checked(doc, { type: "batch", commands: ids.map((id) => ({ type: "update", id, patch: { lock } })) }, mode, ids, `Updated lock state on ${ids.length} layer(s).`);
}

/** Fixes every WCAG contrast issue across text layers on the active page in one undoable batch. */
export function planFixAllContrastIssues(doc: Doc, mode: EditMode): Plan {
  const issues = auditDesign(doc).filter((i) => i.nodeId && i.fixColor);
  if (issues.length === 0) return refuse("All text contrast passes WCAG AA.");
  const cmds: Command[] = issues.map((i) => ({ type: "update", id: i.nodeId!, patch: { color: i.fixColor! } }));
  return checked(doc, { type: "batch", commands: cmds }, mode, issues.map((i) => i.nodeId!), `Fixed contrast on ${issues.length} text layer(s).`);
}

/** Populates sensible default alt text on frames missing screen-reader descriptions. */
export function planSuggestMissingAltText(doc: Doc, mode: EditMode): Plan {
  const targets = Object.values(doc.nodes).filter((n) => n.type === "frame" && n.content && !n.alt?.trim());
  if (targets.length === 0) return refuse("No frames missing alt text.");
  const cmds: Command[] = targets.map((n) => ({
    type: "update",
    id: n.id,
    patch: { alt: n.name && !/^Frame|^Photo/i.test(n.name) ? n.name : "Placed photograph" },
  }));
  return checked(doc, { type: "batch", commands: cmds }, mode, targets.map((t) => t.id), `Added alt text to ${targets.length} frame(s).`);
}

/** Flips artboard background & solid layer inks between light and dark monochrome themes cleanly. */
export function planFlipLightDarkTheme(doc: Doc, mode: EditMode): Plan {
  const swapHex = (c: Color): Color => {
    const up = c.toUpperCase();
    if (up === "#FFFFFF" || up === "#F8FAFC" || up === "#F4F4F5" || up === "#FAFAFA") return "#18181B";
    if (up === "#1D1D1F" || up === "#18181B" || up === "#111111" || up === "#000000" || up === "#0F172A") return "#F4F4F5";
    return c;
  };
  const cmds: Command[] = [];
  if (doc.artboard.background.type === "solid") {
    cmds.push({ type: "artboard", patch: { background: { type: "solid", color: swapHex(doc.artboard.background.color) } } });
  }
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "text") cmds.push({ type: "update", id: n.id, patch: { color: swapHex(n.color) } });
    else if (n.type === "shape" && n.fill?.type === "solid") cmds.push({ type: "update", id: n.id, patch: { fill: { type: "solid", color: swapHex(n.fill.color) } } });
  }
  if (cmds.length === 0) return refuse("Nothing theme-compatible to flip.");
  return checked(doc, { type: "batch", commands: cmds }, mode, [], "Flipped light / dark page palette.");
}

/** Wraps two selected layers into a clip-mask Group directly (`bottom` masks `top`). */
export function planAutoClipFrame(doc: Doc, selection: readonly NodeId[], mode: EditMode): Plan {
  const roots = topLevelSelection(doc, selection);
  if (roots.length < 2) return refuse("Select bottom mask layer + at least 1 content layer.");
  const items = roots.map((id) => doc.nodes[id]).filter((n): n is Node => Boolean(n));
  if (items.length < 2) return refuse("Select valid layers.");
  const minX = Math.min(...items.map((n) => n.transform.x - n.width / 2));
  const minY = Math.min(...items.map((n) => n.transform.y - n.height / 2));
  const maxX = Math.max(...items.map((n) => n.transform.x + n.width / 2));
  const maxY = Math.max(...items.map((n) => n.transform.y + n.height / 2));
  const gx = round2((minX + maxX) / 2);
  const gy = round2((minY + maxY) / 2);
  const groupId = newNodeId();
  const children = items.map((n) => ({
    ...structuredClone(n),
    transform: { ...n.transform, x: round2(n.transform.x - gx), y: round2(n.transform.y - gy) },
  }));
  const cmds: Command[] = [
    ...items.map((n) => ({ type: "delete", id: n.id }) as Command),
    {
      type: "insert",
      nodes: [
        {
          id: groupId,
          type: "group",
          name: "Clip mask",
          transform: { x: gx, y: gy, rotation: 0, scaleX: 1, scaleY: 1 },
          width: Math.max(10, Math.round(maxX - minX)),
          height: Math.max(10, Math.round(maxY - minY)),
          opacity: 1,
          visible: true,
          lock: "free",
          children: children.map((c) => c.id),
          mask: true,
        },
        ...children,
      ],
      parent: null,
      index: Math.max(0, doc.root.length - items.length),
    },
  ];
  return checked(doc, { type: "batch", commands: cmds }, mode, [groupId], "Created clip mask group.");
}

/** Replaces `{{token}}` placeholders in-memory without mutating the underlying document (for preview). */
export function previewDocWithTokens(doc: Doc, values: Record<string, string>): Doc {
  const clone = structuredClone(doc);
  for (const n of Object.values(clone.nodes)) {
    if (n.type === "text") {
      let next = n.content;
      for (const [k, v] of Object.entries(values)) next = next.split(`{{${k}}}`).join(v);
      (n as TextNode).content = next;
    }
  }
  return clone;
}

/** Extracts cohesive primary brand tokens cleanly from any existing document. */
export function extractBrandKitFromDoc(doc: Doc): { primary: Color; secondary: Color; background: Color; headingFont: string; bodyFont: string } {
  const colors: Color[] = [];
  const fonts: string[] = [];
  for (const n of Object.values(doc.nodes)) {
    if (n.type === "shape" && n.fill?.type === "solid") colors.push(n.fill.color);
    if (n.type === "text") {
      colors.push(n.color);
      fonts.push(n.font.family);
    }
  }
  const bg = doc.artboard.background.type === "solid" ? doc.artboard.background.color : "#FFFFFF";
  return {
    primary: colors[0] ?? "#1D1D1F",
    secondary: colors[1] ?? "#0F766E",
    background: bg,
    headingFont: fonts[0] ?? "Space Grotesk",
    bodyFont: fonts[1] ?? fonts[0] ?? "Inter",
  };
}

/** Inserts a customizable rounded-dot QR block using crisp vector paths onto the canvas. */
export function insertRoundedQrBlock(core: EditorCore, text: string, color: Color = "#1D1D1F"): boolean {
  const qr = encodeQr(text);
  if (!qr) return false;
  const path = qrPath(qr, 2);
  const { width, height } = core.doc.artboard;
  const side = Math.round(Math.min(width, height) * 0.28);
  const shape: ShapeNode = {
    id: newNodeId(),
    type: "shape",
    name: "Rounded QR",
    transform: { x: Math.round(width / 2), y: Math.round(height / 2), rotation: 0, scaleX: 1, scaleY: 1 },
    width: side,
    height: side,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "path", d: path },
    fill: { type: "solid", color },
    stroke: null,
  };
  return core.dispatch({ type: "insert", nodes: [shape], parent: null, index: core.doc.root.length });
}
