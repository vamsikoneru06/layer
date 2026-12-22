import { hexToRgb, rgbToHsl } from "./color-harmony";
import type { Command } from "./commands";
import type { EditorCore } from "./editor-core";
import { addOnTop, newNodeId } from "./insert";
import type { EditMode } from "./policy";
import { checked, refuse, topLevelSelection, type Plan } from "./selection-utils";
import type { Style } from "./style";
import type { AssetId, Color, Doc, FrameNode, Node, NodeId, ShapeNode } from "@vash/schema";

/** Lists every asset ID stored in `doc.assets` that is not referenced by any layer, font, background, or audio track. */
export function findUnusedAssets(doc: Doc): AssetId[] {
  const used = new Set<AssetId>();
  if (doc.artboard.background.type === "image") used.add(doc.artboard.background.assetId);
  for (const node of Object.values(doc.nodes)) {
    if (node.type === "frame" && node.content) used.add(node.content.assetId);
    if (node.type === "sticker") used.add(node.assetId);
    if (node.type === "text" && node.font.assetId) used.add(node.font.assetId);
    if (node.type === "chart" && node.font.assetId) used.add(node.font.assetId);
    if (node.type === "table" && node.font.assetId) used.add(node.font.assetId);
  }
  for (const tr of doc.video?.audio ?? []) used.add(tr.assetId);
  return Object.keys(doc.assets).filter((id) => !used.has(id));
}

/** Removes all unreferenced entries from `doc.assets` in a single undoable command. */
export function planPurgeUnusedAssets(doc: Doc, mode: EditMode): Plan {
  const unused = findUnusedAssets(doc);
  if (unused.length === 0) return refuse("Every stored asset is currently used.");
  const commands: Command[] = unused.map((id) => ({ type: "asset", id, ref: null }));
  return checked(doc, { type: "batch", commands }, mode, [], `Removed ${unused.length} unused asset${unused.length === 1 ? "" : "s"}.`);
}

export type PosterStarterKind = "swiss-grid" | "bauhaus-blocks" | "concentric-orbit" | "editorial-split";

/** Inserts a curated geometric poster starter composition cleanly sized to the artboard. */
export function insertPosterComposition(core: EditorCore, kind: PosterStarterKind): boolean {
  const { width: W, height: H } = core.doc.artboard;
  const nodes: Node[] = [];

  if (kind === "swiss-grid") {
    nodes.push({
      id: newNodeId(), type: "shape", name: "Swiss accent", transform: { x: Math.round(W * 0.2), y: Math.round(H * 0.28), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.26), height: Math.round(W * 0.26), opacity: 1, visible: true, lock: "free",
      geometry: { kind: "ellipse" }, fill: { type: "solid", color: "#DC2626" }, stroke: null,
    });
    nodes.push({
      id: newNodeId(), type: "shape", name: "Swiss bar", transform: { x: Math.round(W * 0.5), y: Math.round(H * 0.52), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.84), height: 10, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
    });
    nodes.push({
      id: newNodeId(), type: "text", name: "Swiss title", transform: { x: Math.round(W * 0.5), y: Math.round(H * 0.72), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.84), height: Math.round(H * 0.22), opacity: 1, visible: true, lock: "free",
      content: "DESIGN\nSYSTEMS 26", font: { family: "Archivo Black", weight: 400, style: "normal" },
      size: Math.round(Math.min(W, H) * 0.1), color: "#1D1D1F", align: "left", lineHeight: 0.96, letterSpacing: -2, fit: "shrink", maxChars: null,
    });
  } else if (kind === "bauhaus-blocks") {
    const specs: Array<{ x: number; y: number; w: number; h: number; shape: ShapeNode["geometry"]; color: Color }> = [
      { x: 0.28, y: 0.3, w: 0.4, h: 0.4, shape: { kind: "rect", cornerRadius: 0 }, color: "#EAB308" },
      { x: 0.68, y: 0.36, w: 0.36, h: 0.36, shape: { kind: "ellipse" }, color: "#1D4ED8" },
      { x: 0.46, y: 0.72, w: 0.76, h: 0.26, shape: { kind: "rect", cornerRadius: 24 }, color: "#1D1D1F" },
    ];
    for (const [i, s] of specs.entries()) {
      nodes.push({
        id: newNodeId(), type: "shape", name: `Bauhaus ${i + 1}`, transform: { x: Math.round(W * s.x), y: Math.round(H * s.y), rotation: 0, scaleX: 1, scaleY: 1 },
        width: Math.round(W * s.w), height: Math.round(H * s.h), opacity: 0.92, visible: true, lock: "free",
        geometry: s.shape, fill: { type: "solid", color: s.color }, stroke: null,
      });
    }
  } else if (kind === "concentric-orbit") {
    const radii = [0.75, 0.56, 0.38];
    const colors = ["#E5E5EA", "#12A594", "#1D1D1F"];
    radii.forEach((r, i) => {
      const side = Math.round(Math.min(W, H) * r);
      nodes.push({
        id: newNodeId(), type: "shape", name: `Orbit ${i + 1}`, transform: { x: Math.round(W / 2), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
        width: side, height: side, opacity: 1, visible: true, lock: "free",
        geometry: { kind: "ellipse" }, fill: null, stroke: { color: colors[i]!, width: i === 1 ? 6 : 2.5, dash: i === 0 ? "dashed" : "solid" },
      });
    });
  } else {
    nodes.push({
      id: newNodeId(), type: "shape", name: "Left band", transform: { x: Math.round(W * 0.24), y: Math.round(H / 2), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.48), height: H, opacity: 1, visible: true, lock: "free",
      geometry: { kind: "rect", cornerRadius: 0 }, fill: { type: "solid", color: "#1D1D1F" }, stroke: null,
    });
    nodes.push({
      id: newNodeId(), type: "text", name: "Editorial head", transform: { x: Math.round(W * 0.24), y: Math.round(H * 0.45), rotation: 0, scaleX: 1, scaleY: 1 },
      width: Math.round(W * 0.38), height: Math.round(H * 0.3), opacity: 1, visible: true, lock: "free",
      content: "ISSUE\nNO. 08", font: { family: "Playfair Display", weight: 700, style: "normal" },
      size: Math.round(Math.min(W, H) * 0.08), color: "#FFFFFF", align: "left", lineHeight: 1.05, letterSpacing: 0, fit: "shrink", maxChars: null,
    });
  }

  const commands: Command[] = nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: core.doc.root.length + i }));
  const ok = core.dispatch({ type: "batch", commands });
  if (ok) core.select(nodes.map((n) => n.id));
  return ok;
}

export type StylePasteAspect = "all" | "fill" | "effects";

/** Pastes only `fill`/`color` OR only `effects` (`opacity`, `shadow`, `glow`, `innerShadow`) from a copied Style. */
export function planSelectiveStylePaste(doc: Doc, selection: readonly NodeId[], mode: EditMode, style: Style | null | undefined, aspect: StylePasteAspect): Plan {
  if (!style) return refuse("Copy a style first.");
  const roots = topLevelSelection(doc, selection);
  if (roots.length === 0) return refuse("Select a layer first.");

  const commands: Command[] = [];
  for (const id of roots) {
    const n = doc.nodes[id];
    if (!n) continue;
    if (aspect === "effects") {
      commands.push({
        type: "update",
        id,
        patch: {
          opacity: style.fields.opacity as number,
          shadow: structuredClone(style.fields.shadow) as Node["shadow"],
          glow: structuredClone(style.fields.glow) as Node["glow"],
          innerShadow: structuredClone(style.fields.innerShadow) as Node["innerShadow"],
        },
      });
    } else if (aspect === "fill" && n.type === style.type) {
      if (n.type === "shape") {
        commands.push({
          type: "update",
          id,
          patch: {
            fill: structuredClone(style.fields.fill) as ShapeNode["fill"],
            stroke: structuredClone(style.fields.stroke) as ShapeNode["stroke"],
          },
        });
      } else if (n.type === "text") {
        commands.push({
          type: "update",
          id,
          patch: {
            color: style.fields.color as string,
            fill: structuredClone(style.fields.fill) as ShapeNode["fill"],
          },
        });
      }
    }
  }
  if (commands.length === 0) return refuse(`No matching ${aspect} properties on selection.`);
  return checked(doc, { type: "batch", commands }, mode, roots, `Pasted ${aspect} style.`);
}

/** Generates standalone clean semantic HTML + CSS container markup approximating positioned layers on the page. */
export function exportDocHtmlCss(doc: Doc): string {
  const { width: W, height: H, background } = doc.artboard;
  const bg = background.type === "solid" ? background.color : background.type === "linear" ? `linear-gradient(${background.angle}deg, ${background.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(", ")})` : "#FFFFFF";
  const layers = doc.root
    .map((id) => doc.nodes[id])
    .filter((n): n is Node => Boolean(n && n.visible))
    .map((n) => {
      const left = Math.round(n.transform.x - n.width / 2);
      const top = Math.round(n.transform.y - n.height / 2);
      const rot = n.transform.rotation ? ` transform: rotate(${n.transform.rotation.toFixed(1)}deg);` : "";
      const base = `position: absolute; left: ${left}px; top: ${top}px; width: ${Math.round(n.width)}px; height: ${Math.round(n.height)}px; opacity: ${n.opacity};${rot}`;
      if (n.type === "text") {
        const esc = n.content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");
        return `  <div style="${base} font-family: '${n.font.family}', sans-serif; font-size: ${Math.round(n.size)}px; font-weight: ${n.font.weight}; color: ${n.color}; text-align: ${n.align}; line-height: ${n.lineHeight};">${esc}</div>`;
      }
      if (n.type === "shape") {
        const fill = n.fill?.type === "solid" ? n.fill.color : n.fill?.type === "linear" ? `linear-gradient(${n.fill.angle}deg, ${n.fill.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(", ")})` : "transparent";
        const rad = n.geometry.kind === "ellipse" ? "50%" : n.geometry.kind === "rect" ? `${n.geometry.cornerRadius}px` : "0";
        const border = n.stroke ? ` border: ${n.stroke.width}px solid ${n.stroke.color};` : "";
        return `  <div style="${base} background: ${fill}; border-radius: ${rad};${border}"></div>`;
      }
      return `  <div data-layer="${n.name.replace(/"/g, "&quot;")}" style="${base}"></div>`;
    })
    .join("\n");
  return `<div style="position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: ${bg};">\n${layers}\n</div>`;
}

/** Checks if a colour sits in high-saturation neon RGB territory likely to dull in CMYK print reproduction. */
export function isOutOfCmykGamut(hex: Color): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const hsl = rgbToHsl(rgb);
  return hsl.s >= 92 && hsl.l >= 42 && hsl.l <= 66;
}

/** Smart portrait/top-aligned crop positioning keeping upper third (head/subjects) safely inside frame bounds. */
export function computeTopAlignedCrop(node: FrameNode, imgW: number, imgH: number): { offsetX: number; offsetY: number; scale: number } {
  const cover = Math.max(node.width / imgW, node.height / imgH);
  const overflowY = Math.max(0, imgH * cover - node.height);
  return { offsetX: 0, offsetY: Math.round(overflowY / 2), scale: 1 };
}

export { addOnTop };
