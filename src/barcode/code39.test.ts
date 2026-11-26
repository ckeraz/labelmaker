import { describe, expect, it } from "vitest";
import { encodeCode39 } from "./code39";
import { CODE39_CHARS, CODE39_WIDTHS } from "./tables";
import { moduleHeights, rowRuns, validateRects } from "./test-helpers";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

const QUIET = 10;
const CHAR_MODULES = 15;

/** Decode framed characters back out of the module grid. */
function decodeChars(m: BarcodeModules): string[] {
  const runs = rowRuns(m, 0);
  expect(runs[0]).toEqual({ w: QUIET, h: 0 });
  expect(runs[runs.length - 1]).toEqual({ w: QUIET, h: 0 });
  const inner = runs.slice(1, -1);
  const chars: string[] = [];
  let i = 0;
  while (i < inner.length) {
    let widths = "";
    for (let k = 0; k < 9; k++) {
      expect(inner[i + k]!.h).toBe(k % 2 === 0 ? 1 : 0);
      widths += String(inner[i + k]!.w);
    }
    i += 9;
    const idx = (CODE39_WIDTHS as readonly string[]).indexOf(widths);
    expect(idx, `unknown Code 39 pattern ${widths}`).toBeGreaterThanOrEqual(0);
    chars.push(CODE39_CHARS[idx]!);
    if (i < inner.length) {
      expect(inner[i]).toEqual({ w: 1, h: 0 }); // one narrow inter-character gap
      i += 1;
    }
  }
  return chars;
}

describe("encodeCode39", () => {
  it("matches the pattern table for the * and A characters", () => {
    const runs = rowRuns(encodeCode39("A"), 0);
    const inner = runs.slice(1, -1);
    expect(inner).toHaveLength(29); // 3 chars x 9 elements + 2 gaps
    // '*' = n w n n w n w n n ; 'A' = w n n n n w n n w (wide = 3 modules).
    expect(inner.slice(0, 9).map((r) => r.w)).toEqual([1, 3, 1, 1, 3, 1, 3, 1, 1]);
    expect(inner.slice(10, 19).map((r) => r.w)).toEqual([3, 1, 1, 1, 1, 3, 1, 1, 3]);
  });

  it("frames the value with start/stop * characters", () => {
    expect(decodeChars(encodeCode39("AB-12"))).toEqual(["*", "A", "B", "-", "1", "2", "*"]);
  });

  it("encodes the value verbatim without an optional check digit", () => {
    const mods = encodeCode39("AB");
    expect(decodeChars(mods)).toEqual(["*", "A", "B", "*"]);
    // 4 characters x 15 modules + 3 gaps + 20 quiet; a mod-43 check char would
    // have made this 5 characters and 98 modules wide.
    expect(mods.widthModules).toBe(4 * CHAR_MODULES + 3 + 2 * QUIET);
  });

  it("rejects characters outside the 43-character set", () => {
    for (const bad of ["", "a", "*", "!", "AB%C*", "é", "12:5"]) {
      try {
        encodeCode39(bad);
        expect.unreachable(`expected ${JSON.stringify(bad)} to throw`);
      } catch (e) {
        expect(e).toBeInstanceOf(BarcodeError);
        expect((e as BarcodeError).code).toBe("invalid-value");
      }
    }
  });

  it("keeps quiet zones light and bars within the grid", () => {
    const mods = encodeCode39("SKU 12");
    validateRects(mods);
    expect(mods.heightModules).toBe(1);
    expect(mods.textBand).toBeUndefined();
    const heights = moduleHeights(mods, 0);
    expect(heights.slice(0, QUIET).every((h) => h === 0)).toBe(true);
    expect(heights.slice(-QUIET).every((h) => h === 0)).toBe(true);
    expect(heights.every((h) => h === 0 || h === 1)).toBe(true);
  });
});
