import { describe, expect, it } from "vitest";
import { sniffFontMime, sniffImageMime } from "./sniff";

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("sniffImageMime", () => {
  it("recognises JPEG, PNG and WebP by their magic bytes", () => {
    expect(sniffImageMime(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe("image/jpeg");
    expect(sniffImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d))).toBe("image/png");
    expect(sniffImageMime(new Uint8Array([...ascii("RIFF"), 0x24, 0, 0, 0, ...ascii("WEBPVP8 ")]))).toBe("image/webp");
    expect(sniffImageMime(ascii("GIF89a\u0001\u0000"))).toBe("image/gif");
    expect(sniffImageMime(ascii("GIF87a\u0001\u0000"))).toBe("image/gif");
  });

  it.each([
    ["SVG", ascii('<svg xmlns="http://www.w3.org/2000/svg">')],
    ["HTML", ascii("<!doctype html><script>")],
    ["a GIF header cut short", ascii("GIF89")],
    ["a GIF with an unknown version", ascii("GIF88a")],
    ["WAV (RIFF but not WEBP)", new Uint8Array([...ascii("RIFF"), 0x24, 0, 0, 0, ...ascii("WAVEfmt ")])],
    ["a truncated PNG header", bytes(0x89, 0x50, 0x4e, 0x47)],
    ["nothing", new Uint8Array()],
  ])("rejects %s", (_name, input) => {
    expect(sniffImageMime(input)).toBeNull();
  });
});

describe("sniffFontMime", () => {
  it("recognises TrueType, OpenType and WOFF2 by their signatures", () => {
    expect(sniffFontMime(bytes(0x00, 0x01, 0x00, 0x00, 0, 0x10))).toBe("font/ttf");
    expect(sniffFontMime(ascii("true\u0000"))).toBe("font/ttf");
    expect(sniffFontMime(ascii("OTTO\u0000"))).toBe("font/otf");
    expect(sniffFontMime(ascii("wOF2\u0000"))).toBe("font/woff2");
  });

  it("rejects WOFF, images and anything else", () => {
    expect(sniffFontMime(ascii("wOFF\u0000"))).toBeNull();
    expect(sniffFontMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBeNull();
    expect(sniffFontMime(new Uint8Array())).toBeNull();
  });
});
