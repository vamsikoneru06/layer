import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import { referencedImages, renderDoc, type Ctx, type LoadedImage, type Measure } from "@vash/engine";
import type { Doc } from "@vash/schema";
import { familyOf, fontFileFor, type FontLoader } from "./fonts";

/** The longest side of an image an assistant gets. The editor exports larger files, from the design link. */
export const EXPORT_MAX_SIDE = 1080;

/** Font files this process has already registered with the canvas library. */
const registered = new Set<string>();

/** The pixel size an export of `doc` comes out at: the artboard, scaled down to fit `maxSide`. */
export function exportSize(doc: Doc, maxSide = EXPORT_MAX_SIDE): { width: number; height: number; scale: number } {
  const scale = Math.min(1, maxSide / Math.max(doc.artboard.width, doc.artboard.height));
  return { width: Math.max(1, Math.round(doc.artboard.width * scale)), height: Math.max(1, Math.round(doc.artboard.height * scale)), scale };
}

async function registerFonts(doc: Doc, fonts: FontLoader) {
  const wanted = new Set<string>();
  for (const node of Object.values(doc.nodes)) {
    if (node.type !== "text") continue;
    const file = fontFileFor(node.font.family, node.font.weight, node.font.style);
    if (file) wanted.add(file);
  }
  for (const file of wanted) {
    if (registered.has(file)) continue;
    const family = familyOf(file);
    if (!family) continue;
    GlobalFonts.register(Buffer.from(await fonts(file)), family);
    registered.add(file);
  }
}

/**
 * Draws a page (or video scene) to a PNG with the editor's own drawing code, at the size `exportSize` gives. Photos come
 * in as bytes, keyed by asset id; one that is missing or unreadable is drawn as the editor's placeholder. Photo filters
 * (WebGL in the editor) are not applied on the server.
 */
export async function renderPng(input: { doc: Doc; photos: ReadonlyMap<string, Uint8Array>; fonts: FontLoader; maxSide?: number }): Promise<Buffer> {
  const { doc } = input;
  const { width, height, scale } = exportSize(doc, input.maxSide);
  await registerFonts(doc, input.fonts);

  const images = new Map<string, LoadedImage>();
  for (const id of referencedImages(doc)) {
    const bytes = input.photos.get(id);
    if (!bytes) continue;
    try {
      const img = await loadImage(Buffer.from(bytes));
      images.set(id, { source: img as unknown as CanvasImageSource, width: img.width, height: img.height });
    } catch {
      // Unreadable (say, a format the library doesn't decode): the placeholder stands in for it.
    }
  }

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  const measure: Measure = (text, font, size) => {
    ctx.font = `${font.style} ${font.weight} ${size}px "${font.family}"`;
    return ctx.measureText(text).width;
  };
  renderDoc(ctx as unknown as Ctx, doc, [scale, 0, 0, scale, 0, 0], { measure, image: (id) => images.get(id) ?? "missing", dpr: scale }, { background: true });
  return canvas.encode("png");
}
