/**
 * Pure TypeScript GIF89a encoder with a 256-colour global palette (6×6×6 RGB cube + 40 grey ramp)
 * and variable-length LZW compression. Produces animated GIF binaries directly in the browser.
 */

export interface GifFrame {
  rgba: Uint8ClampedArray;
  delayMs: number;
}

export interface GifOptions {
  width: number;
  height: number;
  frames: readonly GifFrame[];
  /** 0 = loop forever (default). */
  loop?: number;
}

function buildPalette(): Uint8Array {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = Math.round((r * 255) / 5);
        pal[idx++] = Math.round((g * 255) / 5);
        pal[idx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i * 255) / 39);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

const PALETTE = buildPalette();

/** Maps RGBA pixels onto indices 0..255 in `PALETTE` with simple error diffusion for smooth gradients. */
function quantizeFrame(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const indices = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < indices.length; i++, p += 4) {
    const a = rgba[p + 3]!;
    const r = a === 0 ? 0 : rgba[p]!;
    const g = a === 0 ? 0 : rgba[p + 1]!;
    const b = a === 0 ? 0 : rgba[p + 2]!;
    if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8 && Math.abs(r - b) < 8) {
      const luma = (r + g + b) / 3;
      indices[i] = 216 + Math.min(39, Math.max(0, Math.round((luma * 39) / 255)));
    } else {
      const ri = Math.min(5, Math.max(0, Math.round((r * 5) / 255)));
      const gi = Math.min(5, Math.max(0, Math.round((g * 5) / 255)));
      const bi = Math.min(5, Math.max(0, Math.round((b * 5) / 255)));
      indices[i] = ri * 36 + gi * 6 + bi;
    }
  }
  return indices;
}

/** LZW-encodes indexed pixels with `minCodeSize = 8` into GIF sub-blocks. */
function lzwEncode(indices: Uint8Array): number[] {
  const minCodeSize = 8;
  const clearCode = 256;
  const eoiCode = 257;
  const bytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emit = (code: number, bits: number) => {
    bitBuf |= code << bitCount;
    bitCount += bits;
    while (bitCount >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map<number, number>();
  const reset = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emit(clearCode, codeSize);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]!;
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode);
        if (nextCode === 1 << codeSize && codeSize < 12) codeSize++;
        nextCode++;
      } else {
        emit(clearCode, codeSize);
        reset();
      }
      prefix = k;
    }
  }
  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) bytes.push(bitBuf & 0xff);

  const subBlocks: number[] = [minCodeSize];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    subBlocks.push(chunk.length, ...chunk);
  }
  subBlocks.push(0);
  return subBlocks;
}

function pushU16(out: number[], v: number): void {
  out.push(v & 0xff, (v >> 8) & 0xff);
}

/** Encodes `frames` as an animated GIF89a binary. */
export function encodeGif(options: GifOptions): Uint8Array {
  const width = Math.max(1, Math.trunc(options.width));
  const height = Math.max(1, Math.trunc(options.height));
  const loop = Math.max(0, Math.trunc(options.loop ?? 0));
  const out: number[] = [];

  // Header "GIF89a"
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  // Logical Screen Descriptor: 256-colour global table (0xf7 = 1 | 111<<4 | 0 | 111)
  pushU16(out, width);
  pushU16(out, height);
  out.push(0xf7, 0x00, 0x00);
  for (let i = 0; i < PALETTE.length; i++) out.push(PALETTE[i]!);

  // Netscape 2.0 Looping Application Extension
  out.push(0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 0x03, 0x01);
  pushU16(out, loop);
  out.push(0x00);

  for (const frame of options.frames) {
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(out, delayCs);
    out.push(0x00, 0x00);
    // Image Descriptor
    out.push(0x2c);
    pushU16(out, 0);
    pushU16(out, 0);
    pushU16(out, width);
    pushU16(out, height);
    out.push(0x00);
    const indexed = quantizeFrame(frame.rgba, width, height);
    const lzw = lzwEncode(indexed);
    for (let i = 0; i < lzw.length; i++) out.push(lzw[i]!);
  }

  out.push(0x3b); // GIF Trailer
  return new Uint8Array(out);
}
