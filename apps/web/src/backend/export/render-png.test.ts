import { createCanvas, loadImage } from "@napi-rs/canvas";
import { createNode } from "@vash/engine";
import { createEmptyDoc, type Doc, type ShapeNode, type TextNode } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { fontsFromDisk as fromDisk } from "../../../tests/support/fonts";
import { docWithPhoto } from "../../../tests/support/docs";
import { EXPORT_MAX_SIDE, exportSize, renderPng } from "./render-png";


/** Decodes a PNG and returns the colour at (x, y) as [r, g, b, a]. */
async function pixel(png: Buffer, x: number, y: number): Promise<number[]> {
  const img = await loadImage(png);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  return Array.from(ctx.getImageData(x, y, 1, 1).data);
}

const solidPhoto = async (rgb: [number, number, number]) => {
  const canvas = createCanvas(8, 8);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  ctx.fillRect(0, 0, 8, 8);
  return new Uint8Array(await canvas.encode("png"));
};

/** A square artboard with a blue background and a red shape in its middle. */
function squareDoc(): Doc {
  const doc = createEmptyDoc({ id: "export-test", kind: "design", title: "Export", format: "ig-post" });
  doc.artboard = { width: 600, height: 600, background: { type: "solid", color: "#0000FF" } };
  const shape = createNode("rect", doc) as ShapeNode;
  const placed: ShapeNode = { ...shape, width: 200, height: 200, transform: { ...shape.transform, x: 300, y: 300 }, fill: { type: "solid", color: "#FF0000" }, stroke: null };
  doc.nodes[placed.id] = placed;
  doc.root.push(placed.id);
  return doc;
}

describe("exportSize", () => {
  it("keeps a small artboard as it is and scales a large one to the longest side", () => {
    expect(exportSize(squareDoc())).toMatchObject({ width: 600, height: 600, scale: 1 });
    const story = createEmptyDoc({ id: "s", kind: "design", title: "Story", format: "ig-story" });
    expect(exportSize(story)).toMatchObject({ width: 608, height: EXPORT_MAX_SIDE, scale: EXPORT_MAX_SIDE / 1920 });
  });
});

describe("renderPng", () => {
  it("writes a PNG of the page, with the background and its shapes", async () => {
    const doc = squareDoc();
    const png = await renderPng({ doc, photos: new Map(), fonts: fromDisk });
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const img = await loadImage(png);
    expect([img.width, img.height]).toEqual([600, 600]);
    expect(await pixel(png, 300, 300)).toEqual([255, 0, 0, 255]);
    expect(await pixel(png, 10, 10)).toEqual([0, 0, 255, 255]);
  });

  it("scales the output down to the longest side", async () => {
    const doc = createEmptyDoc({ id: "big", kind: "design", title: "Big", format: "ig-story" });
    const png = await renderPng({ doc, photos: new Map(), fonts: fromDisk });
    const img = await loadImage(png);
    expect(img.height).toBe(EXPORT_MAX_SIDE);
    expect(img.width).toBe(Math.round(1080 * (EXPORT_MAX_SIDE / 1920)));
  });

  it("draws a photo into its frame, and a missing photo as the placeholder", async () => {
    const doc = docWithPhoto("photo-a");
    doc.artboard = { width: 1000, height: 1000, background: { type: "solid", color: "#FFFFFF" } };
    const green = await solidPhoto([0, 200, 0]);
    const drawn = await renderPng({ doc, photos: new Map([["photo-a", green]]), fonts: fromDisk });
    const [r, g, b] = await pixel(drawn, 540, 540);
    expect(g).toBeGreaterThan(150);
    expect(r).toBeLessThan(80);
    expect(b).toBeLessThan(80);

    const missing = await renderPng({ doc, photos: new Map(), fonts: fromDisk });
    const [mr = 0, mg = 0, mb = 0] = await pixel(missing, 540, 540);
    expect(mr + mg + mb).toBeGreaterThan(600);
  });

  it("draws text in the chosen colour, with its bundled font", async () => {
    const doc = createEmptyDoc({ id: "text", kind: "design", title: "Text", format: "ig-post" });
    doc.artboard = { width: 800, height: 400, background: { type: "solid", color: "#FFFFFF" } };
    const body = createNode("heading", doc) as TextNode;
    const layer: TextNode = { ...body, content: "Hello", color: "#000000", font: { family: "Inter", weight: 400, style: "normal" }, size: 120, transform: { ...body.transform, x: 400, y: 200 } };
    doc.nodes[layer.id] = layer;
    doc.root.push(layer.id);
    const png = await renderPng({ doc, photos: new Map(), fonts: fromDisk });
    const img = await loadImage(png);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 100 && data[i + 3]! > 200) dark++;
    expect(dark).toBeGreaterThan(500);
  });
});
