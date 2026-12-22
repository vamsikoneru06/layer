import { createEmptyDoc, validateDoc, type Doc, type GroupNode, type Node, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  barcodePath,
  collectDocFonts,
  contrastRatio,
  csvToChartData,
  csvToTableRows,
  EditorCore,
  formatTextContent,
  generateHarmony,
  insertBarcode,
  insertMockup,
  matchSizeSelection,
  nextSampleCopy,
  planReplaceFont,
  planSetGroupLayout,
  runPlan,
  suggestContrastColor,
  wcagGrade,
} from "./index";

function makeText(id: string, content: string, family = "Inter"): TextNode {
  return {
    id,
    type: "text",
    name: id,
    transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
    width: 300,
    height: 80,
    opacity: 1,
    visible: true,
    lock: "free",
    content,
    font: { family, weight: 400, style: "normal" },
    size: 24,
    color: "#111111",
    align: "left",
    lineHeight: 1.2,
    letterSpacing: 0,
    fit: "none",
    maxChars: null,
  };
}

function makeShape(id: string, x: number, y: number, w: number, h: number): ShapeNode {
  return {
    id,
    type: "shape",
    name: id,
    transform: { x, y, rotation: 0, scaleX: 1, scaleY: 1 },
    width: w,
    height: h,
    opacity: 1,
    visible: true,
    lock: "free",
    geometry: { kind: "rect", cornerRadius: 0 },
    fill: { type: "solid", color: "#2563EB" },
    stroke: null,
  };
}

function makeDoc(nodes: Node[] = []): Doc {
  const doc = createEmptyDoc({ id: "b2", kind: "design", title: "Batch 2", format: "custom", size: { width: 1000, height: 800 } });
  for (const n of nodes) doc.nodes[n.id] = n;
  doc.root = nodes.map((n) => n.id);
  return doc;
}

describe("Batch 2: Typography, Content, Mockups & Auto-Layout", () => {
  it("supports non-destructive case, decoration, and badge highlight schema", () => {
    expect(formatTextContent("hello world", "uppercase")).toBe("HELLO WORLD");
    expect(formatTextContent("hello world", "capitalize")).toBe("Hello World");
    const t: TextNode = {
      ...makeText("t1", "Launch Day"),
      transformCase: "uppercase",
      decoration: "underline",
      highlight: { color: "#FFE066", padding: 10, radius: 12 },
    };
    expect(validateDoc(makeDoc([t]))).toEqual({ ok: true, doc: expect.any(Object) });
  });

  it("generates colour harmonies and checks/fixes WCAG contrast", () => {
    expect(generateHarmony("#2563EB", "triadic")).toHaveLength(4);
    expect(generateHarmony("#2563EB", "monochrome")).toHaveLength(5);
    const low = contrastRatio("#CCCCCC", "#FFFFFF");
    expect(wcagGrade(low)).toBe("Fail");
    const fixed = suggestContrastColor("#CCCCCC", "#FFFFFF");
    expect(contrastRatio(fixed, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("cycles sample copy and parses CSV for charts and tables", () => {
    const first = nextSampleCopy("headline");
    expect(nextSampleCopy("headline", first)).not.toBe(first);
    const chart = csvToChartData("Month,Revenue\nJan,$120\nFeb,240");
    expect(chart).toEqual([
      { label: "Jan", value: 120 },
      { label: "Feb", value: 240 },
    ]);
    const rows = csvToTableRows('Name,Role\n"Asha, K",Lead');
    expect(rows).toEqual([
      ["Name", "Role"],
      ["Asha, K", "Lead"],
    ]);
  });

  it("encodes Code 128B barcodes and inserts device mockups", () => {
    expect(barcodePath("VASH-123")).toMatch(/^M0 /);
    const core = new EditorCore(makeDoc());
    expect(insertBarcode(core, "SKU-42", "#000000")).toBe(true);
    expect(insertMockup(core, "phone")).toBe(true);
    expect(insertMockup(core, "polaroid")).toBe(true);
    expect(validateDoc(core.doc)).toEqual({ ok: true, doc: expect.any(Object) });
  });

  it("lays out auto-layout groups, replaces fonts, and matches layer sizes", () => {
    const s1 = makeShape("s1", 100, 100, 120, 60);
    const s2 = makeShape("s2", 400, 300, 80, 40);
    const g: GroupNode = {
      id: "g1",
      type: "group",
      name: "Row",
      transform: { x: 300, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 200,
      height: 100,
      opacity: 1,
      visible: true,
      lock: "free",
      children: ["s1", "s2"],
    };
    const t = makeText("t1", "Header", "Inter");
    const doc = makeDoc([t]);
    doc.nodes.g1 = g;
    doc.nodes.s1 = s1;
    doc.nodes.s2 = s2;
    doc.root = ["t1", "g1"];

    const core = new EditorCore(doc);
    expect(runPlan(core, planSetGroupLayout(core.doc, ["g1"], core.mode, { direction: "row", gap: 20, padding: 10, align: "center" }))).toBe(true);
    const updatedGroup = core.doc.nodes.g1 as GroupNode;
    // width = 10 + 120 + 20 + 80 + 10 = 240, height = 10 + 60 + 10 = 80
    expect(updatedGroup.width).toBe(240);
    expect(updatedGroup.height).toBe(80);

    expect(collectDocFonts(core.doc, "all")).toEqual(["Inter"]);
    expect(runPlan(core, planReplaceFont(core.doc, "Inter", "Lora", core.mode, "all"))).toBe(true);
    expect((core.doc.nodes.t1 as TextNode).font.family).toBe("Lora");

    core.select(["t1", "g1"]);
    expect(matchSizeSelection(core, "width")).toBe(true);
    expect(core.doc.nodes.g1!.width).toBe(300);
  });
});
