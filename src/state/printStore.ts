import { create } from "zustand";
import type { LabelJob } from "@/domain/product";
import {
  BrowserPrintProvider,
  PdfExportProvider,
  groupBySize,
  type PreparedLabel,
  type PrintResult,
} from "@/print";
import { renderJobSvg } from "@/render";
import type { PrintHistoryEntry } from "@/domain/history";
import { newId } from "@/domain/id";
import { useHistory } from "./historyStore";
import { useJob } from "./jobStore";
import { useQueue } from "./queueStore";
import { useTemplateStore } from "./templateStore";
import { useUi } from "./uiStore";

export type ProviderId = "browser" | "pdf";

/** The outcome of the last print or export, for on-screen and audible feedback. */
export interface PrintRun {
  at: number;
  ok: boolean;
  output: ProviderId;
  /** e.g. "BRK-100-BLK × 2 · QTY 24" or "14 labels · 5 products". */
  summary: string;
  detail?: string;
}

export interface PrintFailure {
  ok: false;
  detail: string;
}

/**
 * Print orchestration: resolves each job's template, renders the exact SVG
 * that prints, and delegates to a PrintProvider. Packed quantity (on the
 * label) and copies (labels to produce) never mix here.
 */
interface PrintState {
  status: "idle" | "printing";
  lastResult: PrintResult | null;
  lastRun: PrintRun | null;
  previewOpen: boolean;

  setPreviewOpen(open: boolean): void;
  printJobs(jobs: LabelJob[], providerId?: ProviderId): Promise<PrintResult>;
  printCurrent(providerId?: ProviderId): Promise<PrintResult | PrintFailure>;
  printQueue(providerId?: ProviderId): Promise<PrintResult | PrintFailure>;
  exportPdf(jobs: LabelJob[]): Promise<PrintResult>;
  /** Print a past job again, exactly as recorded. */
  reprint(entry: PrintHistoryEntry, providerId?: ProviderId): Promise<PrintResult | PrintFailure>;
}

const providers = {
  browser: new BrowserPrintProvider(),
  pdf: new PdfExportProvider(),
};

const prepare = (jobs: LabelJob[]): PreparedLabel[] | PrintFailure => {
  const templates = useTemplateStore.getState();
  const labels: PreparedLabel[] = [];
  for (const job of jobs) {
    const template = templates.byId(job.templateId);
    if (!template) {
      return { ok: false, detail: `Template ${job.templateId} is missing` };
    }
    labels.push({ job, template, svg: renderJobSvg(job, template) });
  }
  if (labels.length === 0) return { ok: false, detail: "Nothing to print" };
  return labels;
};

/** Human summary of what a run produced. */
export function summariseRun(labels: readonly PreparedLabel[]): string {
  const total = labels.reduce((n, l) => n + l.job.copies, 0);
  const first = labels[0];
  if (labels.length === 1 && first) {
    const qty = first.job.runtimeData.quantity;
    return `${first.job.productSku} × ${total}${qty !== undefined ? ` · QTY ${qty}` : ""}`;
  }
  const products = new Set(labels.map((l) => l.job.productSku)).size;
  return `${total} labels · ${products} product${products === 1 ? "" : "s"}`;
}

export const usePrint = create<PrintState>((set, get) => ({
  status: "idle",
  lastResult: null,
  lastRun: null,
  previewOpen: false,

  setPreviewOpen(open) {
    set({ previewOpen: open });
  },

  async printJobs(jobs, providerId = "browser") {
    const labels = prepare(jobs);
    if ("ok" in labels && labels.ok === false) {
      set({ lastResult: labels });
      return labels;
    }
    const prepared = labels as PreparedLabel[];
    const provider = providers[providerId];
    // A print document has one page size, so physical printing goes out as
    // one run per label size. PDF pages are sized individually: one run.
    const runs = provider.kind === "print" ? groupBySize(prepared) : [prepared];
    set({ status: "printing" });
    let result: PrintResult = { ok: false, detail: "Nothing to print" };
    for (const run of runs) {
      result = await provider.print(run);
      if (!result.ok) break;
    }
    if (result.ok && runs.length > 1) {
      result = { ok: true, detail: `Printed as ${runs.length} runs, one per label size` };
    }
    set({
      status: "idle",
      lastResult: result,
      lastRun: {
        at: Date.now(),
        ok: result.ok,
        output: providerId,
        summary: summariseRun(prepared),
        ...(result.detail ? { detail: result.detail } : {}),
      },
    });
    if (result.ok) {
      useHistory.getState().record(prepared, providerId === "pdf" ? "pdf" : "print");
      const templates = useTemplateStore.getState();
      for (const id of new Set(prepared.map((l) => l.template.id))) {
        void templates.snapshotVersion(id, "printed");
      }
    }
    return result;
  },

  async printCurrent(providerId) {
    const job = useJob.getState().buildJob();
    if (!job) {
      const failure: PrintFailure = { ok: false, detail: "Load a product before printing" };
      set({ lastResult: failure });
      return failure;
    }
    const result = await get().printJobs([job], providerId);
    if (result.ok) {
      // Post-print behaviour (clear/keep) is settings-driven and only applies
      // to physical prints, not to PDF exports.
      if ((providerId ?? "browser") === "browser") useJob.getState().afterPrint();
    }
    return result;
  },

  async printQueue(providerId) {
    const jobs = useQueue.getState().buildJobs();
    if (jobs.length === 0) {
      const failure: PrintFailure = { ok: false, detail: "Print queue is empty" };
      set({ lastResult: failure });
      return failure;
    }
    return get().printJobs(jobs, providerId);
  },

  async exportPdf(jobs) {
    return get().printJobs(jobs, "pdf");
  },

  async reprint(entry, providerId) {
    if (!useTemplateStore.getState().byId(entry.job.templateId)) {
      const failure: PrintFailure = {
        ok: false,
        detail: `The template this label used (${entry.templateName}) no longer exists`,
      };
      set({ lastResult: failure });
      return failure;
    }
    return get().printJobs([{ ...entry.job, id: newId("job") }], providerId);
  },
}));

/** Register the current job in the print queue (copies + quantity as-is). */
export function addCurrentJobToQueue(): boolean {
  const job = useJob.getState().buildJob();
  if (!job) return false;
  useQueue.getState().addFromJob(job);
  const qty = job.runtimeData.quantity;
  useUi.getState().toast({
    tone: "info",
    title: "Added to the print queue",
    detail: `${job.productSku} × ${job.copies}${qty !== undefined ? ` · QTY ${qty}` : ""}`,
  });
  return true;
}
