import { createEmptyDoc, defaultFilters, validateDoc, type ChartNode, type FrameNode, type TableNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import {
  applyFontPairing,
  applyPhotoPaletteToPage,
  balanceTextLines,
  cleanTypographyPunctuation,
  collectDocFontUsage,
  computeAutoLevelsFromRgba,
  computeAutoWhiteBalance,
  EditorCore,
  exportTableMarkdown,
  formatStatNumber,
  generateShadeScale,
  insertBubblePlot,
  insertCircularBadgeText,
  insertFunnelGraphic,
  insertOrgTree,
  insertQuadrantMatrix,
  insertRadarShapeChart,
  insertUiComponent,
  insertVennDiagram,
  normalizeChartPercent,
  planCascadeTextLayers,
  planDropCapStyle,
  planScallopBorder,
  planSliceImageCarousel,
  planSplitTextColumns,
  planSumTableRows,
  planTrimTextHeight,
  planWrapPolaroid,
  reverseTextLines,
  rotateFramePhotos,
  shadowFromAngle,
  sortChartValues,
  textStatistics,
  toSubscript,
  toSuperscript,
} from "./index";

const measureMock = (t: string, _f: unknown, s: number) => t.length * s * 0.55;

describe("Batch 200 (3-5): Typography pro, Photo shaders/lab & Data Viz pro", () => {
  it("handles typography transforms, drop caps, columns, badges & font pairings", () => {
    expect(cleanTypographyPunctuation('Hello "world"... (c)')).toBe("Hello “world”… ©");
    expect(toSuperscript("123+")).toBe("¹²³⁺");
    expect(toSubscript("H2O".slice(1, 2))).toBe("₂");
    expect(balanceTextLines("Design tools for fast teams")).toContain("\n");
    expect(reverseTextLines("A\nB")).toBe("B\nA");
    expect(formatStatNumber(12500)).toBe("12.5K");
    expect(textStatistics("One two three four").words).toBe(4);

    const core = new EditorCore(createEmptyDoc({ id: "tp1", kind: "design", title: "Type", format: "custom", size: { width: 1000, height: 1000 } }));
    const t: TextNode = {
      id: "t1", type: "text", name: "Lead", transform: { x: 500, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 600, height: 200, opacity: 1, visible: true, lock: "free",
      content: "Studio typography guides every strong editorial layout from top to bottom.",
      font: { family: "Inter", weight: 400, style: "normal" }, size: 28, color: "#1D1D1F",
      align: "left", lineHeight: 1.4, letterSpacing: 0, fit: "none", maxChars: null,
    };
    core.dispatch({ type: "insert", nodes: [t], parent: null, index: 0 });
    expect(planTrimTextHeight(core.doc, ["t1"], measureMock, "design").ok).toBe(true);
    expect(planDropCapStyle(core.doc, ["t1"], "design").ok).toBe(true);
    expect(planSplitTextColumns(core.doc, ["t1"], 2, 24, "design").ok).toBe(true);
    expect(applyFontPairing(core.doc, "editorial", "design").ok).toBe(true);
    expect(insertCircularBadgeText(core)).toBe(true);
    expect(collectDocFontUsage(core.doc).length).toBeGreaterThan(0);

    const t2: TextNode = { ...t, id: "t2", content: "Line A\nLine B\nLine C" };
    core.dispatch({ type: "insert", nodes: [t2], parent: null, index: core.doc.root.length });
    const cas = planCascadeTextLayers(core.doc, ["t2"], 20, 24, "design");
    expect(cas.ok).toBe(true);
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);
  });

  it("handles auto-WB, auto-levels, shade scales, carousel slices, Polaroids & shadow angle", () => {
    const rgba = new Uint8ClampedArray([220, 120, 80, 255, 40, 200, 160, 255, 20, 30, 40, 255, 240, 245, 250, 255]);
    const wb = computeAutoWhiteBalance(rgba);
    expect(Number.isFinite(wb.warmth)).toBe(true);
    const lv = computeAutoLevelsFromRgba(rgba);
    expect(lv.white).toBeGreaterThan(lv.black);
    expect(generateShadeScale("#12A594").length).toBe(9);
    const sh = shadowFromAngle(90, 12, 16);
    expect(sh.offsetY).toBe(12);

    const core = new EditorCore(createEmptyDoc({ id: "ps1", kind: "design", title: "Photo", format: "custom", size: { width: 1200, height: 800 } }));
    const f1: FrameNode = {
      id: "f1", type: "frame", name: "Wide", transform: { x: 400, y: 400, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 600, height: 400, opacity: 1, visible: true, lock: "free", shape: { kind: "rect", cornerRadius: 0 },
      placeholder: false, content: { assetId: "img1", offsetX: 0, offsetY: 0, scale: 1 }, filters: defaultFilters(),
    };
    const f2: FrameNode = { ...f1, id: "f2", name: "Second", content: { assetId: "img2", offsetX: 0, offsetY: 0, scale: 1 } };
    core.doc.assets.img1 = { id: "img1", kind: "photo", mime: "image/jpeg", width: 1200, height: 800 };
    core.doc.assets.img2 = { id: "img2", kind: "photo", mime: "image/jpeg", width: 800, height: 800 };
    core.dispatch({
      type: "batch",
      commands: [{ type: "insert", nodes: [f1], parent: null, index: 0 }, { type: "insert", nodes: [f2], parent: null, index: 1 }],
    });
    expect(rotateFramePhotos(core.doc, ["f1", "f2"], "design").ok).toBe(true);
    expect(planWrapPolaroid(core.doc, ["f1"], "Summer 26", "design").ok).toBe(true);
    expect(planScallopBorder(core.doc, ["f1"], "design").ok).toBe(true);
    const slices = planSliceImageCarousel(core.doc, ["f1"], 3, "design");
    expect(slices.ok).toBe(true);
    expect(applyPhotoPaletteToPage(core, rgba, 2, 2)).toBe(true);
  });

  it("inserts data-viz diagrams, UI wireframes, and mutates charts/tables cleanly", () => {
    const core = new EditorCore(createEmptyDoc({ id: "vz1", kind: "design", title: "Viz", format: "custom", size: { width: 1080, height: 1080 } }));
    expect(insertRadarShapeChart(core)).toBe(true);
    expect(insertBubblePlot(core)).toBe(true);
    expect(insertFunnelGraphic(core)).toBe(true);
    expect(insertVennDiagram(core)).toBe(true);
    expect(insertQuadrantMatrix(core)).toBe(true);
    expect(insertOrgTree(core)).toBe(true);
    expect(insertUiComponent(core, "button")).toBe(true);
    expect(insertUiComponent(core, "code-card")).toBe(true);

    const c: ChartNode = {
      id: "c1", type: "chart", name: "Sales", transform: { x: 500, y: 500, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 400, height: 300, opacity: 1, visible: true, lock: "free", chart: "bar",
      data: [{ label: "A", value: 30 }, { label: "B", value: 70 }], colors: ["#1D1D1F"], textColor: "#1D1D1F",
      font: { family: "Inter", weight: 500, style: "normal" }, labels: true, values: true,
    };
    const tb: TableNode = {
      id: "tb1", type: "table", name: "Budget", transform: { x: 500, y: 500, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 400, height: 200, opacity: 1, visible: true, lock: "free",
      rows: [["Item", "Cost"], ["Rent", "1200"], ["Tools", "300"]], headerRow: true,
      headerFill: "#1D1D1F", headerTextColor: "#FFFFFF", cellFill: "#FFFFFF", altRowFill: "#F4F4F5",
      textColor: "#1D1D1F", borderColor: "#E4E4E7", borderWidth: 1, font: { family: "Inter", weight: 400, style: "normal" }, fontSize: 14, align: "left",
    };
    core.dispatch({
      type: "batch",
      commands: [{ type: "insert", nodes: [c], parent: null, index: core.doc.root.length }, { type: "insert", nodes: [tb], parent: null, index: core.doc.root.length + 1 }],
    });

    const sorted = sortChartValues(core.doc, "c1", "desc", "design");
    expect(sorted.ok).toBe(true);
    if (sorted.ok) core.dispatch(sorted.command);
    expect((core.doc.nodes.c1 as ChartNode).data[0]!.label).toBe("B");
    expect(normalizeChartPercent(core.doc, "c1", "design").ok).toBe(true);

    const sumPlan = planSumTableRows(core.doc, "tb1", "design");
    expect(sumPlan.ok).toBe(true);
    if (sumPlan.ok) core.dispatch(sumPlan.command);
    expect((core.doc.nodes.tb1 as TableNode).rows.at(-1)).toEqual(["Total", "1500"]);
    expect(exportTableMarkdown(core.doc.nodes.tb1 as TableNode)).toContain("| Total | 1500 |");
    expect(validateDoc(core.doc, { kind: "design" }).ok).toBe(true);
  });
});
