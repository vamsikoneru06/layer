import { checkExport, createFilterRenderer, exportImage, exportLayout, type FilterFn, type Measure } from "@vash/engine";
import type { Doc } from "@vash/schema";
import { createImageLoader, type PhotoLookup } from "./images";
import { pointsFromPixels, type PdfPage } from "./pdf";

/** The export options every page of a multi-page export shares. */
export interface PagesExportOptions {
  scale: number;
  bleed: number;
  cropMarks: boolean;
  quality: number;
}

/** Renders one page to a JPEG at the export scale, bleed and crop marks included. */
export type PageJpegRenderer = (doc: Doc, o: PagesExportOptions) => Promise<Blob>;

/**
 * Renders each document, in order, as one PDF page: its JPEG, the JPEG's pixel size, and the page size in points.
 * Each page keeps its own artboard size. Pages render one at a time, so only one large canvas exists at once. The
 * first page that cannot be exported stops the run, and the error names it.
 */
export async function renderPagesForPdf(
  docs: Doc[],
  o: PagesExportOptions,
  renderJpeg: PageJpegRenderer = editorJpegRenderer(),
): Promise<PdfPage[]> {
  const print = { bleed: o.bleed, cropMarks: o.cropMarks };
  const pages: PdfPage[] = [];
  for (const [i, doc] of docs.entries()) {
    const label = `Page ${i + 1} of ${docs.length}: `;
    const check = checkExport(doc, o.scale, print);
    if (!check.ok) throw new Error(label + check.reason);
    const layout = exportLayout(doc, o.scale, print);
    let blob: Blob;
    try {
      blob = await renderJpeg(doc, o);
    } catch (e) {
      throw new Error(label + (e instanceof Error ? e.message : "Export failed. Try again."), { cause: e });
    }
    pages.push({
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      image: { width: check.width, height: check.height },
      page: { width: pointsFromPixels(layout.pageWidth), height: pointsFromPixels(layout.pageHeight) },
    });
  }
  return pages;
}

/**
 * The editor's own export path for one document: the photo loader the editor uses (createImageLoader, so photos
 * come from the same place and wait the same way) and the same WebGL filters. Needs a browser.
 */
export function editorJpegRenderer(lookup?: PhotoLookup): PageJpegRenderer {
  const loader = createImageLoader(() => {}, undefined, lookup);
  const measure = canvasMeasure();
  // Created on first use, as the editor does, so no WebGL context exists until a photo has a filter.
  let filters: ReturnType<typeof createFilterRenderer> | null = null;
  const filter: FilterFn = (source, width, height, f, visible) => {
    filters ??= createFilterRenderer();
    return filters.apply(source, width, height, f, visible);
  };
  return (doc, o) =>
    exportImage(doc, {
      scale: o.scale,
      transparent: false,
      format: "jpeg",
      quality: o.quality,
      bleed: o.bleed,
      cropMarks: o.cropMarks,
      measure,
      image: loader.image,
      imagesReady: loader.ready,
      filter,
    });
}

/** The same text measure the editor uses (engine editor.ts), so text wraps the way it does on screen. */
function canvasMeasure(): Measure {
  const ctx = document.createElement("canvas").getContext("2d")!;
  return (text, font, size) => {
    ctx.font = `${font.style} ${font.weight} ${size}px "${font.family}", system-ui, sans-serif`;
    return ctx.measureText(text).width;
  };
}
