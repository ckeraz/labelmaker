import { appendPattern, mergeRowRuns } from "./runs";
import { CODE128_WIDTHS } from "./tables";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

/** Required quiet zone for Code 128 is 10x the module width per side. */
const QUIET_ZONE_MODULES = 10;
const CHECK_MODULO = 103;
const STOP = 106;

const SET_A = 0;
const SET_B = 1;
const SET_C = 2;
type CodeSet = typeof SET_A | typeof SET_B | typeof SET_C;
/** Ordered B-first so ties resolve to the conventional Code B. */
const ALL_SETS: readonly CodeSet[] = [SET_B, SET_A, SET_C];

/** Start symbols by set: START_A/B/C. */
const START: readonly [number, number, number] = [103, 104, 105];
/** Latch symbols targeting A/B/C: CODE_A (101), CODE_B (100), CODE_C (99). */
const LATCH: readonly [number, number, number] = [101, 100, 99];
const SHIFT = 98;

/**
 * Symbol value of one character in a set, or -1 when the set cannot encode it.
 * Set A covers ASCII 0-95, set B covers ASCII 32-127 (DEL -> 95).
 */
function codeInSet(set: CodeSet, ch: number): number {
  if (set === SET_A) return ch <= 95 ? (ch < 32 ? ch + 64 : ch - 32) : -1;
  return ch >= 32 ? (ch === 127 ? 95 : ch - 32) : -1;
}

interface Step {
  fromIndex: number;
  fromSet: CodeSet;
  codes: number[];
}

/**
 * Encode value with Code 128 in full auto mode: the subset sequence
 * (A/B/C with latches and shifts) that minimises the number of symbols, i.e.
 * the total module width. Covers ASCII 0-127.
 */
export function encodeCode128(value: string): BarcodeModules {
  const ascii: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c > 127) {
      throw new BarcodeError(
        "invalid-value",
        `Code 128 supports ASCII 0-127 only (U+${c.toString(16).toUpperCase()} at ${i})`,
      );
    }
    ascii.push(c);
  }
  if (ascii.length === 0) {
    throw new BarcodeError("invalid-value", "Code 128 value must not be empty");
  }
  const n = ascii.length;
  const INF = Number.POSITIVE_INFINITY;
  const cost: number[][] = [];
  const step: (Step | null)[][] = [];
  for (let i = 0; i <= n; i++) {
    cost.push([INF, INF, INF]);
    step.push([null, null, null]);
  }
  const cost0 = cost[0]!;
  const step0 = step[0]!;
  for (const s of ALL_SETS) {
    cost0[s] = 1;
    step0[s] = { fromIndex: -1, fromSet: s, codes: [START[s]] };
  }

  for (let i = 0; i <= n; i++) {
    const costI = cost[i]!;
    const stepI = step[i]!;
    // Settle latch edges at this position (3 nodes; rounds make order irrelevant).
    for (let round = 0; round < 3; round++) {
      for (const from of ALL_SETS) {
        const base = costI[from]!;
        if (base === INF) continue;
        for (const to of ALL_SETS) {
          if (to === from) continue;
          if (base + 1 < costI[to]!) {
            costI[to] = base + 1;
            stepI[to] = { fromIndex: i, fromSet: from, codes: [LATCH[to]] };
          }
        }
      }
    }
    if (i === n) break;
    const ch = ascii[i]!;
    const costNext = cost[i + 1]!;
    const stepNext = step[i + 1]!;
    for (const set of ALL_SETS) {
      const base = costI[set]!;
      if (base === INF) continue;
      if (set === SET_C) {
        const next = i + 1 < n ? ascii[i + 1]! : -1;
        if (ch >= 48 && ch <= 57 && next >= 48 && next <= 57) {
          const pair = (ch - 48) * 10 + (next - 48);
          const costPair = cost[i + 2]!;
          const stepPair = step[i + 2]!;
          if (base + 1 < costPair[SET_C]!) {
            costPair[SET_C] = base + 1;
            stepPair[SET_C] = { fromIndex: i, fromSet: SET_C, codes: [pair] };
          }
        }
        continue;
      }
      const own = codeInSet(set, ch);
      if (own >= 0 && base + 1 < costNext[set]!) {
        costNext[set] = base + 1;
        stepNext[set] = { fromIndex: i, fromSet: set, codes: [own] };
      }
      // SHIFT covers one character of the other set without latching away.
      const other: CodeSet = set === SET_A ? SET_B : SET_A;
      const shifted = codeInSet(other, ch);
      if (shifted >= 0 && base + 2 < costNext[set]!) {
        costNext[set] = base + 2;
        stepNext[set] = { fromIndex: i, fromSet: set, codes: [SHIFT, shifted] };
      }
    }
  }

  const costN = cost[n]!;
  let endSet: CodeSet = SET_B;
  let best = Number.POSITIVE_INFINITY;
  for (const s of ALL_SETS) {
    if (costN[s]! < best) {
      best = costN[s]!;
      endSet = s;
    }
  }
  const chunks: number[][] = [];
  let i = n;
  let set = endSet;
  for (;;) {
    const st = step[i]![set]!;
    chunks.push(st.codes);
    if (st.fromIndex === -1) break;
    i = st.fromIndex;
    set = st.fromSet;
  }
  const codes = chunks.reverse().flat();

  // Checksum: start value plus each data value weighted by its 1-based
  // position among the data symbols, modulo 103.
  let sum = codes[0]!;
  for (let k = 1; k < codes.length; k++) sum += codes[k]! * k;
  const symbols = [...codes, sum % CHECK_MODULO, STOP];

  const heights: number[] = [];
  for (let k = 0; k < QUIET_ZONE_MODULES; k++) heights.push(0);
  for (const symbol of symbols) appendPattern(heights, CODE128_WIDTHS[symbol]!, 1);
  for (let k = 0; k < QUIET_ZONE_MODULES; k++) heights.push(0);

  return { widthModules: heights.length, heightModules: 1, rects: mergeRowRuns(heights, 0) };
}
