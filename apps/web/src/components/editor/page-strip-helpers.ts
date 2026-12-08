/** The design's first page. Its document is saved with the design, not as a page row. */
export const MAIN_PAGE_ID = "main";

/** The most pages one design can have (the server refuses more with 422). */
export const MAX_PAGES = 20;

/** "Page 1", "Page 2"... from a zero-based position. */
export const pageLabel = (index: number) => `Page ${index + 1}`;

export const canAddPage = (count: number) => count < MAX_PAGES;

/** The first page is the design itself, so it cannot be deleted. */
export const canDeletePage = (pageId: string) => pageId !== MAIN_PAGE_ID;

/** The page to show after `pageId` is deleted: the one before it in order. */
export function previousPageId(pageIds: string[], pageId: string): string {
  return pageIds[Math.max(0, pageIds.indexOf(pageId) - 1)] ?? MAIN_PAGE_ID;
}
