import { customFontFamily } from "@vash/engine";

const registered = new Set<string>();

/**
 * Makes an uploaded font usable in the browser: its file becomes a FontFace under the family name the engine
 * draws with. Each font is registered once. Rejects when the browser can't read the file.
 */
export async function registerCustomFont(assetId: string, blob: Blob): Promise<void> {
  if (registered.has(assetId)) return;
  const face = new FontFace(customFontFamily(assetId), await blob.arrayBuffer());
  await face.load();
  document.fonts.add(face);
  registered.add(assetId);
}
