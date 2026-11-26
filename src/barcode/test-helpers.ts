import type { BarcodeModules } from "./types";

/** Per-module height of the rect covering (x, y); 0 where no rect covers. */
export function moduleHeights(m: BarcodeModules, y: number): number[] {
  const heights = new Array<number>(m.widthModules).fill(0);
  for (const r of m.rects) {
    if (y >= r.y && y < r.y + r.h) {
      for (let x = r.x; x < r.x + r.w; x++) heights[x] = r.h;
    }
  }
  return heights;
}

/** Run-length view of one row, including light (h = 0) runs. */
export function rowRuns(m: BarcodeModules, y: number): Array<{ w: number; h: number }> {
  const heights = moduleHeights(m, y);
  const runs: Array<{ w: number; h: number }> = [];
  let i = 0;
  while (i < heights.length) {
    const h = heights[i]!;
    let w = 1;
    while (i + w < heights.length && heights[i + w] === h) w++;
    runs.push({ w, h });
    i += w;
  }
  return runs;
}

/** Coverage count per cell; values above 1 mean overlapping rects. */
export function coverageGrid(m: BarcodeModules): number[][] {
  const grid: number[][] = [];
  for (let y = 0; y < m.heightModules; y++) grid.push(new Array<number>(m.widthModules).fill(0));
  for (const r of m.rects) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) grid[y]![x]! += 1;
    }
  }
  return grid;
}

/** Throws unless every rect is an in-bounds integer rect with w/h >= 1 and cells never overlap. */
export function validateRects(m: BarcodeModules): void {
  for (const [i, r] of m.rects.entries()) {
    for (const [name, v] of [["x", r.x], ["y", r.y], ["w", r.w], ["h", r.h]] as const) {
      if (!Number.isInteger(v) || (name === "w" || name === "h" ? v < 1 : v < 0)) {
        throw new Error(`rect ${i}: ${name} must be an integer ${name === "w" || name === "h" ? ">= 1" : ">= 0"}, got ${v}`);
      }
    }
    if (r.x + r.w > m.widthModules || r.y + r.h > m.heightModules) {
      throw new Error(`rect ${i} out of bounds: ${JSON.stringify(r)}`);
    }
  }
  const grid = coverageGrid(m);
  for (let y = 0; y < m.heightModules; y++) {
    for (let x = 0; x < m.widthModules; x++) {
      if (grid[y]![x]! > 1) throw new Error(`overlapping rects at (${x}, ${y})`);
    }
  }
}
