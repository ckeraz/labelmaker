import { afterEach, describe, expect, it, vi } from "vitest";
import { ptToMm, pxToMm } from "@/domain/units";
import { measureTextCanvas } from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubCanvas(charPx: number): { fontLog: string[]; created: () => number } {
  const fontLog: string[] = [];
  let created = 0;
  const ctx = {
    font: "",
    measureText(text: string) {
      fontLog.push(this.font);
      return { width: text.length * charPx };
    },
  };
  vi.stubGlobal("document", {
    createElement(tag: string) {
      expect(tag).toBe("canvas");
      created += 1;
      return { getContext: (kind: string) => (kind === "2d" ? ctx : null) };
    },
  });
  return { fontLog, created: () => created };
}

describe("measureTextCanvas", () => {
  it("creates the measurement canvas lazily and caches it", () => {
    const probe = stubCanvas(10);
    const measure = measureTextCanvas();
    expect(probe.created()).toBe(0); // nothing at factory creation
    measure("ab", "Arial", 10, 0, false, false);
    measure("abcd", "Arial", 10, 0, false, false);
    expect(probe.created()).toBe(1);
  });

  it("converts canvas px widths to mm and adds per-character letter spacing", () => {
    stubCanvas(10); // 1 char = 10 px
    const measure = measureTextCanvas();
    expect(measure("abc", "Arial", 10, 0, false, false)).toBeCloseTo(pxToMm(30), 9);
    expect(measure("abc", "Arial", 10, 2, false, false)).toBeCloseTo(
      pxToMm(30) + 3 * ptToMm(2),
      9,
    );
  });

  it("builds the canvas font string from size, weight, style and family", () => {
    const probe = stubCanvas(10);
    const measure = measureTextCanvas();
    measure("a", "Arial", 12, 0, true, true);
    expect(probe.fontLog[0]).toBe("italic bold 12pt Arial");
    measure("a", "Times New Roman", 9, 0, false, false);
    expect(probe.fontLog[1]).toBe('9pt "Times New Roman"');
    measure("a", "Arial", 9, 0, false, true);
    expect(probe.fontLog[2]).toBe("italic 9pt Arial");
  });
});
