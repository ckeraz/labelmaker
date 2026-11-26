import qrcode from "qrcode-generator";
import { describe, expect, it } from "vitest";
import { encodeQr } from "./qr";
import { coverageGrid, validateRects } from "./test-helpers";
import { BarcodeError } from "./types";

type Ecc = "L" | "M" | "Q" | "H";

/** Reference module grid straight from qrcode-generator. */
function refGrid(value: string, ecc: Ecc): boolean[][] {
  const qr = qrcode(0, ecc);
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  const grid: boolean[][] = [];
  for (let row = 0; row < n; row++) {
    const cells: boolean[] = [];
    for (let col = 0; col < n; col++) cells.push(qr.isDark(row, col));
    grid.push(cells);
  }
  return grid;
}

describe("encodeQr", () => {
  it("encodes a short payload as a version-1 (21x21) grid with quiet padding", () => {
    const mods = encodeQr("HI", "L");
    validateRects(mods);
    const grid = refGrid("HI", "L");
    expect(grid).toHaveLength(21); // auto version picks 1 for a short payload
    expect(mods.widthModules).toBe(21 + 2 * 2);
    expect(mods.heightModules).toBe(mods.widthModules);
    expect(mods.textBand).toBeUndefined();

    // The rects cover exactly the dark modules of the reference grid (offset
    // by the quiet zone), and the border is entirely light.
    const cov = coverageGrid(mods);
    for (let y = 0; y < mods.heightModules; y++) {
      for (let x = 0; x < mods.widthModules; x++) {
        const inCore = x >= 2 && y >= 2 && x < 23 && y < 23;
        const dark = inCore && grid[y - 2]![x - 2]!;
        expect(cov[y]![x], `cell (${x}, ${y})`).toBe(dark ? 1 : 0);
      }
    }
  });

  it("grows the module count with payload length on the 4n+17 grid", () => {
    const shortGrid = refGrid("HI", "L");
    const longGrid = refGrid("A".repeat(300), "L");
    expect(longGrid.length).toBeGreaterThan(shortGrid.length);
    expect((longGrid.length - 17) % 4).toBe(0);
    expect((shortGrid.length - 17) % 4).toBe(0);
    const mods = encodeQr("A".repeat(300), "L");
    expect(mods.widthModules).toBe(longGrid.length + 4);
  });

  it("uses more modules at higher ECC levels", () => {
    const value = "A".repeat(80);
    const counts = (["L", "M", "Q", "H"] as const).map((ecc) => refGrid(value, ecc).length);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
    }
    expect(counts[3]!).toBeGreaterThan(counts[0]!);
  });

  it("applies quietModules padding around the grid", () => {
    const grid = refGrid("SKU-1", "M");
    const none = encodeQr("SKU-1", "M", 0);
    expect(none.widthModules).toBe(grid.length);
    const four = encodeQr("SKU-1", "M", 4);
    expect(four.widthModules).toBe(grid.length + 8);
    const cov = coverageGrid(four);
    for (let y = 0; y < four.heightModules; y++) {
      for (let x = 0; x < four.widthModules; x++) {
        if (x < 4 || y < 4 || x >= grid.length + 4 || y >= grid.length + 4) {
          expect(cov[y]![x], `quiet cell (${x}, ${y})`).toBe(0);
        }
      }
    }
  });

  it("merges horizontal runs into single rects without overlaps", () => {
    const value = "RUN-MERGE-0123456789";
    const grid = refGrid(value, "L");
    const mods = encodeQr(value, "L");
    validateRects(mods);
    const darkCount = grid.reduce((a, row) => a + row.filter(Boolean).length, 0);
    expect(mods.rects.length).toBeLessThan(darkCount); // run-length merge happened
    for (const r of mods.rects) expect(r.h).toBe(1);
    const byRow = new Map<number, Array<{ x: number; w: number }>>();
    for (const r of mods.rects) {
      const list = byRow.get(r.y) ?? [];
      list.push({ x: r.x, w: r.w });
      byRow.set(r.y, list);
    }
    for (const list of byRow.values()) {
      list.sort((a, b) => a.x - b.x);
      for (let i = 1; i < list.length; i++) {
        // Adjacent runs would have been merged into one rect.
        expect(list[i]!.x).toBeGreaterThan(list[i - 1]!.x + list[i - 1]!.w);
      }
    }
  });

  it("rejects empty and oversized payloads, bad ECC levels and bad quiet zones", () => {
    const cases: Array<() => unknown> = [
      () => encodeQr("", "L"),
      () => encodeQr("x", "X" as Ecc),
      () => encodeQr("A".repeat(4000), "L"),
      () => encodeQr("x", "L", -1),
      () => encodeQr("x", "L", 1.5),
    ];
    for (const run of cases) {
      try {
        run();
        expect.unreachable("expected throw");
      } catch (e) {
        expect(e).toBeInstanceOf(BarcodeError);
        expect((e as BarcodeError).code).toBe("invalid-value");
      }
    }
  });
});
