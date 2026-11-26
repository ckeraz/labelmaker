// @vitest-environment node
//
// Import safety under Node (SSR): the whole print module must load with no DOM
// at all — this file runs in plain Node and imports the barrel statically, so
// any module-top-level window/document access fails the suite.
import { describe, expect, it } from "vitest";
import { makeLabelJob } from "@/domain/product";
import { createBlankTemplate } from "@/domain/template";
import { BrowserPrintProvider, buildPrintDocumentHtml, exportLabelsToPdf, mmToPdfPage, PdfExportProvider } from "@/print";
import type { PreparedLabel } from "@/print";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 50" width="62mm" height="50mm"><text x="2" y="8">QTY: 24</text></svg>';

function prepared(): PreparedLabel {
  return {
    job: makeLabelJob({ product: { sku: "A" }, templateId: "tpl", copies: 2 }),
    template: createBlankTemplate({ name: "tpl", widthMm: 62, heightMm: 50 }),
    svg: SVG,
  };
}

describe("node/SSR safety", () => {
  it("builds the print document without any DOM", () => {
    const html = buildPrintDocumentHtml([prepared()]);
    expect(html).toContain(SVG);
    expect(html).toMatch(/@page\s*{[^}]*size:\s*62mm 50mm/);
  });

  it("keeps DOM-dependent paths failing as results, not crashes", async () => {
    await expect(exportLabelsToPdf([prepared()])).rejects.toThrow();
    await expect(new BrowserPrintProvider().print([prepared()])).resolves.toMatchObject({
      ok: false,
    });
    await expect(new PdfExportProvider().print([prepared()])).resolves.toMatchObject({
      ok: false,
    });
    expect(mmToPdfPage({ widthMm: 62, heightMm: 50 }).orientation).toBe("landscape");
  });
});
