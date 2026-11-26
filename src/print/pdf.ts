import type { LabelOrientation } from "@/domain/units";
import { mmToPt, orientationOf } from "@/domain/units";
import type { PreparedLabel, PrintProvider, PrintResult } from "./types";

export interface PdfPageSpec {
  /** jsPDF page format `[width, height]` in points. */
  format: [number, number];
  /** jsPDF orientation flag, always consistent with `format`. */
  orientation: LabelOrientation;
}

/** Millimetre label size → jsPDF page spec (points, per `mmToPt`). */
export function mmToPdfPage(size: { widthMm: number; heightMm: number }): PdfPageSpec {
  return {
    format: [mmToPt(size.widthMm), mmToPt(size.heightMm)],
    orientation: orientationOf(size.widthMm, size.heightMm),
  };
}

/**
 * One PDF page per label copy, each page sized to its own label (unlike the
 * HTML document, PDF handles mixed sizes natively). The SVG is drawn
 * vector-accurate at full page size.
 */
export async function exportLabelsToPdf(labels: PreparedLabel[]): Promise<Blob> {
  const first = labels[0];
  if (first === undefined) throw new Error("exportLabelsToPdf: no labels to export");
  if (typeof DOMParser === "undefined" || typeof document === "undefined") {
    throw new Error("exportLabelsToPdf: requires a browser DOM");
  }
  // Imported lazily: both libraries are DOM-adjacent, and this keeps module
  // import (SSR/Node) free of them entirely.
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([
    import("jspdf"),
    import("svg2pdf.js/dist/svg2pdf.es.min.js"),
  ]);
  const firstSpec = mmToPdfPage(first.template);
  const doc = new jsPDF({
    unit: "pt",
    orientation: firstSpec.orientation,
    format: firstSpec.format,
  });

  let page = 0;
  for (const label of labels) {
    const spec = mmToPdfPage(label.template);
    const parsed = new DOMParser().parseFromString(label.svg, "image/svg+xml");
    if (parsed.querySelector("parsererror") !== null) {
      throw new Error(`exportLabelsToPdf: label ${label.job.id} has invalid SVG markup`);
    }
    // Attached off-viewport (not display:none) so layout-dependent rendering
    // and text measurement inside svg2pdf see real geometry.
    const svg = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
    svg.style.position = "absolute";
    svg.style.left = "-10000px";
    svg.style.top = "0";
    document.body.appendChild(svg);
    try {
      for (let copy = 0; copy < label.job.copies; copy++, page++) {
        if (page > 0) doc.addPage(spec.format, spec.orientation);
        await svg2pdf(svg, doc, { x: 0, y: 0, width: spec.format[0], height: spec.format[1] });
      }
    } finally {
      svg.remove();
    }
  }
  return doc.output("blob");
}

export class PdfExportProvider implements PrintProvider {
  readonly id = "pdf-export";
  readonly name = "PDF";
  readonly kind = "export" as const;

  async print(labels: PreparedLabel[]): Promise<PrintResult> {
    if (typeof document === "undefined" || typeof URL?.createObjectURL !== "function") {
      return { ok: false, detail: "PDF export requires a browser environment" };
    }
    try {
      const blob = await exportLabelsToPdf(labels);
      const sku = labels[0]?.job.productSku ?? "";
      const base = sku.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "labels";
      const name = `${base}.pdf`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return { ok: true, detail: name };
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : String(error) };
    }
  }
}
