import { appendPattern, mergeRowRuns } from "./runs";
import { CODE39_CHARS, CODE39_WIDTHS } from "./tables";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

/** Required quiet zone for Code 39 is 10x the narrow width per side. */
const QUIET_ZONE_MODULES = 10;
const START_STOP = "*";
/** Narrow elements are 1 module, wide elements 3 modules (from the tables). */
const BAR_HEIGHT = 1;

const WIDTH_BY_CHAR = new Map<string, string>(
  [...CODE39_CHARS].map((c, i) => [c, CODE39_WIDTHS[i]!]),
);

/**
 * Encode value with Code 39 (USD-2), 43-character set, start/stop `*`, no
 * optional check digit — the value is encoded verbatim.
 */
export function encodeCode39(value: string): BarcodeModules {
  for (let i = 0; i < value.length; i++) {
    // '*' is start/stop only and never appears in the data.
    if (value[i] === "*" || !WIDTH_BY_CHAR.has(value[i]!)) {
      throw new BarcodeError(
        "invalid-value",
        `Character ${JSON.stringify(value[i])} at ${i} is not in the Code 39 data character set`,
      );
    }
  }
  if (value.length === 0) {
    throw new BarcodeError("invalid-value", "Code 39 value must not be empty");
  }

  const heights: number[] = [];
  for (let k = 0; k < QUIET_ZONE_MODULES; k++) heights.push(0);
  const chars = [START_STOP, ...value, START_STOP];
  for (let i = 0; i < chars.length; i++) {
    if (i > 0) heights.push(0); // one narrow inter-character gap
    appendPattern(heights, WIDTH_BY_CHAR.get(chars[i]!)!, BAR_HEIGHT);
  }
  for (let k = 0; k < QUIET_ZONE_MODULES; k++) heights.push(0);

  return { widthModules: heights.length, heightModules: 1, rects: mergeRowRuns(heights, 0) };
}
