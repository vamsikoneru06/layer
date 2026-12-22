import { describe, expect, it } from "vitest";
import { createEmptyDoc, type ShapeNode, type TextNode } from "@vash/schema";
import { EditorCore } from "./editor-core";
import {
  auditPrintBleedAndInk,
  buildDevJsonManifest,
  buildSvgSpriteSheet,
  buildTailwindTokensSnippet,
  computeBookSpineMm,
  computeEan13CheckDigit,
  computePrintDimensions,
  estimateCmykTac,
  exportNodesAsJson,
  findLayerHealthIssues,
  insertStarterKit,
  mirrorGuidePositions,
  planAutoNameLayers,
  planEnforceMinFontSize,
  planFactorScaleDoc,
  planIsolateSelection,
  planMirrorGuidesAcrossCenter,
  planPruneEmptyAndHidden,
  planPruneMicroSlivers,
  planRevealAllLayers,
  planSortRootLayers,
  planUnlockAllLayers,
  reduceAspectRatio,
  STARTER_KITS_300,
  suggestMeaningfulLayerName,
  summarizeDocDiff,
} from "./index";

describe("Batch 300 Domains 9-11 (Print/Export, Workflow Power, Starter Kits)", () => {
  it("computes print dimensions, CMYK TAC, spine width, EAN-13, dev manifests, and doc scaling", () => {
    const dim = computePrintDimensions(2400, 3000, 300);
    expect(dim.widthIn).toBe(8);
    expect(dim.heightIn).toBe(10);
    expect(dim.qualityLabel).toContain("300+ DPI");

    expect(estimateCmykTac("#1D1D1F")).toBeGreaterThanOrEqual(80);
    expect(computeEan13CheckDigit("590123412345")).toBe("5901234123457");
    expect(computeBookSpineMm(200, 100, "uncoated")).toBeGreaterThan(10);
    expect(reduceAspectRatio(1920, 1080)).toBe("16:9");

    const core = new EditorCore(createEmptyDoc({ id: "p1", kind: "design", title: "Print", format: "ig-post" }));
    const pathNode: ShapeNode = {
      id: "icon1",
      type: "shape",
      name: "Logo Star",
      transform: { x: 300, y: 300, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 100,
      height: 100,
      opacity: 1,
      visible: true,
      lock: "free",
      geometry: { kind: "path", d: "M 0.5 0 L 1 1 L 0 1 Z" },
      fill: { type: "solid", color: "#000000" },
      stroke: null,
    };
    const hiddenNode: ShapeNode = {
      ...pathNode,
      id: "hid1",
      name: "Hidden",
      visible: false,
      geometry: { kind: "rect", cornerRadius: 0 },
    };
    core.dispatch({
      type: "batch",
      commands: [
        { type: "insert", nodes: [pathNode], parent: null, index: 0 },
        { type: "insert", nodes: [hiddenNode], parent: null, index: 1 },
      ],
    });

    const beforeDoc = core.doc;
    expect(auditPrintBleedAndInk(core.doc).bleedPx).toBeGreaterThan(0);
    expect(buildDevJsonManifest(core.doc)).toContain("Logo Star");
    expect(buildTailwindTokensSnippet(core.doc)).toContain("@theme");
    expect(buildSvgSpriteSheet(core.doc)).toContain("<symbol id=\"icon-logo-star\"");

    const scaled = planFactorScaleDoc(core.doc, 1.5, "template");
    expect(scaled.ok).toBe(true);
    if (scaled.ok) core.dispatch(scaled.command);
    expect(core.doc.artboard.width).toBe(1620);

    const diff = summarizeDocDiff(beforeDoc, core.doc);
    expect(diff.artboardChanged).toBe(true);
    expect(diff.modified).toBeGreaterThanOrEqual(2);

    const pruned = planPruneEmptyAndHidden(core.doc, "template");
    expect(pruned.ok).toBe(true);
  });

  it("handles layer auto-naming, sorting, isolation, health checks, and guide mirroring", () => {
    const doc = createEmptyDoc({ id: "w1", kind: "design", title: "Workflow", format: "ig-post" });
    const core = new EditorCore(doc);

    const t1: TextNode = {
      id: "t1", type: "text", name: "Text 1", transform: { x: 400, y: 500, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 300, height: 60, opacity: 1, visible: true, lock: "locked", content: "Quarterly Launch",
      font: { family: "Inter", weight: 700, style: "normal" }, size: 10, color: "#111111", align: "left",
      lineHeight: 1.2, letterSpacing: 0, fit: "none", maxChars: null,
    };
    const s1: ShapeNode = {
      id: "s1", type: "shape", name: "Shape 1", transform: { x: 200, y: 200, rotation: 0, scaleX: 1, scaleY: 1 },
      width: 2, height: 2, opacity: 1, visible: true, lock: "free", geometry: { kind: "rect", cornerRadius: 0 },
      fill: { type: "solid", color: "#222222" }, stroke: null,
    };
    core.dispatch({
      type: "batch",
      commands: [
        { type: "insert", nodes: [t1], parent: null, index: 0 },
        { type: "insert", nodes: [s1], parent: null, index: 1 },
      ],
    });

    expect(suggestMeaningfulLayerName(t1)).toContain("Copy:");
    expect(planAutoNameLayers(core.doc, "template").ok).toBe(true);
    expect(planSortRootLayers(core.doc, "y", "template").ok).toBe(true);
    const iso = planIsolateSelection(core.doc, ["t1"], "template");
    expect(iso.ok).toBe(true);
    if (iso.ok) core.dispatch(iso.command);
    expect(planRevealAllLayers(core.doc, "template").ok).toBe(true);
    expect(planUnlockAllLayers(core.doc, "template").ok).toBe(true);
    expect(planEnforceMinFontSize(core.doc, 12, "template").ok).toBe(true);

    const health = findLayerHealthIssues(core.doc);
    expect(health.microSlivers).toContain("s1");
    expect(planPruneMicroSlivers(core.doc, "template").ok).toBe(true);
    expect(mirrorGuidePositions([120], 1080)).toEqual([120, 960]);
    expect(planMirrorGuidesAcrossCenter(core.doc, "template").ok).toBe(true);
    expect(exportNodesAsJson(core.doc, ["t1"])).toContain("Quarterly Launch");
  });

  it("exposes 25 distinct starter kits and inserts every kit cleanly", () => {
    expect(STARTER_KITS_300.length).toBe(25);
    const ids = new Set(STARTER_KITS_300.map((k) => k.id));
    expect(ids.size).toBe(25);

    const core = new EditorCore(createEmptyDoc({ id: "k1", kind: "design", title: "Kits", format: "ig-post" }));
    for (const kit of STARTER_KITS_300) {
      const prev = core.doc.root.length;
      expect(insertStarterKit(core, kit.id)).toBe(true);
      expect(core.doc.root.length).toBeGreaterThan(prev);
    }
  });
});
