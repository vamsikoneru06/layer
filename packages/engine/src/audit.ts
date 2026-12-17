import type { Doc, NodeId } from "@vash/schema";
import { contrastRatio, suggestContrastColor } from "./color-harmony";
import { worldBounds } from "./hit-test";
import { isOutOfCmykGamut } from "./workspace-studio";

export interface AuditIssue {
  id: string;
  severity: "warn" | "info";
  title: string;
  detail: string;
  nodeId?: NodeId;
  /** Optional safe suggested fix (e.g. hex colour for low contrast). */
  fixColor?: string;
}

/** Scans the active page for accessibility, legibility, missing media/alt text and off-canvas layers. */
export function auditDesign(doc: Doc): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const { width: W, height: H, background } = doc.artboard;
  const bgHex =
    background.type === "solid"
      ? background.color
      : background.type === "linear" || background.type === "radial" || background.type === "conic"
        ? (background.stops[0]?.color ?? "#FFFFFF")
        : "#FFFFFF";

  const seen = new Set<NodeId>();
  const walk = (ids: readonly NodeId[]) => {
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const n = doc.nodes[id];
      if (!n) continue;
      if (n.visible) {
        const box = worldBounds(doc, id);
        if (box && (box.maxX < 0 || box.minX > W || box.maxY < 0 || box.minY > H)) {
          issues.push({
            id: `offcanvas:${id}`,
            severity: "warn",
            title: `"${n.name}" is outside the canvas`,
            detail: "This layer sits completely outside the artboard and won't appear in exports.",
            nodeId: id,
          });
        }
      }
      if (n.type === "text") {
        if (n.size < 10) {
          issues.push({
            id: `small-text:${id}`,
            severity: "info",
            title: `Small text in "${n.name}" (${Math.round(n.size)} px)`,
            detail: "Text smaller than 10 px may be hard to read on mobile or in print.",
            nodeId: id,
          });
        }
        const against = n.highlight?.color ?? bgHex;
        const ratio = contrastRatio(n.color, against);
        const minRatio = n.size >= 24 ? 3 : 4.5;
        if (ratio < minRatio) {
          issues.push({
            id: `contrast:${id}`,
            severity: "warn",
            title: `Low contrast on "${n.name}" (${ratio.toFixed(1)}:1)`,
            detail: `WCAG AA recommends at least ${minRatio}:1 for legibility.`,
            nodeId: id,
            fixColor: suggestContrastColor(n.color, against, minRatio),
          });
        }
      } else if (n.type === "frame") {
        if (!n.content && n.placeholder) {
          issues.push({
            id: `empty-frame:${id}`,
            severity: "info",
            title: `Empty photo slot "${n.name}"`,
            detail: "Drop a photo into this frame before exporting.",
            nodeId: id,
          });
        } else if (n.content) {
          const asset = doc.assets[n.content.assetId];
          if (asset && "width" in asset && asset.width * 1.5 < n.width) {
            issues.push({
              id: `low-dpi:${id}`,
              severity: "warn",
              title: `Low photo resolution in "${n.name}"`,
              detail: `Image is ${asset.width}×${asset.height} px inside a ${Math.round(n.width)}×${Math.round(n.height)} px frame.`,
              nodeId: id,
            });
          }
          if (!n.alt?.trim()) {
            issues.push({
              id: `alt:${id}`,
              severity: "info",
              title: `Missing alt text on "${n.name}"`,
              detail: "Add alt text for screen readers and accessible exports.",
              nodeId: id,
            });
          }
        }
      } else if (n.type === "table") {
        if (n.fontSize < 9) {
          issues.push({
            id: `small-table:${id}`,
            severity: "info",
            title: `Small table text in "${n.name}" (${Math.round(n.fontSize)} px)`,
            detail: "Increase table font size above 9 px for clarity.",
            nodeId: id,
          });
        }
      }
      const printHex = n.type === "text" ? n.color : n.type === "shape" && n.fill?.type === "solid" ? n.fill.color : null;
      if (printHex && isOutOfCmykGamut(printHex)) {
        issues.push({
          id: `cmyk-gamut:${id}`,
          severity: "info",
          title: `Bright RGB colour on "${n.name}" (${printHex})`,
          detail: "High-saturation neon RGB hues can look duller in CMYK print.",
          nodeId: id,
        });
      }
      if (n.type === "group") walk(n.children);
    }
  };
  walk(doc.root);
  return issues;
}
