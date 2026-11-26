import type { PreparedLabel } from "./types";

export interface PrintDocumentOptions {
  title?: string;
  /** Physical @page margin; defaults to 0 for edge-to-edge label stock. */
  marginMm?: { top: number; right: number; bottom: number; left: number };
}

/** `"62x50"` — labels with the same key share a print document. */
export const labelSizeKey = (t: { widthMm: number; heightMm: number }): string =>
  `${t.widthMm}x${t.heightMm}`;

/**
 * Split labels into runs of one physical size each, in order of first
 * appearance (labels keep their relative order within a run). A print
 * document can only have one `@page { size }`, so a mixed-size batch must go
 * to the printer as one run per size.
 */
export function groupBySize(labels: readonly PreparedLabel[]): PreparedLabel[][] {
  const runs = new Map<string, PreparedLabel[]>();
  for (const label of labels) {
    const key = labelSizeKey(label.template);
    const run = runs.get(key);
    if (run) run.push(label);
    else runs.set(key, [label]);
  }
  return [...runs.values()];
}

/**
 * Complete print document for `window.print()`: one page per label copy at
 * physical size (mm throughout), the label SVG embedded verbatim, no editor
 * chrome.
 *
 * `@page { size }` comes from the FIRST label: CSS allows one page size per
 * document. Callers split mixed-size batches with `groupBySize` first; the
 * PDF export sizes every page individually and needs no split.
 */
export function buildPrintDocumentHtml(
  labels: PreparedLabel[],
  opts?: PrintDocumentOptions,
): string {
  const first = labels[0]?.template;
  const pageSize = first ? `${first.widthMm}mm ${first.heightMm}mm` : "auto";
  const margin = opts?.marginMm;
  const pageMargin = margin
    ? `${margin.top}mm ${margin.right}mm ${margin.bottom}mm ${margin.left}mm`
    : "0";
  const title = (opts?.title ?? "Labels")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const pages: string[] = [];
  for (const label of labels) {
    const div = `<div class="label-page" style="width: ${label.template.widthMm}mm; height: ${label.template.heightMm}mm">${label.svg}</div>`;
    for (let copy = 0; copy < label.job.copies; copy++) pages.push(div);
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  /* Exact physical output: no UA padding and colours printed as rendered. */
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @page { size: ${pageSize}; margin: ${pageMargin}; }
  .label-page { overflow: hidden; break-after: page; page-break-after: always; }
  .label-page:last-of-type { break-after: auto; page-break-after: auto; }
  .label-page > svg { display: block; }
</style>
</head>
<body>
${pages.join("\n")}
</body>
</html>
`;
}
