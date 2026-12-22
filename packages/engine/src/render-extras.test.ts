import type { ChartNode, Doc, ShapeNode, TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { formatValue, sliceAngles, valueRange } from "./chart";
import { recordingContext } from "./recording-ctx";
import { renderDoc, type ImageState } from "./render";
import { chart, docWith, group, rect, text } from "./test-docs";

const measure = (s: string, _f: unknown, size: number) => s.length * size * 0.5;
const noImages = (): ImageState => "loading";
const opts = { measure, image: noImages, dpr: 1 };
const identity = [1, 0, 0, 1, 0, 0] as const;

function draw(doc: Doc) {
  const { ctx, calls } = recordingContext();
  renderDoc(ctx, doc, [...identity], opts, { background: false });
  return calls;
}
const stops = [
  { offset: 0, color: "#FF0000" },
  { offset: 1, color: "#0000FF" },
];

describe("radial, angle and pattern fills", () => {
  it("spreads a radial gradient from the centre to the farthest corner", () => {
    const calls = draw(docWith([{ ...rect("a", {}, 300, 400), fill: { type: "radial", stops } } as ShapeNode]));
    expect(calls).toContainEqual({ op: "createRadialGradient", args: [0, 0, 0, 0, 0, 250] });
    expect(calls.filter((c) => c.op === "addColorStop")).toHaveLength(2);
  });

  it("starts an angle gradient at 12 o'clock and turns it by its angle", () => {
    const calls = draw(docWith([{ ...rect("a", {}), fill: { type: "conic", angle: 90, stops } } as ShapeNode]));
    expect(calls).toContainEqual({ op: "createConicGradient", args: [0, 0, 0] });
  });

  it("falls back to the pattern's background where no pattern can be made", () => {
    const calls = draw(docWith([{ ...rect("a", {}), fill: { type: "pattern", pattern: "dots", color: "#000000", background: "#ABCDEF", scale: 1, angle: 0 } } as ShapeNode]));
    expect(calls).toContainEqual({ op: "set:fillStyle", args: ["#ABCDEF"] });
  });

  it("paints text with its gradient instead of its colour", () => {
    const t: TextNode = { ...text("t", {}), color: "#123456", fill: { type: "linear", angle: 90, stops } };
    const calls = draw(docWith([t]));
    expect(calls).toContainEqual({ op: "createLinearGradient", args: [-150, -0, 150, 0] });
    expect(calls).not.toContainEqual({ op: "set:fillStyle", args: ["#123456"] });
  });

  it("lines a curved text's gradient up across the whole layer, not per letter", () => {
    const t: TextNode = { ...text("t", {}, "AB"), curve: 50, fill: { type: "linear", angle: 90, stops } };
    const gradients = draw(docWith([t])).filter((c) => c.op === "createLinearGradient").map((c) => c.args as number[]);
    expect(gradients).toHaveLength(2);
    // Each letter maps the same layer-wide gradient into its own turned frame, so the end points differ per letter.
    expect(gradients[0]).not.toEqual(gradients[1]);
  });
});

describe("glow and inner shadow", () => {
  it("draws a glow as a zero-blur-offset shadow of the layer, before the layer itself", () => {
    const calls = draw(docWith([{ ...rect("a", {}), glow: { color: "#FFD60A", blur: 20 } } as ShapeNode]));
    const glowAt = calls.findIndex((c) => c.op === "set:shadowColor" && c.args[0] === "#FFD60A");
    expect(glowAt).toBeGreaterThan(-1);
    expect(calls).toContainEqual({ op: "set:shadowBlur", args: [20] });
    const fills = calls.map((c, i) => (c.op === "fill" ? i : -1)).filter((i) => i >= 0);
    // Two passes for the light, one for the layer.
    expect(fills.filter((i) => i > glowAt)).toHaveLength(3);
  });

  it("casts an inner shadow from a band around the outline, clipped to the outline", () => {
    const sh = { color: "#00000080", blur: 8, offsetX: 0, offsetY: 4 };
    const calls = draw(docWith([{ ...rect("a", {}), innerShadow: sh } as ShapeNode]));
    const clip = calls.findIndex((c) => c.op === "clip");
    expect(clip).toBeGreaterThan(-1);
    expect(calls.slice(clip)).toContainEqual({ op: "fill", args: ["evenodd"] });
    expect(calls.slice(clip)).toContainEqual({ op: "set:shadowOffsetY", args: [4] });
  });
});

describe("mask groups", () => {
  it("never paints the mask layer itself, and paints the masked layers", () => {
    const masked = { ...group("g", {}, ["m", "p"]), mask: true };
    const doc = docWith([masked], [{ ...rect("m", {}), fill: { type: "solid", color: "#111111" } } as ShapeNode, { ...rect("p", {}), fill: { type: "solid", color: "#222222" } } as ShapeNode]);
    const fills = draw(doc).filter((c) => c.op === "set:fillStyle").map((c) => c.args[0]);
    expect(fills).toContain("#222222");
    expect(fills).not.toContain("#111111");
  });
});

describe("charts", () => {
  it("draws one bar per value, with its label and value", () => {
    const calls = draw(docWith([chart("c", {})]));
    expect(calls.filter((c) => c.op === "roundRect")).toHaveLength(3);
    const texts = calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(texts).toEqual(expect.arrayContaining(["Mon", "Tue", "Wed", "3", "5", "2"]));
  });

  it("draws one slice per value for a pie, and a hole for a donut", () => {
    const pie: ChartNode = { ...chart("c", {}), chart: "pie" };
    expect(draw(docWith([pie])).filter((c) => c.op === "arc")).toHaveLength(3);
    expect(draw(docWith([{ ...pie, chart: "donut" }])).filter((c) => c.op === "arc")).toHaveLength(6);
  });

  it("ranges values from zero, splits slices by share, and writes values plainly", () => {
    expect(valueRange([3, 5])).toEqual({ min: 0, max: 5 });
    expect(valueRange([-2, 4])).toEqual({ min: -2, max: 4 });
    expect(valueRange([0, 0])).toEqual({ min: 0, max: 1 });
    const [a, b] = sliceAngles([1, 3]);
    expect(a!.end).toBeCloseTo(Math.PI / 2);
    expect(b!.end).toBeCloseTo(Math.PI * 2);
    expect(formatValue(12)).toBe("12");
    expect(formatValue(1.5)).toBe("1.5");
    expect(formatValue(2.345)).toBe("2.35");
  });
});
