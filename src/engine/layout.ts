import type {
  TextLayout,
  TextLayoutRequest,
  TextMeasurer,
} from "@/domain/binding";
import { PT_PER_MM } from "@/domain/units";

/** Font-size decrement used by wrap-shrink, in points. */
const SHRINK_STEP_PT = 0.25;

/** Slack for measurer float error when testing fits. */
const FIT_EPS = 1e-6;

const ELLIPSIS = "…";

/**
 * Computes wrapped lines + effective font size for a text box.
 *
 * All width knowledge comes from the injected measurer (millimetres);
 * line height is `fontSizePt * lineHeight` converted through `PT_PER_MM`.
 * Padding shrinks both usable dimensions. Vertical overflow drops trailing
 * lines and sets `overflowed` — except in `fixed`, which draws the text
 * untouched and never reports overflow.
 */
export function layoutText(req: TextLayoutRequest, measure: TextMeasurer): TextLayout {
  const bold = req.fontWeight >= 600;
  const innerWidthMm = Math.max(0, req.boxWidthMm - 2 * req.paddingMm);
  const innerHeightMm = Math.max(0, req.boxHeightMm - 2 * req.paddingMm);
  const widthOf = (text: string, sizePt: number): number =>
    measure(text, req.fontFamily, sizePt, req.letterSpacingPt, bold, req.italic);
  const lineHeightMmOf = (sizePt: number): number =>
    (sizePt * req.lineHeight) / PT_PER_MM;
  const maxLinesOf = (sizePt: number): number => {
    const lh = lineHeightMmOf(sizePt);
    return lh > 0
      ? Math.floor(innerHeightMm / lh + FIT_EPS)
      : Number.POSITIVE_INFINITY;
  };
  const cap = (lines: string[], sizePt: number): TextLayout => {
    const maxLines = maxLinesOf(sizePt);
    return {
      lines: lines.length <= maxLines ? lines : lines.slice(0, maxLines),
      fontSizePt: sizePt,
      lineHeightMm: lineHeightMmOf(sizePt),
      overflowed: lines.length > maxLines,
    };
  };

  switch (req.overflow) {
    case "fixed":
      return {
        lines: splitLines(req.text),
        fontSizePt: req.fontSizePt,
        lineHeightMm: lineHeightMmOf(req.fontSizePt),
        overflowed: false,
      };
    case "ellipsis": {
      const size = req.fontSizePt;
      const lineHeightMm = lineHeightMmOf(size);
      if (maxLinesOf(size) < 1) {
        return { lines: [], fontSizePt: size, lineHeightMm, overflowed: true };
      }
      const fits = widthOf(req.text, size) <= innerWidthMm + FIT_EPS;
      const line = fits
        ? req.text
        : ellipsisLine(req.text, innerWidthMm, (s) => widthOf(s, size));
      return { lines: [line], fontSizePt: size, lineHeightMm, overflowed: !fits };
    }
    case "clip":
      return cap(clipLines(req.text, innerWidthMm, (s) => widthOf(s, req.fontSizePt)), req.fontSizePt);
    case "wrap":
      return cap(wrapLines(req.text, innerWidthMm, (s) => widthOf(s, req.fontSizePt)), req.fontSizePt);
    case "wrap-shrink": {
      // Never grow past the request; try the full size, then step down.
      const minSizePt = Math.min(req.minFontSizePt, req.fontSizePt);
      let sizePt = req.fontSizePt;
      for (;;) {
        const lines = wrapLines(req.text, innerWidthMm, (s) => widthOf(s, sizePt));
        if (lines.length <= maxLinesOf(sizePt)) {
          return {
            lines,
            fontSizePt: sizePt,
            lineHeightMm: lineHeightMmOf(sizePt),
            overflowed: false,
          };
        }
        if (sizePt <= minSizePt + FIT_EPS) return cap(lines, sizePt);
        sizePt = Math.max(minSizePt, Math.round((sizePt - SHRINK_STEP_PT) * 4) / 4);
      }
    }
  }
}

/** Splits on explicit line breaks (LF and CRLF); these always start a new line. */
function splitLines(text: string): string[] {
  return text.split("\n").map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
}

/**
 * Greedy word wrap: words stay intact, runs of spaces are preserved within a
 * line and dropped at a break; words wider than the box hard-break by
 * character so no line ever exceeds the usable width.
 */
function wrapLines(text: string, innerWidthMm: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of splitLines(text)) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }
    let line = "";
    let prevEnd = 0;
    for (const m of paragraph.matchAll(/\S+/g)) {
      const word = m[0];
      const start = m.index ?? 0;
      const spaces = paragraph.slice(prevEnd, start);
      prevEnd = start + word.length;
      if (line === "") {
        line = consumeWord(word, "", lines, innerWidthMm, width);
        continue;
      }
      if (width(line + spaces + word) <= innerWidthMm + FIT_EPS) {
        line += spaces + word;
      } else {
        lines.push(line);
        line = consumeWord(word, "", lines, innerWidthMm, width);
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Adds `word` onto `line`, character-breaking whenever a line would exceed
 * the width (at least one character per line). Completed lines go to `out`;
 * the trailing partial line is returned.
 */
function consumeWord(
  word: string,
  line: string,
  out: string[],
  innerWidthMm: number,
  width: (s: string) => number,
): string {
  let current = line;
  for (const ch of word) {
    if (current !== "" && width(current + ch) > innerWidthMm + FIT_EPS) {
      out.push(current);
      current = "";
    }
    current += ch;
  }
  return current;
}

/** Character-fill: breaks anywhere (not at word boundaries), never widens. */
function clipLines(text: string, innerWidthMm: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const paragraph of splitLines(text)) {
    for (const ch of paragraph) {
      if (line !== "" && width(line + ch) > innerWidthMm + FIT_EPS) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
    lines.push(line);
    line = "";
  }
  return lines;
}

/** Single logical line truncated to width with exactly one ellipsis. */
function ellipsisLine(text: string, innerWidthMm: number, width: (s: string) => number): string {
  let line = "";
  for (const ch of text) {
    if (width(line + ch + ELLIPSIS) > innerWidthMm + FIT_EPS) break;
    line += ch;
  }
  if (line === "") return width(ELLIPSIS) <= innerWidthMm + FIT_EPS ? ELLIPSIS : "";
  return line + ELLIPSIS;
}
