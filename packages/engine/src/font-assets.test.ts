import { createEmptyDoc } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { customFontFamily, fontAssetIds } from "./font-assets";

describe("custom fonts in the engine", () => {
  it("draws an uploaded font under a family name of its own", () => {
    expect(customFontFamily("abc")).toBe("vash-font-abc");
  });

  it("lists no font files for a design with none", () => {
    expect(fontAssetIds(createEmptyDoc({ id: "d", kind: "design", title: "Card", format: "ig-post" }))).toEqual([]);
  });
});
