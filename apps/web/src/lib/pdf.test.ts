import { describe, expect, it } from "vitest";
import { jpegPdf } from "./pdf";

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

describe("jpegPdf", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0x00, 0x0a, 0xff, 0xd9]);
  const pdf = latin1(jpegPdf(jpeg, { pixelWidth: 2160, pixelHeight: 2160, pageWidth: 1080, pageHeight: 1350 }));

  it("is a one-page PDF sized to the design at 96 px per inch", () => {
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("/Count 1");
    expect(pdf).toContain("/MediaBox [0 0 810 1012.5]");
    expect(pdf).toContain("q 810 0 0 1012.5 0 0 cm /Im0 Do Q");
  });

  it("embeds the JPEG bytes unchanged at full resolution", () => {
    expect(pdf).toContain("/Width 2160 /Height 2160 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 6");
    expect(pdf).toContain(`stream\n${latin1(jpeg)}\nendstream`);
  });

  it("has a cross-reference table whose offsets point at each object", () => {
    const xref = pdf.slice(pdf.lastIndexOf("\nxref\n"));
    const offsets = [...xref.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((at, i) => expect(pdf.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
    const start = Number(/startxref\n(\d+)\n/.exec(pdf)![1]);
    expect(pdf.slice(start).startsWith("xref\n0 6\n")).toBe(true);
  });
});
