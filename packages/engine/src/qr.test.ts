import { LIMITS, validatePathData } from "@vash/schema";
import { describe, expect, it } from "vitest";
import { encodeQr, formatBits, qrCapacity, qrPath, rsDivisor, rsRemainder } from "./qr";

describe("QR error correction", () => {
  it("matches the worked example in ISO/IEC 18004 (version 1-M, 01234567)", () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(rsRemainder(data, rsDivisor(10))).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("makes format bits that match the standard's table for level M", () => {
    // Level M, masks 0 to 7, from the standard's format information table.
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(formatBits)).toEqual([0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0]);
  });

  it("picks the smallest version that fits, and refuses text too long for version 10", () => {
    expect(qrCapacity(1)).toBe(14);
    expect(qrCapacity(10)).toBe(213);
    expect(encodeQr("a".repeat(14))!.version).toBe(1);
    expect(encodeQr("a".repeat(15))!.version).toBe(2);
    expect(encodeQr("a".repeat(214))).toBeNull();
  });
});

describe("QR symbol", () => {
  const code = encodeQr("https://example.com")!;

  it("is a version 2 symbol with the three finder patterns", () => {
    expect(code.version).toBe(2);
    expect(code.size).toBe(25);
    for (const [ox, oy] of [
      [0, 0],
      [18, 0],
      [0, 18],
    ]) {
      const ring = (d: number) => Array.from({ length: 7 }, (_, i) => code.modules[oy! + d]![ox! + i]);
      expect(ring(0)).toEqual([true, true, true, true, true, true, true]);
      expect(ring(1)).toEqual([true, false, false, false, false, false, true]);
      expect(ring(3)).toEqual([true, false, true, true, true, false, true]);
    }
  });

  it("stores its format bits next to the top-left finder", () => {
    const bits = formatBits(code.mask);
    const read = [0, 1, 2, 3, 4, 5].map((i) => code.modules[i]![8]);
    expect(read).toEqual([0, 1, 2, 3, 4, 5].map((i) => ((bits >>> i) & 1) === 1));
  });

  it("reads back the mode, length and bytes it was given", () => {
    // An independent reader: undo the mask, then walk the zigzag over the data modules of a version 2 symbol.
    const size = code.size;
    const isFunction = (x: number, y: number) =>
      (x < 9 && y < 9) || (x >= size - 8 && y < 9) || (x < 9 && y >= size - 8) || x === 6 || y === 6 || (Math.abs(x - 18) <= 2 && Math.abs(y - 18) <= 2);
    const masks = [
      (x: number, y: number) => (x + y) % 2 === 0,
      (_x: number, y: number) => y % 2 === 0,
      (x: number) => x % 3 === 0,
      (x: number, y: number) => (x + y) % 3 === 0,
      (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const bits: number[] = [];
    let upward = true;
    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right--;
      for (let k = 0; k < size; k++) {
        const y = upward ? size - 1 - k : k;
        for (const x of [right, right - 1]) {
          if (!isFunction(x, y)) bits.push(Number(code.modules[y]![x] !== masks[code.mask]!(x, y)));
        }
      }
      upward = !upward;
    }
    const value = (from: number, len: number) => bits.slice(from, from + len).reduce((v, b) => v * 2 + b, 0);
    expect(value(0, 4)).toBe(0b0100);
    expect(value(4, 8)).toBe(19);
    const text = String.fromCharCode(...Array.from({ length: 19 }, (_, i) => value(12 + i * 8, 8)));
    expect(text).toBe("https://example.com");
  });

  it("draws as a valid, short unit-box path with a quiet margin", () => {
    const d = qrPath(code);
    expect(validatePathData(d, LIMITS.pathChars)).toEqual({ ok: true });
    expect(d.startsWith("M.")).toBe(true);
    expect(d.length).toBeLessThan(LIMITS.pathChars);
  });
});
