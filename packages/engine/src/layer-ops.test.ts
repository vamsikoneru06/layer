import { validateDoc, type Doc, type GroupNode, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { applyCommand } from "./commands";
import { createChart, findText, planMask, planReleaseMask, planRepeat, planReplaceText, planSplitText } from "./layer-ops";
import type { Plan } from "./selection-utils";
import { buildSvg, needsRaster } from "./svg";
import { chart, docWith, frame, rect, text } from "./test-docs";

const ok = (plan: Plan) => {
  if (!plan.ok) throw new Error(plan.reason);
  return plan;
};
const run = (doc: Doc, plan: Plan) => applyCommand(doc, ok(plan).command).doc;
const reason = (plan: Plan) => (plan.ok ? "" : plan.reason);
const measure = (s: string, _f: unknown, size: number) => s.length * size * 0.5;

describe("masks", () => {
  it("groups the layers with the bottom one as the mask, and releases it", () => {
    const doc = docWith([text("t", { x: 200, y: 200 }), frame("p", { x: 220, y: 210 })]);
    const masked = run(doc, planMask(doc, ["t", "p"], "design"));
    const group = masked.nodes[masked.root[0]!] as GroupNode;
    expect(group).toMatchObject({ type: "group", mask: true, name: "Mask", children: ["t", "p"] });
    expect(validateDoc(masked).ok).toBe(true);
    const released = run(masked, planReleaseMask(masked, [group.id], "design"));
    expect(released.nodes[group.id]).toMatchObject({ mask: false, name: "Group" });
  });

  it("needs two layers", () => {
    const doc = docWith([rect("a", {})]);
    expect(reason(planMask(doc, ["a"], "design"))).toMatch(/mask layer and the layers/);
    expect(reason(planReleaseMask(doc, ["a"], "design"))).toMatch(/Select a mask group/);
  });
});

describe("step and repeat", () => {
  it("makes copies in a line, each a step further, above the original", () => {
    const doc = docWith([rect("a", { x: 100, y: 100 }), rect("top", {})]);
    const next = run(doc, planRepeat(doc, ["a"], "design", { kind: "line", count: 3, dx: 50, dy: 10, rotate: 15, scale: 0.9 }));
    expect(next.root).toHaveLength(5);
    expect(next.root[0]).toBe("a");
    expect(next.root[4]).toBe("top");
    const third = next.nodes[next.root[3]!]!;
    expect(third.transform.x).toBe(250);
    expect(third.transform.y).toBe(130);
    expect(third.transform.rotation).toBe(45);
    expect(third.transform.scaleX).toBeCloseTo(0.729);
    expect(validateDoc(next).ok).toBe(true);
  });

  it("spaces copies round a circle, facing outwards", () => {
    const doc = docWith([rect("a", { x: 500, y: 300 })]);
    const next = run(doc, planRepeat(doc, ["a"], "design", { kind: "circle", count: 3, radius: 200 }));
    const opposite = next.nodes[next.root[2]!]!;
    expect(opposite.transform.x).toBeCloseTo(500);
    expect(opposite.transform.y).toBeCloseTo(700);
    expect(Math.abs(opposite.transform.rotation)).toBeCloseTo(180);
  });

  it("refuses too many copies and more than one layer", () => {
    const doc = docWith([rect("a", {}), rect("b", {})]);
    expect(reason(planRepeat(doc, ["a"], "design", { kind: "line", count: 99, dx: 1, dy: 1, rotate: 0, scale: 1 }))).toMatch(/between 1 and 50/);
    expect(reason(planRepeat(doc, ["a", "b"], "design", { kind: "line", count: 2, dx: 1, dy: 1, rotate: 0, scale: 1 }))).toMatch(/one layer/);
  });
});

describe("find and replace", () => {
  const doc = docWith([text("a", {}, "Sale today. sale ends soon"), text("b", {}, "Nothing here"), { ...text("c", {}, "Big sale"), lock: "locked" as const }]);

  it("counts matches with and without case", () => {
    expect(findText(doc, "sale", false)).toEqual([
      { id: "a", count: 2 },
      { id: "c", count: 1 },
    ]);
    expect(findText(doc, "Sale", true)).toEqual([{ id: "a", count: 1 }]);
  });

  it("replaces in every unlocked layer as one step and says what it skipped", () => {
    const plan = ok(planReplaceText(doc, "sale", "offer", false, "design"));
    expect(plan.notice).toBe("Replaced 2 matches. 1 locked or full layer was left as it was.");
    const next = applyCommand(doc, plan.command).doc;
    expect((next.nodes.a as TextNode).content).toBe("offer today. offer ends soon");
    expect((next.nodes.c as TextNode).content).toBe("Big sale");
  });

  it("refuses an empty query and no matches", () => {
    expect(reason(planReplaceText(doc, "", "x", false, "design"))).toBe("Type the text to find.");
    expect(reason(planReplaceText(doc, "zebra", "x", false, "design"))).toBe("No text matches.");
  });
});

describe("split text", () => {
  it("splits into words in place, grouped with the layer's transform", () => {
    const doc = docWith([text("t", { x: 300, y: 200, rotation: 10 }, "Hello big world", 600, 60)]);
    const next = run(doc, planSplitText(doc, ["t"], "design", "words", measure));
    const group = next.nodes[next.root[0]!] as GroupNode;
    expect(group.transform).toEqual(doc.nodes.t!.transform);
    const words = group.children.map((id) => (next.nodes[id] as TextNode).content);
    expect(words).toEqual(["Hello", "big", "world"]);
    expect(next.nodes.t).toBeUndefined();
    expect(validateDoc(next).ok).toBe(true);
  });

  it("splits into letters, skipping spaces, and refuses curved text", () => {
    const doc = docWith([text("t", {}, "Hi yo", 600, 60)]);
    const next = run(doc, planSplitText(doc, ["t"], "design", "letters", measure));
    expect((next.nodes[next.root[0]!] as GroupNode).children).toHaveLength(4);
    const curved = docWith([{ ...text("t", {}, "Hi yo"), curve: 40 }]);
    expect(reason(planSplitText(curved, ["t"], "design", "letters", measure))).toMatch(/Straighten/);
  });
});

describe("charts", () => {
  it("starts a valid bar chart sized to the artboard", () => {
    const doc = docWith([]);
    const c = createChart(doc, "c1");
    const next = { ...doc, nodes: { c1: c }, root: ["c1"] };
    expect(validateDoc(next).ok).toBe(true);
    expect(c.width).toBe(600);
  });
});

describe("SVG export", () => {
  const svgOf = (doc: Doc) => buildSvg(doc, { measure, href: () => "data:image/png;base64,AAAA", raster: () => ({ href: "data:image/png;base64,BBBB", pad: 0 }) });

  it("writes shapes, gradients and text as vectors", () => {
    const shape: ShapeNode = { ...rect("r", { x: 100, y: 100 }), fill: { type: "linear", angle: 90, stops: [{ offset: 0, color: "#FF0000" }, { offset: 1, color: "#0000FF" }] }, stroke: { color: "#000000", width: 4, dash: "dashed" } };
    const svg = svgOf(docWith([shape, text("t", { x: 500, y: 500 }, "Hi <there>")]));
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"');
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain('stroke-dasharray="12 8"');
    expect(svg).toContain("Hi &lt;there&gt;");
    expect(svg).toContain('transform="translate(100 100)"');
  });

  it("embeds what SVG can't express as a picture, and masks with an alpha mask", () => {
    expect(needsRaster(chart("c", {}))).toBe(true);
    expect(needsRaster(rect("r", {}))).toBe(false);
    const masked = docWith([{ ...{ id: "g", type: "group" as const, name: "Mask", transform: { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, width: 10, height: 10, opacity: 1, visible: true, lock: "free" as const }, children: ["m", "c"], mask: true }], [rect("m", {}), chart("c", {})]);
    const svg = svgOf(masked);
    expect(svg).toContain('style="mask-type:alpha"');
    expect(svg).toContain("data:image/png;base64,BBBB");
  });
});

describe("QR insert", () => {
  it("adds a white tile and the code, grouped, and refuses text that won't fit", async () => {
    const { EditorCore } = await import("./editor-core");
    const { insertQr } = await import("./layer-ops");
    const core = new EditorCore(docWith([]));
    expect(insertQr(core, "https://example.com")).toBe(true);
    const group = core.doc.nodes[core.doc.root[0]!] as GroupNode;
    expect(group.children.map((id) => core.doc.nodes[id]!.name)).toEqual(["QR background", "QR code"]);
    expect(validateDoc(core.doc).ok).toBe(true);
    expect(insertQr(core, "x".repeat(300))).toBe(false);
    expect(core.getState().notice).toMatch(/too long/);
  });
});
