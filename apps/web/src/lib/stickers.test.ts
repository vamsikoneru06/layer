import { describe, expect, it } from "vitest";
import { libraryStickerId } from "./sticker-ids";
import { BUNDLED_STICKERS, bundledStickerById, overlayAspectFor } from "./stickers";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("bundled stickers", () => {
  it("gives every sticker its own v4-formatted id and file", () => {
    const ids = BUNDLED_STICKERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(UUID_V4);
    const urls = BUNDLED_STICKERS.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("has over 300 stickers, 500 animated stickers and 300 overlays", () => {
    const count = (kind: string) => BUNDLED_STICKERS.filter((s) => s.kind === kind).length;
    expect(count("static")).toBeGreaterThan(300);
    expect(count("animated")).toBeGreaterThan(500);
    const groups = new Set(BUNDLED_STICKERS.filter((s) => s.kind === "overlay").map((s) => s.group));
    expect(groups.size).toBeGreaterThan(300);
    // Every overlay comes in all four page shapes.
    expect(count("overlay")).toBe(groups.size * 4);
  });

  it("keeps a library sticker's id tied to its path, so saved designs keep finding it", () => {
    // Pinned: changing how ids are made would orphan stickers in saved designs.
    expect(libraryStickerId("a/heart")).toBe("a571c4e0-0000-4000-8001-b4b4aacf783f");
    expect(libraryStickerId("s/heart")).not.toBe(libraryStickerId("a/heart"));
    const first = BUNDLED_STICKERS.find((s) => s.kind === "animated" && s.slug.startsWith("a/"));
    expect(first && bundledStickerById(first.id.toUpperCase())).toBe(first);
  });

  it("still knows the hand-drawn stickers by their old ids", () => {
    expect(bundledStickerById("a571c4e0-0000-4000-8000-000000000001")?.name).toBe("Arrow right");
    expect(bundledStickerById("a571c4e0-0000-4000-8000-000000000085")).toMatchObject({ kind: "animated", frames: 12 });
  });

  it("picks the overlay file drawn for the page's shape", () => {
    expect(overlayAspectFor(1080, 1920)).toBe("tall");
    expect(overlayAspectFor(1080, 1080)).toBe("square");
    expect(overlayAspectFor(1920, 1080)).toBe("wide");
    expect(overlayAspectFor(1280, 720)).toBe("wide");
    expect(overlayAspectFor(1240, 1754)).toBe("portrait");
    expect(overlayAspectFor(1500, 2100)).toBe("portrait");
  });
});
