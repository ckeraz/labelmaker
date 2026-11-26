import { describe, expect, it, vi } from "vitest";
import type {
  TextLayoutRequest,
  TextMeasurer,
} from "@/domain/binding";
import { PT_PER_MM, ptToMm } from "@/domain/units";
import { layoutText } from "./index";

/**
 * Fake measurer: 1 character = 0.5 mm at 10 pt, scaling linearly with the
 * font size, plus trailing per-character letter spacing like the canvas one.
 */
const fakeMeasure: TextMeasurer = (text, _family, sizePt, letterSpacingPt) =>
  text.length * (0.5 * (sizePt / 10)) + text.length * ptToMm(letterSpacingPt);

function req(over: Partial<TextLayoutRequest> & { text: string }): TextLayoutRequest {
  return {
    boxWidthMm: 50,
    boxHeightMm: 50,
    fontFamily: "Arial",
    fontSizePt: 10,
    fontWeight: 400,
    italic: false,
    letterSpacingPt: 0,
    lineHeight: 1.2,
    overflow: "wrap",
    minFontSizePt: 6,
    paddingMm: 0,
    ...over,
  };
}

/** Line height of the base request (10 pt × 1.2) in millimetres. */
const lh10 = (10 * 1.2) / PT_PER_MM;

describe("layoutText", () => {
  it("wraps at word boundaries and keeps words intact", () => {
    const r = layoutText(req({ text: "hello world again", boxWidthMm: 6 }), fakeMeasure);
    expect(r.lines).toEqual(["hello world", "again"]);
    expect(r.overflowed).toBe(false);
  });

  it("hard-breaks words longer than the box width", () => {
    const r = layoutText(req({ text: "ABCDEFGHIJKLMNOP", boxWidthMm: 5 }), fakeMeasure);
    expect(r.lines).toEqual(["ABCDEFGHIJ", "KLMNOP"]);
  });

  it("treats explicit newlines as hard line breaks", () => {
    const r = layoutText(req({ text: "a\n\nb" }), fakeMeasure);
    expect(r.lines).toEqual(["a", "", "b"]);
    expect(r.overflowed).toBe(false);
  });

  it("drops lines beyond the box height and reports overflow", () => {
    const r = layoutText(
      req({ text: "AAAAAAAAAA BBBBBBBBBB CCCCCCCCCC", boxWidthMm: 5, boxHeightMm: 2 * lh10 }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["AAAAAAAAAA", "BBBBBBBBBB"]);
    expect(r.overflowed).toBe(true);
  });

  it("fits exactly-height blocks without overflow", () => {
    const r = layoutText(
      req({ text: "AAAAAAAAAA BBBBBBBBBB", boxWidthMm: 5, boxHeightMm: 2 * lh10 }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["AAAAAAAAAA", "BBBBBBBBBB"]);
    expect(r.overflowed).toBe(false);
  });

  it("wrap-shrink keeps the font size when the block already fits", () => {
    const r = layoutText(
      req({ text: "hello", overflow: "wrap-shrink", minFontSizePt: 6 }),
      fakeMeasure,
    );
    expect(r.fontSizePt).toBe(10);
    expect(r.overflowed).toBe(false);
  });

  it("wrap-shrink steps down in 0.25 pt increments until the block fits", () => {
    const r = layoutText(
      req({
        text: "x".repeat(200),
        boxWidthMm: 20,
        boxHeightMm: 20,
        overflow: "wrap-shrink",
        minFontSizePt: 6,
      }),
      fakeMeasure,
    );
    // 10 pt fits 40 chars/line (5 lines, only 4 fit); 9.25 pt fits 43
    // chars/line (5 lines) and 5 × line height ≤ 20 mm.
    expect(r.fontSizePt).toBe(9.25);
    expect(r.lines).toHaveLength(5);
    expect(r.lines[0]).toBe("x".repeat(43));
    expect(r.overflowed).toBe(false);
  });

  it("wrap-shrink clips trailing lines and reports overflow at the minimum size", () => {
    const r = layoutText(
      req({
        text: "x".repeat(200),
        boxWidthMm: 20,
        boxHeightMm: 12,
        overflow: "wrap-shrink",
        minFontSizePt: 8,
      }),
      fakeMeasure,
    );
    expect(r.fontSizePt).toBe(8);
    expect(r.lines).toHaveLength(3);
    expect(r.lines[0]).toBe("x".repeat(50));
    expect(r.overflowed).toBe(true);
  });

  it("ellipsis truncates to a single line with exactly one ellipsis that fits the width", () => {
    const r = layoutText(
      req({ text: "ABCDEFGHIJKLMNOP", boxWidthMm: 5, boxHeightMm: 50, overflow: "ellipsis" }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["ABCDEFGHI…"]);
    expect(r.lines[0]!.match(/…/g)).toHaveLength(1);
    expect(fakeMeasure(r.lines[0]!, "Arial", 10, 0, false, false)).toBeLessThanOrEqual(5);
    expect(r.overflowed).toBe(true);
  });

  it("ellipsis passes text that fits through untouched", () => {
    const r = layoutText(
      req({ text: "ABCDEFGHIJ", boxWidthMm: 5, overflow: "ellipsis" }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["ABCDEFGHIJ"]);
    expect(r.overflowed).toBe(false);
  });

  it("ellipsis is a single line even in a tall box, and empty when no line fits", () => {
    const tall = layoutText(
      req({ text: "ABCDEFGHIJKLMNOP", boxWidthMm: 5, boxHeightMm: 50, overflow: "ellipsis" }),
      fakeMeasure,
    );
    expect(tall.lines).toHaveLength(1);
    const tight = layoutText(
      req({
        text: "ABCDEFGHIJKLMNOP",
        boxWidthMm: 5,
        boxHeightMm: lh10 / 2,
        overflow: "ellipsis",
      }),
      fakeMeasure,
    );
    expect(tight.lines).toEqual([]);
    expect(tight.overflowed).toBe(true);
  });

  it("clip character-wraps to the box without ever inserting an ellipsis", () => {
    const r = layoutText(
      req({ text: "ABCDEFGHIJKLMNOP", boxWidthMm: 5, boxHeightMm: 50, overflow: "clip" }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["ABCDEFGHIJ", "KLMNOP"]);
    expect(r.lines.join("")).not.toContain("…");
    expect(r.overflowed).toBe(false);
  });

  it("clip truncates without ellipsis when the box height runs out", () => {
    const r = layoutText(
      req({ text: "ABCDEFGHIJKLMNOP", boxWidthMm: 5, boxHeightMm: lh10, overflow: "clip" }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["ABCDEFGHIJ"]);
    expect(r.lines.join("")).not.toContain("…");
    expect(r.overflowed).toBe(true);
  });

  it("fixed draws the text untouched and never reports overflow", () => {
    const r = layoutText(
      req({ text: "hello world foo", boxWidthMm: 2, boxHeightMm: 1, overflow: "fixed" }),
      fakeMeasure,
    );
    expect(r.lines).toEqual(["hello world foo"]);
    expect(r.fontSizePt).toBe(10);
    expect(r.overflowed).toBe(false);
    // Explicit newlines still split into drawn lines; nothing is truncated.
    const multi = layoutText(
      req({ text: "a\nb", boxWidthMm: 2, boxHeightMm: 1, overflow: "fixed" }),
      fakeMeasure,
    );
    expect(multi.lines).toEqual(["a", "b"]);
    expect(multi.overflowed).toBe(false);
  });

  it("padding reduces the usable width and height", () => {
    const wide = layoutText(
      req({ text: "AAAABBBBCCCC", boxWidthMm: 6, boxHeightMm: 50, paddingMm: 1 }),
      fakeMeasure,
    );
    // 6 mm − 2 × 1 mm = 4 mm usable = 8 characters per line at 10 pt.
    expect(wide.lines).toEqual(["AAAABBBB", "CCCC"]);
    expect(wide.overflowed).toBe(false);
    const short = layoutText(
      req({ text: "hi", boxWidthMm: 20, boxHeightMm: 8, paddingMm: 2 }),
      fakeMeasure,
    );
    // 8 mm − 2 × 2 mm = 4 mm usable height < line height → nothing fits.
    expect(short.lines).toEqual([]);
    expect(short.overflowed).toBe(true);
  });

  it("lineHeightMm is the pt size converted through PT_PER_MM", () => {
    const r = layoutText(req({ text: "x" }), fakeMeasure);
    expect(r.lineHeightMm).toBeCloseTo((10 * 1.2) / PT_PER_MM, 9);
    expect(r.lineHeightMm).toBeCloseTo(4.2333, 3); // 12 pt = 4.2333 mm
  });

  it("passes font family, size, letter spacing and weight/style flags to the measurer", () => {
    const spy = vi.fn(fakeMeasure);
    layoutText(
      req({ text: "hello", fontWeight: 700, italic: true, letterSpacingPt: 2 }),
      spy,
    );
    expect(spy).toHaveBeenCalledWith("hello", "Arial", 10, 2, true, true);
    layoutText(req({ text: "hello", fontWeight: 400 }), spy);
    expect(spy).toHaveBeenLastCalledWith("hello", "Arial", 10, 0, false, false);
  });
});
