import { describe, expect, it } from "vitest";
import { encodeEan13 } from "./ean13";
import { EAN13_G, EAN13_L, EAN13_PARITY, EAN13_R } from "./tables";
import { moduleHeights, validateRects } from "./test-helpers";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

const PATTERN_X = 11; // left quiet zone
const PATTERN_W = 95;

/** Decode the digit bars back into the 13-digit value and its parity pattern. */
function decodeValue(m: BarcodeModules): { value: string; parity: string } {
  const heights = moduleHeights(m, 0);
  expect(heights.slice(0, 11).every((h) => h === 0)).toBe(true); // left quiet
  expect(heights.slice(11 + PATTERN_W).every((h) => h === 0)).toBe(true); // right quiet
  const pattern = heights.slice(PATTERN_X, PATTERN_X + PATTERN_W).map((h) => (h > 0 ? "1" : "0")).join("");
  expect(pattern.slice(0, 3)).toBe("101");
  expect(pattern.slice(45, 50)).toBe("01010");
  expect(pattern.slice(92)).toBe("101");

  let parity = "";
  let tail = "";
  for (let i = 0; i < 6; i++) {
    const seven = pattern.slice(3 + i * 7, 10 + i * 7);
    const li = (EAN13_L as readonly string[]).indexOf(seven);
    const gi = (EAN13_G as readonly string[]).indexOf(seven);
    expect(li >= 0 || gi >= 0, `unknown left pattern ${seven}`).toBe(true);
    if (li >= 0) {
      parity += "L";
      tail += String(li);
    } else {
      parity += "G";
      tail += String(gi);
    }
  }
  for (let i = 0; i < 6; i++) {
    const seven = pattern.slice(50 + i * 7, 57 + i * 7);
    const ri = (EAN13_R as readonly string[]).indexOf(seven);
    expect(ri, `unknown right pattern ${seven}`).toBeGreaterThanOrEqual(0);
    tail += String(ri);
  }
  const first = (EAN13_PARITY as readonly string[]).indexOf(parity);
  expect(first).toBeGreaterThanOrEqual(0);
  return { value: String(first) + tail, parity };
}

describe("encodeEan13", () => {
  it("computes the known check digit 590123412345 -> 7 with parity LGGLLG", () => {
    const mods = encodeEan13("590123412345");
    const { value, parity } = decodeValue(mods);
    expect(value).toBe("5901234123457");
    expect(parity).toBe("LGGLLG"); // first digit 5
  });

  it("accepts a valid 13-digit value identically to its 12-digit form", () => {
    expect(encodeEan13("5901234123457")).toEqual(encodeEan13("590123412345"));
  });

  it("computes another known check digit: 400638133393 -> 1 (parity LGLLGG)", () => {
    const mods = encodeEan13("400638133393");
    const { value, parity } = decodeValue(mods);
    expect(value).toBe("4006381333931");
    expect(parity).toBe("LGLLGG"); // first digit 4
  });

  it("uses all-L parity for a leading zero", () => {
    const { value, parity } = decodeValue(encodeEan13("012345678901"));
    expect(value).toBe("0123456789012");
    expect(parity).toBe("LLLLLL");
  });

  it("rejects a 13-digit value with the wrong check digit", () => {
    for (const bad of ["5901234123458", "5901234123450"]) {
      try {
        encodeEan13(bad);
        expect.unreachable(`expected ${bad} to throw`);
      } catch (e) {
        expect(e).toBeInstanceOf(BarcodeError);
        expect((e as BarcodeError).code).toBe("invalid-value");
      }
    }
  });

  it("rejects non-digits and wrong lengths", () => {
    for (const bad of ["", "59012341234", "59012341234567", "59012341234A", "5901234123 5"]) {
      try {
        encodeEan13(bad);
        expect.unreachable(`expected ${JSON.stringify(bad)} to throw`);
      } catch (e) {
        expect(e).toBeInstanceOf(BarcodeError);
        expect((e as BarcodeError).code).toBe("invalid-value");
      }
    }
  });

  it("is exactly 95 pattern modules plus quiet zones (11 left, 7 right)", () => {
    const mods = encodeEan13("590123412345");
    validateRects(mods);
    expect(mods.widthModules).toBe(95 + 11 + 7);
    expect(mods.heightModules).toBe(12);
    expect(mods.textBand).toEqual({ yStart: 10, yEnd: 12 });
  });

  it("extends guard bars below the data bars", () => {
    const heights = moduleHeights(encodeEan13("590123412345"), 0);
    for (const x of [11, 13, 57, 59, 103, 105]) {
      expect(heights[x], `guard bar at ${x}`).toBe(10);
    }
    // Only light, data-bar (8) and guard-bar (10) heights appear.
    expect(new Set(heights)).toEqual(new Set([0, 8, 10]));
    // At least one data bar must be present at the shorter height.
    expect(heights.some((h) => h === 8)).toBe(true);
  });

  it("satisfies the L/G/R table relationships", () => {
    for (let d = 0; d <= 9; d++) {
      expect(EAN13_L[d]!.replaceAll("0", "x").replaceAll("1", "0").replaceAll("x", "1")).toBe(EAN13_R[d]!);
      expect(EAN13_G[d]!).toBe(EAN13_R[d]!.split("").reverse().join(""));
      expect(EAN13_L[d]!.replaceAll("0", "").length % 2).toBe(1); // odd parity
      expect(EAN13_G[d]!.replaceAll("0", "").length % 2).toBe(0); // even parity
    }
    expect(EAN13_PARITY).toHaveLength(10);
    for (const p of EAN13_PARITY) {
      expect(p).toHaveLength(6);
      expect(p.startsWith("L")).toBe(true);
    }
  });
});
