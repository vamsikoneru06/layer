import { createEmptyDoc, validateDoc, type ShapeNode, type TableNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  EditorCore,
  extractMergeFields,
  formatQrPayload,
  generateHookHeadlines,
  insertCalendarGrid,
  insertDiagramWidget,
  insertFlowchartNode,
  insertStatCard,
  insertStructuredTable,
  insertSvgPath,
  insertSymbolGlyph,
  insertTypographyScale,
  insertWordCloud,
  layoutText,
  parseMarkdownTable,
  parseSvgSnippet,
  planConnector,
  planDataMerge,
  planFitTextBox,
  planImportMarkdownTable,
  planSnapTypographyScale,
  planSortTableRows,
  planSyncTextStyle,
  planTransposeTable,
  shapeToSvgMarkup,
} from "./index";

const measure = (text: string, _font: unknown, size: number) => text.length * size * 0.55;

function textNode(id: string, content: string, size = 32, y = 200): TextNode {
  return {
    id,
    type: "text",
    name: id,
    transform: { x: 400, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 400,
    height: 120,
    opacity: 1,
    visible: true,
    lock: "free",
    content,
    font: { family: "Inter", weight: 600, style: "normal" },
    size,
    color: "#1D1D1F",
    align: "left",
    lineHeight: 1.3,
    letterSpacing: 0,
    fit: "none",
    maxChars: null,
  };
}

describe("Batch B: Typography, diagrams, tables, SVG import & data merge", () => {
  it("diagram & content generators produce valid schema nodes", () => {
    const doc = createEmptyDoc({ id: "b1", kind: "design", title: "Diagrams", format: "custom", size: { width: 1000, height: 1000 } });
    const core = new EditorCore(doc);
    expect(insertTypographyScale(core, 1.333, 24)).toBe(true);
    expect(insertStatCard(core, { metric: "99.4%", label: "Uptime" })).toBe(true);
    expect(insertFlowchartNode(core, "decision", "Valid?")).toBe(true);
    expect(insertDiagramWidget(core, "progress-ring", 68)).toBe(true);
    expect(insertDiagramWidget(core, "timeline-roadmap")).toBe(true);
    expect(insertCalendarGrid(core, 2026, 12)).toBe(true);
    expect(insertWordCloud(core, "Design:8, Vector:6, Color:5, Type:4")).toBe(true);
    expect(insertSymbolGlyph(core, "✓", "Check")).toBe(true);
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);

    // Connect two boxes
    const ids = Object.values(core.doc.nodes).filter((n) => n.type === "group").slice(0, 2).map((n) => n.id);
    const conn = planConnector(core.doc, ids, "curved", "design");
    expect(conn.ok).toBe(true);
  });

  it("table-ops supports structured presets, sorting, transposing & markdown import", () => {
    const doc = createEmptyDoc({ id: "b2", kind: "design", title: "Tables", format: "custom", size: { width: 1000, height: 1000 } });
    const core = new EditorCore(doc);
    expect(insertStructuredTable(core, "invoice")).toBe(true);
    const tid = core.doc.root[0]!;

    const sorted = planSortTableRows(core.doc, tid, 2, true, "design");
    expect(sorted.ok).toBe(true);
    if (sorted.ok) core.dispatch(sorted.command);

    const transposed = planTransposeTable(core.doc, tid, "design");
    expect(transposed.ok).toBe(true);
    if (transposed.ok) core.dispatch(transposed.command);
    expect((core.doc.nodes[tid] as TableNode).rows.length).toBe(4);

    const parsed = parseMarkdownTable("| Plan | Price |\n|---|---|\n| Free | 0 |\n| Studio | 0 |");
    expect(parsed?.length).toBe(3);
    const imp = planImportMarkdownTable(core.doc, tid, "| A | B |\n|---|---|\n| 1 | 2 |", "design");
    expect(imp.ok).toBe(true);
  });

  it("SVG import/export & structured QR payloads work accurately", () => {
    const doc = createEmptyDoc({ id: "b3", kind: "design", title: "SVG", format: "custom", size: { width: 800, height: 800 } });
    const core = new EditorCore(doc);
    const parsed = parseSvgSnippet('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');
    expect(parsed?.d).toBeTruthy();
    expect(insertSvgPath(core, "M0 0L100 0L50 100Z")).toBe(true);
    const shape = core.doc.nodes[core.doc.root[0]!] as ShapeNode;
    expect(shapeToSvgMarkup(shape)).toContain("<svg");

    expect(formatQrPayload({ kind: "wifi", ssid: "Studio", password: "secret", security: "WPA" })).toBe("WIFI:T:WPA;S:Studio;P:secret;;");
    expect(formatQrPayload({ kind: "vcard", name: "Ada Lovelace", email: "ada@example.org" })).toContain("BEGIN:VCARD");
  });

  it("typography helpers, paraGap/smallCaps layout & data merge execute cleanly", () => {
    const doc = createEmptyDoc({ id: "b4", kind: "design", title: "Text", format: "custom", size: { width: 1000, height: 1000 } });
    const t1 = textNode("t1", "Hello {{name}}\nLine two", 36, 200);
    t1.paraGap = 24;
    t1.smallCaps = true;
    const t2 = textNode("t2", "Role {{role}}", 19, 400);
    doc.nodes.t1 = t1;
    doc.nodes.t2 = t2;
    doc.root = ["t1", "t2"];

    const laid0 = layoutText({ ...t1, paraGap: 0 }, measure);
    const laid24 = layoutText(t1, measure);
    expect(laid24.height).toBeGreaterThan(laid0.height);

    expect(extractMergeFields(doc)).toEqual(["name", "role"]);
    const merged = planDataMerge(doc, { name: "VASH", role: "Designer" }, "design");
    expect(merged.ok).toBe(true);
    const fit = planFitTextBox(doc, "t1", measure, "design");
    expect(fit.ok).toBe(true);
    const sync = planSyncTextStyle(doc, "t1", "all", "design");
    expect(sync.ok).toBe(true);
    const snap = planSnapTypographyScale(doc, 16, 1.25, "design");
    expect(snap.ok).toBe(true);
    expect(generateHookHeadlines("Vector Art").length).toBe(5);
  });
});
