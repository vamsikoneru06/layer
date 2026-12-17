/**
 * A QR code encoder: byte mode, error correction level M (about 15% of the code can be damaged and still read),
 * versions 1 to 10 (up to 213 bytes, plenty for a link). Follows ISO/IEC 18004. No dependencies.
 */

/** Error correction codewords per block, and the number of blocks, at level M for versions 1 to 10. */
const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
export const QR_MAX_VERSION = 10;

/** Data modules in a symbol of `version`: all modules minus the function patterns. */
function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

const dataCodewords = (version: number) => Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[version]! * BLOCKS[version]!;

/** The most bytes a code of `version` holds. */
export const qrCapacity = (version: number) => Math.floor((dataCodewords(version) * 8 - 4 - (version < 10 ? 8 : 16)) / 8);

/** Multiplication in GF(2^8) with the QR polynomial 0x11D. */
function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j]!, root);
      if (j + 1 < degree) result[j]! ^= result[j + 1]!;
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

/** Reed-Solomon error correction codewords for `data`. */
export function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift()!;
    result.push(0);
    divisor.forEach((coef, i) => (result[i]! ^= gfMul(coef, factor)));
  }
  return result;
}

export { rsDivisor };

/** Splits the data into blocks, adds each block's error correction, and interleaves them as the symbol stores them. */
function withEcc(data: readonly number[], version: number): number[] {
  const blocks = BLOCKS[version]!;
  const eccLen = ECC_PER_BLOCK[version]!;
  const raw = Math.floor(rawDataModules(version) / 8);
  const shortBlocks = blocks - (raw % blocks);
  const shortLen = Math.floor(raw / blocks);
  const divisor = rsDivisor(eccLen);
  const all: number[][] = [];
  let k = 0;
  for (let i = 0; i < blocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, divisor);
    if (i < shortBlocks) dat.push(0);
    all.push([...dat, ...ecc]);
  }
  const out: number[] = [];
  for (let i = 0; i < all[0]!.length; i++) {
    all.forEach((block, j) => {
      // The padding byte of short blocks isn't stored.
      if (i !== shortLen - eccLen || j >= shortBlocks) out.push(block[i]!);
    });
  }
  return out;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

const MASKS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The 15 format bits for level M and `mask`, with their BCH error correction and the standard XOR mask. */
export function formatBits(mask: number): number {
  const data = (0 << 3) | mask; // level M is 0b00
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

export interface QrCode {
  version: number;
  size: number;
  mask: number;
  /** modules[y][x]: true is dark. */
  modules: boolean[][];
}

/** Encodes `text` (as UTF-8 bytes). Returns null when it is longer than a version 10 code holds. */
export function encodeQr(text: string): QrCode | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 1;
  while (version <= QR_MAX_VERSION && bytes.length > qrCapacity(version)) version++;
  if (version > QR_MAX_VERSION) return null;

  // Mode, count, data, terminator, then pad to whole bytes and fill with the standard pad bytes.
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capacity = dataCodewords(version) * 8;
  push(0, Math.min(4, capacity - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));

  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => {
    modules[y]![x] = dark;
    fixed[y]![x] = true;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const align = alignmentPositions(version, size);
  align.forEach((ay, i) =>
    align.forEach((ax, j) => {
      const last = align.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  drawFormat(set, size, 0); // reserves the format areas; redrawn with the real mask below
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vbits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit(vbits, i));
      set(b, a, bit(vbits, i));
    }
  }

  // The codewords, two columns at a time in a zigzag from the bottom right, skipping the timing column.
  const codewords = withEcc(data, version);
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fixed[y]![x] && i < codewords.length * 8) {
          modules[y]![x] = bit(codewords[i >>> 3]!, 7 - (i & 7));
          i++;
        }
      }
    }
  }

  // Try every mask and keep the one that reads most reliably.
  let best: { mask: number; score: number; grid: boolean[][] } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const grid = modules.map((row, y) => row.map((dark, x) => (fixed[y]![x] ? dark : dark !== MASKS[mask]!(x, y))));
    drawFormat((x, y, dark) => (grid[y]![x] = dark), size, mask);
    const score = penalty(grid);
    if (!best || score < best.score) best = { mask, score, grid };
  }
  return { version, size, mask: best!.mask, modules: best!.grid };
}

function alignmentPositions(version: number, size: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const result = [6];
  for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

function drawFormat(set: (x: number, y: number, dark: boolean) => void, size: number, mask: number): void {
  const bits = formatBits(mask);
  for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i));
  set(8, 7, bit(bits, 6));
  set(8, 8, bit(bits, 7));
  set(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i));
  set(8, size - 8, true); // the dark module
}

/** The standard's penalty: long runs, 2×2 blocks, finder-like patterns and an unbalanced dark share. Lower is better. */
function penalty(grid: boolean[][]): number {
  const size = grid.length;
  let score = 0;
  const line = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    // 1:1:3:1:1 dark-light pattern with four light modules on one side, which looks like a finder.
    for (let i = 0; i + 11 <= size; i++) {
      const p = Array.from({ length: 11 }, (_, k) => get(i + k));
      const core = p[0] && !p[1] && p[2] && p[3] && p[4] && !p[5] && p[6];
      if (core && !p[7] && !p[8] && !p[9] && !p[10]) score += 40;
      const rev = !p[0] && !p[1] && !p[2] && !p[3] && p[4] && !p[5] && p[6] && p[7] && p[8] && !p[9] && p[10];
      if (rev) score += 40;
    }
  };
  for (let y = 0; y < size; y++) line((x) => grid[y]![x]!);
  for (let x = 0; x < size; x++) line((y) => grid[y]![x]!);
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y]![x]) dark++;
      if (x + 1 < size && y + 1 < size) {
        const c = grid[y]![x];
        if (c === grid[y]![x + 1] && c === grid[y + 1]![x] && c === grid[y + 1]![x + 1]) score += 3;
      }
    }
  }
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

/** A number with up to 4 decimals and no leading zero, to keep paths short. */
const num = (v: number): string => {
  const r = Math.round(v * 1e4) / 1e4;
  const text = String(r);
  return text.startsWith("0.") ? text.slice(1) : text.startsWith("-0.") ? `-${text.slice(2)}` : text;
};

/**
 * The dark modules as an SVG path in a unit box, with a `quiet`-module light margin round the code (scanners need
 * one). Each row's runs of dark modules become one rectangle drawn with relative moves, which keeps the path short.
 */
export function qrPath(code: QrCode, quiet = 2): string {
  const n = code.size + quiet * 2;
  const unit = 1 / n;
  const parts: string[] = [];
  code.modules.forEach((row, y) => {
    for (let x = 0; x < code.size; x++) {
      if (!row[x]) continue;
      let end = x;
      while (end + 1 < code.size && row[end + 1]) end++;
      const w = num((end + 1 - x) * unit);
      parts.push(`M${num((x + quiet) * unit)} ${num((y + quiet) * unit)}h${w}v${num(unit)}h-${w}z`);
      x = end;
    }
  });
  return parts.join("");
}

export type QrPayloadSpec =
  | { kind: "url"; url: string }
  | { kind: "wifi"; ssid: string; password: string; security?: "WPA" | "WEP" | "nopass" }
  | { kind: "vcard"; name: string; phone?: string; email?: string; org?: string }
  | { kind: "email"; to: string; subject?: string }
  | { kind: "sms"; to: string; message?: string };

/** Builds a standards-compliant QR payload string for URLs, Wi-Fi login cards, vCards, Email, or SMS. */
export function formatQrPayload(spec: QrPayloadSpec): string {
  switch (spec.kind) {
    case "url":
      return spec.url.trim();
    case "wifi": {
      const sec = spec.security ?? "WPA";
      const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
      return `WIFI:T:${sec};S:${esc(spec.ssid.trim())};P:${esc(spec.password)};;`;
    }
    case "vcard":
      return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `FN:${spec.name.trim()}`,
        spec.org ? `ORG:${spec.org.trim()}` : "",
        spec.phone ? `TEL:${spec.phone.trim()}` : "",
        spec.email ? `EMAIL:${spec.email.trim()}` : "",
        "END:VCARD",
      ]
        .filter(Boolean)
        .join("\n");
    case "email":
      return `mailto:${spec.to.trim()}${spec.subject ? `?subject=${encodeURIComponent(spec.subject)}` : ""}`;
    case "sms":
      return `smsto:${spec.to.trim()}${spec.message ? `:${spec.message}` : ""}`;
  }
}
