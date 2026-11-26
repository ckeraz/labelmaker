import type { LabelJob } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";

/**
 * One label ready for output: the job data plus its template plus the SVG the
 * UI already rendered (`viewBox="0 0 W H"` with `width`/`height` attributes in
 * mm). This layer embeds that markup — it never re-lays-out label content.
 */
export interface PreparedLabel {
  job: LabelJob;
  template: LabelTemplate;
  svg: string;
}

/**
 * Printer/dialog hints. Deliberately has no `copies`: the number of identical
 * physical labels is per-job (`job.copies`) and must never be derived from or
 * conflated with the packed quantity printed on the label.
 */
export interface PrintOptions {
  printerName?: string;
  silent?: boolean;
  title?: string;
}

export interface PrintResult {
  ok: boolean;
  detail?: string;
}

export interface PrintProvider {
  id: string;
  name: string;
  kind: "print" | "export";
  print(labels: PreparedLabel[], options?: PrintOptions): Promise<PrintResult>;
}
