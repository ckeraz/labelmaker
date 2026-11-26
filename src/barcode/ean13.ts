import { mergeRowRuns } from "./runs";
import { EAN13_G, EAN13_L, EAN13_PARITY, EAN13_R } from "./tables";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

/** Standard EAN-13 quiet zones. */
const QUIET_LEFT_MODULES = 11;
const QUIET_RIGHT_MODULES = 7;
const PATTERN_MODULES = 95;

/**
 * The symbol grid is 12 modules tall: data bars are 8 units, guard bars extend
 * to 10, and units 10-12 hold the human-readable digits (textBand).
 */
const HEIGHT_MODULES = 12;
const DATA_BAR_HEIGHT = 8;
const GUARD_BAR_HEIGHT = 10;

/** Offsets within the 95-module pattern where guard bars sit ("101 ... 01010 ... 101"). */
const GUARD_BAR_OFFSETS = new Set([0, 2, 46, 48, 92, 94]);

function checkDigit(digits12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += (digits12.charCodeAt(i) - 48) * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Encode an EAN-13. Accepts 12 digits (check digit computed) or 13 digits
 * (check digit verified). Guard bars included and extended below the digit
 * bars; quiet zones (11 left / 7 right) included in widthModules.
 */
export function encodeEan13(value: string): BarcodeModules {
  if (value.length !== 12 && value.length !== 13) {
    throw new BarcodeError("invalid-value", `EAN-13 requires 12 or 13 digits, got ${value.length}`);
  }
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 48 || c > 57) {
      throw new BarcodeError("invalid-value", `EAN-13 accepts digits only (got ${JSON.stringify(value[i])} at ${i})`);
    }
  }
  let digits13: string;
  if (value.length === 12) {
    digits13 = value + String(checkDigit(value));
  } else {
    const expected = checkDigit(value.slice(0, 12));
    const actual = value.charCodeAt(12) - 48;
    if (actual !== expected) {
      throw new BarcodeError(
        "invalid-value",
        `EAN-13 check digit mismatch: got ${actual}, expected ${expected}`,
      );
    }
    digits13 = value;
  }

  const first = digits13.charCodeAt(0) - 48;
  const parity = EAN13_PARITY[first]!;
  let pattern = "101";
  for (let i = 1; i <= 6; i++) {
    const digit = digits13.charCodeAt(i) - 48;
    pattern += parity[i - 1] === "L" ? EAN13_L[digit]! : EAN13_G[digit]!;
  }
  pattern += "01010";
  for (let i = 7; i <= 12; i++) {
    pattern += EAN13_R[digits13.charCodeAt(i) - 48]!;
  }
  pattern += "101";

  const heights: number[] = new Array(QUIET_LEFT_MODULES + PATTERN_MODULES + QUIET_RIGHT_MODULES).fill(0);
  for (let i = 0; i < PATTERN_MODULES; i++) {
    if (pattern[i] === "1") {
      heights[QUIET_LEFT_MODULES + i] = GUARD_BAR_OFFSETS.has(i) ? GUARD_BAR_HEIGHT : DATA_BAR_HEIGHT;
    }
  }

  return {
    widthModules: heights.length,
    heightModules: HEIGHT_MODULES,
    rects: mergeRowRuns(heights, 0),
    textBand: { yStart: GUARD_BAR_HEIGHT, yEnd: HEIGHT_MODULES },
  };
}
