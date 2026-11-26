// The bare "svg2pdf.js" entry (a UMD bundle) crashes at import time under both
// Node ESM and vitest; the ES build resolves cleanly everywhere. Its bundled
// types only declare the bare specifier, so the deep path is declared here.
declare module "svg2pdf.js/dist/svg2pdf.es.min.js" {
  import type { jsPDF } from "jspdf";

  export function svg2pdf(
    element: Element,
    pdf: jsPDF,
    options?: { x?: number; y?: number; width?: number; height?: number },
  ): Promise<jsPDF>;
}
