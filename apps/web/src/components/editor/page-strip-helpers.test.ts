import { describe, expect, it } from "vitest";
import { canAddPage, canDeletePage, MAIN_PAGE_ID, MAX_PAGES, pageLabel, previousPageId } from "./page-strip-helpers";

describe("page strip helpers", () => {
  it("numbers pages from one", () => {
    expect(pageLabel(0)).toBe("Page 1");
    expect(pageLabel(1)).toBe("Page 2");
    expect(pageLabel(19)).toBe("Page 20");
  });

  it("allows adding up to the server's limit of 20 pages", () => {
    expect(MAX_PAGES).toBe(20);
    expect(canAddPage(1)).toBe(true);
    expect(canAddPage(19)).toBe(true);
    expect(canAddPage(20)).toBe(false);
  });

  it("never deletes the main page", () => {
    expect(canDeletePage(MAIN_PAGE_ID)).toBe(false);
    expect(canDeletePage("9b2f0c1e-6d4a-4a7e-8f3b-2c1d0e9f8a7b")).toBe(true);
  });

  it("moves to the page before the deleted one", () => {
    const ids = [MAIN_PAGE_ID, "a", "b", "c"];
    expect(previousPageId(ids, "c")).toBe("b");
    expect(previousPageId(ids, "a")).toBe(MAIN_PAGE_ID);
  });
});
