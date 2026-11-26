import { describe, expect, it } from "vitest";
import { encodeCode128 } from "./code128";
import { CODE128_WIDTHS } from "./tables";
import { moduleHeights, rowRuns, validateRects } from "./test-helpers";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

const QUIET = 10;
const STOP = 106;

/** Decode the module grid back into Code 128 symbol values. */
function decodeSymbols(m: BarcodeModules): number[] {
  const runs = rowRuns(m, 0);
  expect(runs[0]).toEqual({ w: QUIET, h: 0 });
  expect(runs[runs.length - 1]).toEqual({ w: QUIET, h: 0 });
  const inner = runs.slice(1, -1);
  const values: number[] = [];
  let i = 0;
  while (i < inner.length) {
    const isStop = inner.length - i === 7;
    const count = isStop ? 7 : 6;
    let widths = "";
    for (let k = 0; k < count; k++) {
      expect(inner[i + k]!.h).toBe(k % 2 === 0 ? 1 : 0);
      widths += String(inner[i + k]!.w);
    }
    i += count;
    const value = (CODE128_WIDTHS as readonly string[]).indexOf(widths);
    expect(value, `unknown symbol pattern ${widths}`).toBeGreaterThanOrEqual(0);
    values.push(value);
    if (isStop) break;
  }
  return values;
}

/** Standard weighted-mod-103 check over start + data symbols. */
function checksum(codes: number[]): number {
  let sum = codes[0]!;
  for (let k = 1; k < codes.length; k++) sum += codes[k]! * k;
  return sum % 103;
}

describe("encodeCode128", () => {
  it("encodes the known vector ABC-1234 with correct framing, checksum and width", () => {
    const mods = encodeCode128("ABC-1234");
    validateRects(mods);
    expect(mods.heightModules).toBe(1);
    expect(mods.textBand).toBeUndefined();

    const runs = rowRuns(mods, 0);
    const inner = runs.slice(1, -1);
    // Start B element widths (211214) and the 13-module STOP (2331112) verbatim.
    expect(inner.slice(0, 6).map((r) => r.w)).toEqual([2, 1, 1, 2, 1, 4]);
    expect(inner.slice(-7).map((r) => r.w)).toEqual([2, 3, 3, 1, 1, 1, 2]);

    const symbols = decodeSymbols(mods);
    expect(symbols[0]).toBe(104);
    expect(symbols[symbols.length - 1]).toBe(STOP);
    // Auto mode tail-encodes the digit run in Code C: START_B, A B C -, CODE_C, 12, 34.
    expect(symbols).toEqual([104, 33, 34, 35, 13, 99, 12, 34, 34, STOP]);
    // Checksum symbol equals the standard weighted-mod-103 of the symbols used.
    expect(symbols[symbols.length - 2]).toBe(checksum(symbols.slice(0, -2)));

    // Total module count is exactly the sum of the per-symbol element widths
    // plus the quiet zones.
    const symbolModules = symbols.reduce(
      (a, s) => a + [...CODE128_WIDTHS[s]!].reduce((x, c) => x + Number(c), 0),
      0,
    );
    expect(symbolModules).toBe(9 * 11 + 13);
    expect(mods.widthModules).toBe(symbolModules + 2 * QUIET);
  });

  it("uses Code C for long digit runs (narrower than Code B)", () => {
    const mods = encodeCode128("123456789012");
    const symbols = decodeSymbols(mods);
    // START_C, pairs 12 34 56 78 90 12, check, STOP.
    expect(symbols).toEqual([105, 12, 34, 56, 78, 90, 12, 54, STOP]);
    expect(symbols[symbols.length - 2]).toBe(checksum(symbols.slice(0, -2)));

    const widthAllC = (1 + 6 + 1) * 11 + 13 + 2 * QUIET;
    const widthAllB = (1 + 12 + 1) * 11 + 13 + 2 * QUIET;
    expect(mods.widthModules).toBe(widthAllC);
    expect(mods.widthModules).toBeLessThan(widthAllB);
  });

  it("switches sets mid-value and computes the checksum across the switches", () => {
    const mods = encodeCode128("AB123456CD");
    const symbols = decodeSymbols(mods);
    // START_B, A B, CODE_C, 12 34 56, CODE_B, C D, check, STOP.
    expect(symbols).toEqual([104, 33, 34, 99, 12, 34, 56, 100, 35, 36, 94, STOP]);
    expect(symbols[symbols.length - 2]).toBe(checksum(symbols.slice(0, -2)));
    const widthAllB = (1 + 10 + 1) * 11 + 13 + 2 * QUIET;
    expect(mods.widthModules).toBeLessThan(widthAllB);
  });

  it("uses SHIFT for a single out-of-set character", () => {
    // "a", U+0001, "b": only set A covers U+0001, so one SHIFT beats latching.
    const mods = encodeCode128("a" + String.fromCharCode(1) + "b");
    const symbols = decodeSymbols(mods);
    // START_B, 'a' (65), SHIFT (98), U+0001 in set A (65), 'b' (66), check 0, STOP.
    expect(symbols).toEqual([104, 65, 98, 65, 66, 0, STOP]);
    expect(symbols[symbols.length - 2]).toBe(checksum(symbols.slice(0, -2)));
  });

  it("encodes ASCII 0 via Code A", () => {
    const mods = encodeCode128(String.fromCharCode(0));
    expect(decodeSymbols(mods)).toEqual([103, 64, 64, STOP]);
  });

  it("rejects empty and non-ASCII values", () => {
    expect(() => encodeCode128("")).toThrow(BarcodeError);
    for (const bad of ["café", String.fromCharCode(128), "sku-" + String.fromCharCode(233)]) {
      try {
        encodeCode128(bad);
        expect.unreachable(`expected ${JSON.stringify(bad)} to throw`);
      } catch (e) {
        expect(e).toBeInstanceOf(BarcodeError);
        expect((e as BarcodeError).code).toBe("invalid-value");
      }
    }
  });

  it("keeps quiet zones light and bars within the grid", () => {
    const mods = encodeCode128("SKU-1");
    validateRects(mods);
    const heights = moduleHeights(mods, 0);
    expect(heights.slice(0, QUIET).every((h) => h === 0)).toBe(true);
    expect(heights.slice(-QUIET).every((h) => h === 0)).toBe(true);
    expect(heights.every((h) => h === 0 || h === 1)).toBe(true);
  });
});
