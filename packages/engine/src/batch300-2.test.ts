import { describe, expect, it } from "vitest";
import { createEmptyDoc, type ChartNode, type TableNode } from "@vash/schema";
import { EditorCore } from "./editor-core";
import {
  checkEdgeBleed,
  computeVisualBalance,
  exportChartAsCsv,
  insertBentoGrid,
  insertBulletProgressBar,
  insertDonutLegendCard,
  insertHeatmapGrid,
  insertPageScaffold,
  insertSparklineCard,
  insertSwotGrid,
  insertSystemArchitectureDiagram,
  insertUiWireframeKit,
  planDiagonalLineUp,
  planFlowWrapSelection,
  planGoldenFocalSnap,
  planMatrixDuplicate,
  planNormalizeChartPercent,
  planPixelPerfectSnap,
  planPushOverlaps,
  planReflectiveClone,
  planSnapSelectionTo12ColGrid,
  planTableOperation,
  planVerticalStacker,
} from "./index";

describe("Batch 300 Domains 5-6 (Layout Grid & Diagrams/UI Kit)", () => {
  it("builds bento grids, page scaffolds, 12-col snapping, stacking, and balance audits", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d2", kind: "design", title: "Layout", format: "ig-post" }));
    expect(insertBentoGrid(core, "editorial")).toBe(true);
    expect(insertBentoGrid(core, "metrics")).toBe(true);
    expect(insertPageScaffold(core, "two-col")).toBe(true);

    const ids = core.doc.root.slice(0, 3);
    expect(planSnapSelectionTo12ColGrid(core.doc, ids, 20, 48, "template").ok).toBe(true);
    expect(planFlowWrapSelection(core.doc, ids, 600, 16, 16, "template").ok).toBe(true);
    expect(planGoldenFocalSnap(core.doc, [ids[0]!], "tl", "template").ok).toBe(true);
    expect(planReflectiveClone(core.doc, [ids[0]!], "x", "template").ok).toBe(true);
    expect(planDiagonalLineUp(core.doc, ids, 64, "template").ok).toBe(true);
    expect(planMatrixDuplicate(core.doc, [ids[0]!], 2, 2, 16, 16, "template").ok).toBe(true);
    expect(planVerticalStacker(core.doc, ids, 12, "center", "template").ok).toBe(true);

    // Move first item slightly off integer & overlap with second item
    core.dispatch({
      type: "update",
      id: ids[0]!,
      patch: { transform: { x: 200.4, y: 200.6, rotation: 0, scaleX: 1, scaleY: 1 } },
    });
    core.dispatch({
      type: "update",
      id: ids[1]!,
      patch: { transform: { x: 210, y: 210, rotation: 0, scaleX: 1, scaleY: 1 } },
    });
    expect(planPixelPerfectSnap(core.doc, [ids[0]!], "template").ok).toBe(true);
    expect(planPushOverlaps(core.doc, ids.slice(0, 2), 12, "template").ok).toBe(true);

    expect(Array.isArray(checkEdgeBleed(core.doc, 24))).toBe(true);
    const bal = computeVisualBalance(core.doc);
    expect(bal.score).toBeGreaterThanOrEqual(0);
    expect(bal.score).toBeLessThanOrEqual(100);
  });

  it("inserts data viz cards, diagrams, wireframes, and transforms charts & tables", () => {
    const core = new EditorCore(createEmptyDoc({ id: "d3", kind: "design", title: "Diagrams", format: "ig-post" }));
    expect(insertSparklineCard(core)).toBe(true);
    expect(insertDonutLegendCard(core)).toBe(true);
    expect(insertBulletProgressBar(core)).toBe(true);
    expect(insertHeatmapGrid(core)).toBe(true);
    expect(insertSwotGrid(core)).toBe(true);
    expect(insertSystemArchitectureDiagram(core)).toBe(true);
    for (const kind of ["kanban", "pricing", "navbar", "modal", "breadcrumbs", "accordion", "avatars", "timeline"] as const) {
      expect(insertUiWireframeKit(core, kind)).toBe(true);
    }

    const chart = Object.values(core.doc.nodes).find((n): n is ChartNode => n.type === "chart")!;
    expect(chart).toBeTruthy();
    expect(exportChartAsCsv(core.doc, chart.id)).toContain("label,value");
    expect(planNormalizeChartPercent(core.doc, chart.id, "template").ok).toBe(true);

    const table = Object.values(core.doc.nodes).find((n): n is TableNode => n.type === "table")!;
    expect(table).toBeTruthy();
    expect(planTableOperation(core.doc, table.id, { kind: "zebra" }, "template").ok).toBe(true);
    expect(planTableOperation(core.doc, table.id, { kind: "sort", colIdx: 0 }, "template").ok).toBe(true);
    expect(planTableOperation(core.doc, table.id, { kind: "right-align-numbers" }, "template").ok).toBe(true);
    expect(planTableOperation(core.doc, table.id, { kind: "strip-empty" }, "template").ok).toBe(true);
  });
});
