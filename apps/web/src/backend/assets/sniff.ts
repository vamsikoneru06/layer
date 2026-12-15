export type SniffedMime = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

/** How many leading bytes `sniffImageMime` needs (WebP's marker ends at byte 12). */
export const SNIFF_BYTES = 16;

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
/** "GIF87a" or "GIF89a". */
const GIF = [0x47, 0x49, 0x46, 0x38];
const TRUE_TYPE = [0x00, 0x01, 0x00, 0x00];
const TRUE = [0x74, 0x72, 0x75, 0x65];
const OTTO = [0x4f, 0x54, 0x54, 0x4f];
const WOFF2 = [0x77, 0x4f, 0x46, 0x32];

const has = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((value, i) => bytes[at + i] === value);

/** The image type a file's leading bytes prove, or null. Never trust the declared MIME or the extension. */
export function sniffImageMime(bytes: Uint8Array): SniffedMime | null {
  if (has(bytes, JPEG)) return "image/jpeg";
  if (has(bytes, PNG)) return "image/png";
  if (has(bytes, RIFF) && has(bytes, WEBP, 8)) return "image/webp";
  if (has(bytes, GIF) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return "image/gif";
  return null;
}

/** A font file's format from its leading bytes: TrueType, OpenType with CFF outlines, or WOFF2. Null otherwise. */
export function sniffFontMime(bytes: Uint8Array): "font/ttf" | "font/otf" | "font/woff2" | null {
  if (has(bytes, TRUE_TYPE) || has(bytes, TRUE)) return "font/ttf";
  if (has(bytes, OTTO)) return "font/otf";
  if (has(bytes, WOFF2)) return "font/woff2";
  return null;
}
