import type { Doc } from "@vash/schema";

/** The family name an uploaded font is registered under in the browser (see the web app's custom fonts). */
export const customFontFamily = (assetId: string): string => `vash-font-${assetId}`;

/** The uploaded font files the document's text layers use, for loading before drawing or exporting. */
export function fontAssetIds(doc: Doc): string[] {
  const ids = new Set<string>();
  for (const node of Object.values(doc.nodes)) if (node.type === "text" && node.font.assetId) ids.add(node.font.assetId);
  return [...ids];
}
