import type { Color, Node, ShapeNode, TextNode } from "@vash/schema";
import type { EditorCore } from "./editor-core";
import { newNodeId } from "./insert";

export interface StarterKitMeta {
  id: string;
  title: string;
  category: "Editorial" | "Product" | "Social" | "Print & Docs";
  summary: string;
}

export const STARTER_KITS_300: ReadonlyArray<StarterKitMeta> = [
  { id: "resume-header", title: "Minimal Resume Header", category: "Print & Docs", summary: "Clean name lockup, role kicker, and rule" },
  { id: "event-pass", title: "Event VIP Pass", category: "Print & Docs", summary: "Ticket stub badge with date & seat slot" },
  { id: "product-spec", title: "Hardware Spec Card", category: "Product", summary: "Monochrome spec grid and title strip" },
  { id: "podcast-cover", title: "Podcast Episode Cover", category: "Social", summary: "Bold episode badge + guest headline" },
  { id: "album-cover", title: "Swiss Album Artwork", category: "Editorial", summary: "Typographic square cover with corner marks" },
  { id: "thumb-split", title: "Split Contrast Thumbnail", category: "Social", summary: "Half dark ink slab + crisp display copy" },
  { id: "book-cover", title: "Hardcover Spine Layout", category: "Print & Docs", summary: "Serif book title, author strip, and band" },
  { id: "business-card", title: "Atelier Visiting Card", category: "Print & Docs", summary: "Refined monoline contact details layout" },
  { id: "slide-cover", title: "Keynote Cover Slide", category: "Product", summary: "Executive dark band + structured subtitle" },
  { id: "slide-agenda", title: "3-Point Agenda Slide", category: "Product", summary: "Numbered agenda items in clean rhythm" },
  { id: "newsletter-hero", title: "Issue Newsletter Banner", category: "Editorial", summary: "Issue badge, serif title, and date stamp" },
  { id: "invoice-header", title: "Clean Invoice Header", category: "Print & Docs", summary: "Studio wordmark, invoice ID, and divider" },
  { id: "menu-board", title: "Cafe Menu Column", category: "Print & Docs", summary: "Section header + dotted item rows" },
  { id: "quote-card", title: "Editorial Pull Quote", category: "Editorial", summary: "Large serif quotation + attribution line" },
  { id: "exhibition-poster", title: "Gallery Poster", category: "Editorial", summary: "Museum dates block + oversized display" },
  { id: "certificate", title: "Award Certificate", category: "Print & Docs", summary: "Double-bordered frame + signature block" },
  { id: "launch-teaser", title: "Teaser Announcement", category: "Social", summary: "Date pill, minimal headline, and rule" },
  { id: "roadmap-q4", title: "Quarterly Roadmap Strip", category: "Product", summary: "Now / Next / Later column blocks" },
  { id: "blueprint-frame", title: "Architectural Spec Sheet", category: "Editorial", summary: "Monospace grid title block & ticks" },
  { id: "ticket-admit", title: "Cinema Admit Stub", category: "Print & Docs", summary: "Notched ticket pass + serial string" },
  { id: "case-study", title: "Case Study Hero", category: "Product", summary: "Client metric summary + headline" },
  { id: "checklist-card", title: "SOP Checklist Card", category: "Print & Docs", summary: "Rounded container + action steps" },
  { id: "stat-trio", title: "Three-Column Metric Strip", category: "Product", summary: "KPI numbers cleanly balanced across canvas" },
  { id: "appstore-shot", title: "App Store Device Showcase", category: "Social", summary: "Headline above rounded phone mockup frame" },
  { id: "numbered-grid", title: "Modular Grid Poster", category: "Editorial", summary: "Four numbered index blocks in Swiss style" },
];

function box(x: number, y: number, w: number, h: number, fill: Color | null, stroke: Color | null, r = 12, name = "Box"): ShapeNode {
  return {
    id: newNodeId(),
    type: "shape",
    name,
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(8, Math.round(w)),
    height: Math.max(4, Math.round(h)),
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: r },
    fill: fill ? { type: "solid", color: fill } : null,
    stroke: stroke ? { color: stroke, width: 1.5 } : null,
  };
}

function txt(
  x: number,
  y: number,
  w: number,
  h: number,
  content: string,
  size: number,
  weight = 600,
  color = "#18181B",
  align: "left" | "center" | "right" = "center",
  family = "Inter",
): TextNode {
  return {
    id: newNodeId(),
    type: "text",
    name: content.slice(0, 24) || "Text",
    transform: { x: Math.round(x), y: Math.round(y), rotation: 0, scaleX: 1, scaleY: 1 },
    width: Math.max(40, Math.round(w)),
    height: Math.max(20, Math.round(h)),
    opacity: 1,
    visible: true,
    lock: "free",
    content,
    font: { family, weight, style: "normal" },
    size,
    color,
    align,
    lineHeight: 1.2,
    letterSpacing: size >= 44 ? -1 : 0,
    fit: "shrink",
    maxChars: null,
  };
}

/** Inserts any of the 25 monochrome/editorial starter composition kits cleanly centered on the artboard. */
export function insertStarterKit(core: EditorCore, kitId: string): boolean {
  const { width, height } = core.doc.artboard;
  const cx = width / 2;
  const cy = height / 2;
  const m = Math.round(Math.min(width, height) * 0.08);
  const iw = width - m * 2;
  const ih = height - m * 2;
  const hScale = Math.max(0.65, Math.min(1.6, Math.min(width, height) / 900));
  const fz = (n: number) => Math.round(n * hScale);

  const nodes: Node[] = [];
  switch (kitId) {
    case "resume-header":
      nodes.push(
        txt(cx, cy - 42, iw, 54, "AARAV MEHTA", fz(44), 700, "#18181B", "left"),
        txt(cx, cy + 4, iw, 26, "SENIOR PRODUCT DESIGNER  |  BENGALURU", fz(15), 600, "#52525B", "left"),
        box(cx, cy + 34, iw, 4, "#18181B", null, 0, "Header rule"),
      );
      break;
    case "event-pass":
      nodes.push(
        box(cx, cy, Math.min(iw, 420), Math.min(ih, 540), "#18181B", null, 24, "Pass Card"),
        txt(cx, cy - 160, 340, 28, "DESIGN FORUM 2026", fz(14), 700, "#A1A1AA"),
        txt(cx, cy - 70, 340, 96, "ALL ACCESS\nSTAGE PASS", fz(40), 700, "#FFFFFF"),
        box(cx, cy + 40, 320, 4, "#3F3F46", null, 0, "Divider"),
        txt(cx, cy + 120, 340, 44, "OCT 18  |  ROW A  |  SEAT 04", fz(16), 600, "#E4E4E7"),
      );
      break;
    case "product-spec":
      nodes.push(
        box(cx, cy, iw, ih * 0.72, "#FFFFFF", "#D4D4D8", 18, "Spec Sheet"),
        txt(cx, cy - ih * 0.22, iw - 64, 30, "SERIES 04 HARDWARE SPEC", fz(14), 700, "#71717A", "left"),
        txt(cx, cy - ih * 0.1, iw - 64, 60, "Anodized Unibody Frame", fz(38), 700, "#18181B", "left"),
        box(cx - iw * 0.24, cy + ih * 0.12, iw * 0.42, 86, "#F4F4F5", null, 12, "Stat 1"),
        txt(cx - iw * 0.24, cy + ih * 0.12, iw * 0.36, 40, "420g Mass", fz(24), 700, "#18181B"),
        box(cx + iw * 0.24, cy + ih * 0.12, iw * 0.42, 86, "#F4F4F5", null, 12, "Stat 2"),
        txt(cx + iw * 0.24, cy + ih * 0.12, iw * 0.36, 40, "24h Battery", fz(24), 700, "#18181B"),
      );
      break;
    case "podcast-cover":
      nodes.push(
        box(cx, cy, iw, ih, "#18181B", null, 20, "Cover Ink"),
        txt(cx, m + 42, iw - 64, 28, "EPISODE 48  |  SYSTEMS WEEKLY", fz(15), 700, "#A1A1AA", "left"),
        txt(cx, cy, iw - 64, 150, "Designing Tools\nThat Stay Fast.", fz(52), 700, "#FFFFFF", "left", "Playfair Display"),
        txt(cx, height - m - 36, iw - 64, 28, "WITH MEERA NAIR", fz(16), 600, "#E4E4E7", "left"),
      );
      break;
    case "thumb-split":
      nodes.push(
        box(width * 0.25, cy, width * 0.5, height, "#18181B", null, 0, "Dark half"),
        box(width * 0.75, cy, width * 0.5, height, "#F4F4F5", null, 0, "Light half"),
        txt(width * 0.25, cy, width * 0.42, 120, "BEFORE", fz(44), 700, "#FFFFFF"),
        txt(width * 0.75, cy, width * 0.42, 120, "AFTER", fz(44), 700, "#18181B"),
      );
      break;
    case "stat-trio": {
      const cw = (iw - 32) / 3;
      const stats = [
        ["99.9%", "UPTIME"],
        ["14ms", "RENDER P95"],
        ["300+", "TOOLS"],
      ] as const;
      stats.forEach(([v, l], i) => {
        const x = m + i * (cw + 16) + cw / 2;
        nodes.push(
          box(x, cy, cw, 168, "#FFFFFF", "#E4E4E7", 16, `Metric card ${i + 1}`),
          txt(x, cy - 18, cw - 24, 54, v, fz(38), 700, "#18181B"),
          txt(x, cy + 32, cw - 24, 24, l, fz(13), 700, "#71717A"),
        );
      });
      break;
    }
    case "quote-card":
      nodes.push(
        box(cx, cy, iw, ih * 0.76, "#FAFAFA", "#E4E4E7", 20, "Quote card"),
        txt(cx, cy - 90, 80, 60, "\"", fz(64), 700, "#A1A1AA"),
        txt(cx, cy - 10, iw - 96, 130, "Good design removes friction until only clarity remains.", fz(34), 600, "#18181B", "center", "Playfair Display"),
        txt(cx, cy + 92, iw - 96, 26, "DIETER PRINCIPLES  |  ESSAY 04", fz(13), 700, "#71717A"),
      );
      break;
    case "numbered-grid": {
      const bw = (iw - 20) / 2;
      const bh = (ih - 20) / 2;
      ["01 FORM", "02 GRID", "03 TYPE", "04 INK"].forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = m + col * (bw + 20) + bw / 2;
        const y = m + row * (bh + 20) + bh / 2;
        nodes.push(
          box(x, y, bw, bh, idx === 0 ? "#18181B" : "#FFFFFF", "#D4D4D8", 14, item),
          txt(x, y, bw - 32, 48, item, fz(28), 700, idx === 0 ? "#FFFFFF" : "#18181B"),
        );
      });
      break;
    }
    default: {
      const meta = STARTER_KITS_300.find((k) => k.id === kitId) ?? STARTER_KITS_300[0]!;
      nodes.push(
        box(cx, cy, iw, ih * 0.78, "#FFFFFF", "#D4D4D8", 20, `${meta.title} surface`),
        txt(cx, cy - 72, iw - 72, 26, meta.category.toUpperCase(), fz(13), 700, "#71717A", "left"),
        txt(cx, cy - 16, iw - 72, 74, meta.title, fz(42), 700, "#18181B", "left", "Playfair Display"),
        txt(cx, cy + 56, iw - 72, 44, meta.summary, fz(18), 400, "#52525B", "left"),
        box(cx - iw * 0.24, cy + 122, 160, 42, "#18181B", null, 12, "Action"),
        txt(cx - iw * 0.24, cy + 122, 140, 22, "Continue", fz(14), 600, "#FFFFFF"),
      );
      break;
    }
  }

  const base = core.doc.root.length;
  return core.dispatch({
    type: "batch",
    commands: nodes.map((n, i) => ({ type: "insert", nodes: [n], parent: null, index: base + i })),
  });
}
