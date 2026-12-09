import { describe, expect, it } from "vitest";
import { exportFileName, exportVideoName } from "./export-name";

describe("exportFileName", () => {
  it("slugs the title and marks the scale", () => {
    expect(exportFileName("Riya’s Birthday!", 1)).toBe("riyas-birthday.png");
    expect(exportFileName("Riya's Birthday!", 2)).toBe("riyas-birthday@2x.png");
  });

  it("falls back to 'design' when nothing is left of the title", () => {
    expect(exportFileName("🎉🎉", 3)).toBe("design@3x.png");
  });

  it("keeps names short without a trailing dash", () => {
    expect(exportFileName(`${"a".repeat(59)} b`, 1)).toBe(`${"a".repeat(59)}.png`);
  });

  it("ends the name with the requested format", () => {
    expect(exportFileName("Riya's Birthday!", 1, "jpg")).toBe("riyas-birthday.jpg");
    expect(exportFileName("Riya's Birthday!", 2, "pdf")).toBe("riyas-birthday@2x.pdf");
    expect(exportFileName("🎉🎉", 1, "pdf")).toBe("design.pdf");
  });
});

describe("exportVideoName", () => {
  it("slugs the title and uses the recorded format's extension", () => {
    expect(exportVideoName("Riya’s Reel", "mp4")).toBe("riyas-reel.mp4");
    expect(exportVideoName("", "webm")).toBe("design.webm");
  });
});
