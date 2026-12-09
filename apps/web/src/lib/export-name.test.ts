import { describe, expect, it } from "vitest";
import { exportFileName, fileSizeLabel } from "./export-name";

describe("exportFileName", () => {
  it("slugs the title and marks the scale", () => {
    expect(exportFileName("Riya’s Birthday!", 1)).toBe("riyas-birthday.png");
    expect(exportFileName("Riya's Birthday!", 2)).toBe("riyas-birthday@2x.png");
  });

  it("falls back to 'design' when nothing is left of the title", () => {
    expect(exportFileName("🎉🎉", 3)).toBe("design@3x.png");
  });

  it("uses the format's extension", () => {
    expect(exportFileName("Menu", 2, "jpg")).toBe("menu@2x.jpg");
    expect(exportFileName("Menu", 1, "pdf")).toBe("menu.pdf");
  });

  it("keeps names short without a trailing dash", () => {
    expect(exportFileName(`${"a".repeat(59)} b`, 1)).toBe(`${"a".repeat(59)}.png`);
  });
});

describe("fileSizeLabel", () => {
  it("shows kilobytes under a megabyte and one decimal above", () => {
    expect(fileSizeLabel(512)).toBe("1 KB");
    expect(fileSizeLabel(245_300)).toBe("245 KB");
    expect(fileSizeLabel(1_450_000)).toBe("1.4 MB");
  });
});
