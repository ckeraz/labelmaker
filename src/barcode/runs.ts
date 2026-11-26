import type { BarcodeRect } from "./types";

/**
 * Merge adjacent modules of equal (non-zero) height in one row into single
 * rects. The height value becomes the rect height, so rows of 0/1 produce
 * unit-height rects and 1D bars can carry per-run heights (EAN-13 guards).
 */
export function mergeRowRuns(cells: readonly number[], y: number): BarcodeRect[] {
  const rects: BarcodeRect[] = [];
  let i = 0;
  while (i < cells.length) {
    const h = cells[i]!;
    let w = 1;
    while (i + w < cells.length && cells[i + w] === h) w++;
    if (h > 0) rects.push({ x: i, y, w, h });
    i += w;
  }
  return rects;
}

/** Append one symbol (alternating bar/space elements, starting with a bar). */
export function appendPattern(heights: number[], widths: string, barHeight: number): void {
  let bar = true;
  for (let i = 0; i < widths.length; i++) {
    const w = widths.charCodeAt(i) - 48;
    const v = bar ? barHeight : 0;
    for (let k = 0; k < w; k++) heights.push(v);
    bar = !bar;
  }
}
