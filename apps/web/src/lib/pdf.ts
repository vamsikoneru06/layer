/** Points per CSS pixel: a design's pixel size prints at 96 px per inch, PDF's own unit is 1/72 inch. */
const PT_PER_PX = 72 / 96;

const num = (n: number) => String(Math.round(n * 100) / 100);

/**
 * A one-page PDF that shows a JPEG over the whole page. The image keeps its full resolution (the export scale);
 * the page takes the design's size, so a 2× export prints sharper at the same size.
 */
export function jpegPdf(
  jpeg: Uint8Array,
  size: { pixelWidth: number; pixelHeight: number; pageWidth: number; pageHeight: number },
): Uint8Array<ArrayBuffer> {
  const w = num(size.pageWidth * PT_PER_PX);
  const h = num(size.pageHeight * PT_PER_PX);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  const enc = new TextEncoder();
  const objects: (string | Uint8Array)[][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`],
    [
      `<< /Type /XObject /Subtype /Image /Width ${size.pixelWidth} /Height ${size.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ],
    [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
  ];

  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? enc.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };

  push("%PDF-1.4\n");
  const offsets = objects.map((parts, i) => {
    const at = length;
    push(`${i + 1} 0 obj\n`);
    parts.forEach(push);
    push("\nendobj\n");
    return at;
  });
  const xref = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((at) => push(`${String(at).padStart(10, "0")} 00000 n \n`));
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
