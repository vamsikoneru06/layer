import { PHOTOS_NOT_READY } from "@vash/engine";
import { createEmptyDoc, type Doc } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { type PageJpegRenderer, renderPagesForPdf } from "./export-pages";

function page(width: number, height: number): Doc {
  return createEmptyDoc({ id: `page-${width}x${height}`, kind: "design", title: "Test", format: "custom", size: { width, height } });
}

const OPTIONS = { scale: 2, bleed: 0, cropMarks: false, quality: 0.9 };

/** A stand-in renderer: its JPEG bytes spell the artboard width, so a test can see which page came out where. */
function stub(log: Doc[] = []): PageJpegRenderer {
  return async (doc) => {
    log.push(doc);
    return new Blob([String(doc.artboard.width)]);
  };
}

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("renderPagesForPdf", () => {
  it("returns one page per document, in order, each at its own artboard size", async () => {
    const pages = await renderPagesForPdf([page(800, 600), page(400, 300), page(1000, 500)], OPTIONS, stub());
    expect(pages.map((p) => text(p.jpeg))).toEqual(["800", "400", "1000"]);
    expect(pages.map((p) => p.image)).toEqual([
      { width: 1600, height: 1200 },
      { width: 800, height: 600 },
      { width: 2000, height: 1000 },
    ]);
    // Points are 0.75 of a CSS pixel: a 800 px artboard at 2x is still a 600 pt page.
    expect(pages.map((p) => p.page)).toEqual([
      { width: 600, height: 450 },
      { width: 300, height: 225 },
      { width: 750, height: 375 },
    ]);
  });

  it("adds the bleed and the crop-mark margin to every page's size", async () => {
    const pages = await renderPagesForPdf([page(800, 600)], { ...OPTIONS, scale: 1, bleed: 10, cropMarks: true }, stub());
    // Each side gets 10 px of bleed plus the 24 px crop-mark margin outside it.
    expect(pages[0]?.image).toEqual({ width: 868, height: 668 });
    expect(pages[0]?.page).toEqual({ width: 651, height: 501 });
  });

  it("stops at the first page that fails and names it", async () => {
    const log: Doc[] = [];
    const failing: PageJpegRenderer = async (doc) => {
      log.push(doc);
      if (doc.artboard.width === 200) throw new Error(PHOTOS_NOT_READY);
      return new Blob(["x"]);
    };
    await expect(renderPagesForPdf([page(100, 100), page(200, 200), page(300, 300)], OPTIONS, failing)).rejects.toThrow(
      `Page 2 of 3: ${PHOTOS_NOT_READY}`,
    );
    expect(log).toHaveLength(2);
  });

  it("refuses a page larger than the export limit before rendering it", async () => {
    const log: Doc[] = [];
    await expect(renderPagesForPdf([page(100, 100), page(5000, 5000)], OPTIONS, stub(log))).rejects.toThrow(
      "Page 2 of 2: That's larger than 8192 px on a side",
    );
    expect(log).toHaveLength(1);
  });

  it("returns no pages for an empty list", async () => {
    await expect(renderPagesForPdf([], OPTIONS, stub())).resolves.toEqual([]);
  });
});

// The default renderer draws with the editor's canvas, WebGL filters and photo loader, which need a browser.
describe.skip("editorJpegRenderer (needs a browser canvas, WebGL and the photo API)", () => {
  it("renders a page through the engine's exportImage", () => {});
});
