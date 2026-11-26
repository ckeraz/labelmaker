import { describe, expect, it } from "vitest";
import { makeLabelJob } from "@/domain/product";
import { createBlankTemplate } from "@/domain/template";
import { buildPrintDocumentHtml, groupBySize } from "@/print";
import type { PreparedLabel } from "@/print";

const SVG_QTY =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 50" width="62mm" height="50mm"><text x="2" y="8">QTY: 24</text><rect x="1" y="1" width="4" height="2"/></svg>';
const SVG_A =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 50" width="62mm" height="50mm"><text x="2" y="8">MARK-A</text></svg>';
const SVG_B =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30" width="40mm" height="30mm"><text x="2" y="8">MARK-B</text></svg>';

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

describe("buildPrintDocumentHtml", () => {
  it("derives @page size in mm from the first label's template", () => {
    const html = buildPrintDocumentHtml([
      prepared("A", SVG_A, 1, { widthMm: 62, heightMm: 50 }),
      prepared("B", SVG_B, 1, { widthMm: 40, heightMm: 30 }),
    ]);
    expect(html).toMatch(/@page\s*{[^}]*size:\s*62mm 50mm/);
    // Single page size per document: later sizes must not leak into @page.
    expect(html).not.toContain("size: 40mm 30mm");
  });

  it("renders each label div at exact physical mm size", () => {
    const html = buildPrintDocumentHtml([
      prepared("A", SVG_A, 1, { widthMm: 62.5, heightMm: 40.25 }),
    ]);
    expect(html).toContain('class="label-page" style="width: 62.5mm; height: 40.25mm"');
  });

  it("expands copies sequentially: 3 + 1 produce 4 pages in job order", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_A, 3), prepared("B", SVG_B, 1)]);
    const pageContents = html.split('<div class="label-page"').slice(1);
    expect(pageContents).toHaveLength(4);
    const marks = pageContents.map((p) =>
      p.includes("MARK-A") ? "A" : p.includes("MARK-B") ? "B" : "?",
    );
    expect(marks).toEqual(["A", "A", "A", "B"]);
  });

  it("embeds the label SVG verbatim, including packed quantity text", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_QTY, 1)]);
    expect(html).toContain(SVG_QTY);
    expect(html).toContain("QTY: 24");
  });

  it("invents no quantity content — it only embeds what it is given", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_A, 1)]);
    expect(html).not.toContain("QTY");
  });

  it("reflects the margin option in @page margin", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_A, 1)], {
      marginMm: { top: 2, right: 3, bottom: 4, left: 5 },
    });
    expect(html).toMatch(/@page\s*{[^}]*margin:\s*2mm 3mm 4mm 5mm/);
  });

  it("defaults @page margin to 0 for edge-to-edge label stock", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_A, 1)]);
    expect(html).toMatch(/@page\s*{[^}]*margin:\s*0\s*[;}]/);
  });

  it("escapes the document title", () => {
    const html = buildPrintDocumentHtml([prepared("A", SVG_A, 1)], { title: "A <B> & C" });
    expect(html).toContain("<title>A &lt;B&gt; &amp; C</title>");
  });

  it("produces a page-free document for an empty batch", () => {
    const html = buildPrintDocumentHtml([]);
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).not.toContain('<div class="label-page"');
  });
});

describe("groupBySize", () => {
  it("splits a mixed-size batch into one run per size, in first-seen order", () => {
    const a1 = prepared("A1", SVG_A, 1, { widthMm: 62, heightMm: 50 });
    const b1 = prepared("B1", SVG_B, 2, { widthMm: 40, heightMm: 30 });
    const a2 = prepared("A2", SVG_A, 1, { widthMm: 62, heightMm: 50 });
    const runs = groupBySize([a1, b1, a2]);
    expect(runs.map((run) => run.map((l) => l.job.productSku))).toEqual([["A1", "A2"], ["B1"]]);
    // Each run's document then gets its own correct page size.
    expect(buildPrintDocumentHtml(runs[1]!)).toContain("size: 40mm 30mm");
  });

  it("keeps a single-size batch as one run", () => {
    const runs = groupBySize([prepared("A", SVG_A, 1), prepared("B", SVG_A, 1)]);
    expect(runs).toHaveLength(1);
  });
});
