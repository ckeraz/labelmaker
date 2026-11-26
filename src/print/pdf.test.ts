import { afterEach, describe, expect, it, vi } from "vitest";
import { makeLabelJob } from "@/domain/product";
import { createBlankTemplate } from "@/domain/template";
import { mmToPt, ptToMm } from "@/domain/units";
import { exportLabelsToPdf, mmToPdfPage, PdfExportProvider } from "@/print";
import type { PreparedLabel } from "@/print";

// jsdom gap-shim: svg2pdf measures text via SVGElement.getBBox, which jsdom
// does not implement (the library documents jsdom as unsupported). Stubbing
// only that geometry method lets the real jsPDF + svg2pdf vector pipeline run.
if (!("getBBox" in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, "getBBox", {
    configurable: true,
    writable: true,
    value: function getBBox() {
      return { x: 0, y: 0, width: 0, height: 0 };
    },
  });
}

const SVG_A =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 50" width="62mm" height="50mm"><text x="2" y="8">QTY: 24</text></svg>';
const SVG_B =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30" width="40mm" height="30mm"><rect x="1" y="1" width="4" height="2"/></svg>';

function prepared(
  sku: string,
  svg: string,
  copies: number,
  size = { widthMm: 62, heightMm: 50 },
): PreparedLabel {
  return {
    job: makeLabelJob({ product: { sku }, templateId: "tpl", copies }),
    template: createBlankTemplate({ name: "tpl", ...size }),
    svg,
  };
}

async function textOf(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

/** Page dimensions (pt) of every `/MediaBox [llx lly urx ury]` in the file. */
function mediaBoxes(text: string): Array<[number, number]> {
  return [...text.matchAll(/\/MediaBox\s*\[\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s*\]/g)].map((m) => [
    parseFloat(m[3] ?? ""),
    parseFloat(m[4] ?? ""),
  ]);
}

describe("mmToPdfPage", () => {
  it("converts mm to PDF points: 62 × 50 mm → 175.75 × 141.73 pt ± 0.02", () => {
    const spec = mmToPdfPage({ widthMm: 62, heightMm: 50 });
    expect(Math.abs(spec.format[0] - 175.75)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(spec.format[1] - 141.73)).toBeLessThanOrEqual(0.02);
    expect(ptToMm(spec.format[0])).toBeCloseTo(62, 9);
    expect(ptToMm(spec.format[1])).toBeCloseTo(50, 9);
  });

  it("derives orientation from the page dimensions", () => {
    expect(mmToPdfPage({ widthMm: 62, heightMm: 50 }).orientation).toBe("landscape");
    expect(mmToPdfPage({ widthMm: 50, heightMm: 62 }).orientation).toBe("portrait");
    const square = mmToPdfPage({ widthMm: 50, heightMm: 50 });
    expect(square.format[0]).toBe(square.format[1]);
  });

  it("keeps page format as [width, height] in the template's mm order", () => {
    const spec = mmToPdfPage({ widthMm: 50, heightMm: 62 });
    expect(spec.format[0]).toBeCloseTo(mmToPt(50), 9);
    expect(spec.format[1]).toBeCloseTo(mmToPt(62), 9);
  });
});

describe("exportLabelsToPdf", () => {
  it("emits one correctly-sized page per copy of each label", async () => {
    const labels = [
      prepared("A", SVG_A, 3, { widthMm: 62, heightMm: 50 }),
      prepared("B", SVG_B, 1, { widthMm: 40, heightMm: 30 }),
    ];
    const blob = await exportLabelsToPdf(labels);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(0);
    const text = await textOf(blob);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(4);

    const boxes = mediaBoxes(text);
    expect(boxes).toHaveLength(4);
    for (const [width, height] of boxes.slice(0, 3)) {
      expect(Math.abs(width - mmToPt(62))).toBeLessThanOrEqual(0.05);
      expect(Math.abs(height - mmToPt(50))).toBeLessThanOrEqual(0.05);
    }
    const last = boxes[3] ?? [NaN, NaN];
    expect(Math.abs(last[0] - mmToPt(40))).toBeLessThanOrEqual(0.05);
    expect(Math.abs(last[1] - mmToPt(30))).toBeLessThanOrEqual(0.05);
  });

  it("rejects when there is nothing to export", async () => {
    await expect(exportLabelsToPdf([])).rejects.toThrow(/no labels/);
  });
});

describe("PdfExportProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stubDownload() {
    const clicks: Array<{ href: string | null; download: string }> = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake-url");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push({ href: this.getAttribute("href"), download: this.download });
    });
    return clicks;
  }

  it("is an export provider that downloads a PDF named from the first SKU", async () => {
    const clicks = stubDownload();
    const provider = new PdfExportProvider();
    expect(provider.kind).toBe("export");

    const result = await provider.print([
      prepared("SKU-1", SVG_A, 2),
      prepared("SKU-2", SVG_B, 1),
    ]);
    expect(result).toEqual({ ok: true, detail: "SKU-1.pdf" });
    expect(clicks).toEqual([{ href: "blob:fake-url", download: "SKU-1.pdf" }]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake-url");
  });

  it("falls back to labels.pdf when the SKU carries no filename characters", async () => {
    const clicks = stubDownload();
    const result = await new PdfExportProvider().print([prepared("///", SVG_A, 1)]);
    expect(result).toEqual({ ok: true, detail: "labels.pdf" });
    expect(clicks[0]?.download).toBe("labels.pdf");
  });

  it("reports failure as a result instead of throwing", async () => {
    const result = await new PdfExportProvider().print([]);
    expect(result.ok).toBe(false);
    expect(result.detail).toBeTruthy();
  });
});
