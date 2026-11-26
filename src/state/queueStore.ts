import { create } from "zustand";
import {
  batchJobRowSchema,
  type LabelJob,
  type Product,
} from "@/domain/product";
import { newId } from "@/domain/id";
import type { ProductSource } from "@/catalogue";
import { parseBatchJobs, type CatalogFormat } from "@/catalogue";

/**
 * One row of the print queue. `quantity` is the packed quantity printed on
 * the label (optional); `copies` is how many identical labels to print.
 * They are independent by construction.
 */
export interface PrintQueueRow {
  id: string;
  sku: string;
  product: Product;
  quantity?: number;
  copies: number;
  templateId: string;
}

export interface BatchImportReport {
  added: number;
  issues: { row: number | null; message: string }[];
}

interface QueueState {
  rows: PrintQueueRow[];
  lastImport: BatchImportReport | null;

  addFromJob(job: LabelJob): void;
  addRow(row: Omit<PrintQueueRow, "id">): void;
  updateRow(id: string, patch: Partial<Pick<PrintQueueRow, "quantity" | "copies" | "templateId">>): void;
  removeRow(id: string): void;
  /** Insert a copy of a row directly below it. Returns the new row's id. */
  duplicateRow(id: string): string | null;
  moveRow(fromIndex: number, toIndex: number): void;
  clear(): void;
  /** Import batch print-job data (never catalogue data) and resolve SKUs. */
  importBatch(
    text: string,
    format: CatalogFormat,
    source: ProductSource,
    fallbackTemplateId: string,
  ): Promise<BatchImportReport>;
  totalLabels(): number;
  buildJobs(): LabelJob[];
}

export const useQueue = create<QueueState>((set, get) => ({
  rows: [],
  lastImport: null,

  addFromJob(job) {
    set({
      rows: [
        ...get().rows,
        {
          id: newId("q"),
          sku: job.productSku,
          product: job.product,
          quantity: job.runtimeData.quantity,
          copies: job.copies,
          templateId: job.templateId,
        },
      ],
    });
  },

  addRow(row) {
    set({ rows: [...get().rows, { ...row, id: newId("q") }] });
  },

  updateRow(id, patch) {
    set({
      rows: get().rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    });
  },

  removeRow(id) {
    set({ rows: get().rows.filter((row) => row.id !== id) });
  },

  duplicateRow(id) {
    const rows = [...get().rows];
    const index = rows.findIndex((row) => row.id === id);
    const original = rows[index];
    if (!original) return null;
    const copy = { ...original, id: newId("q") };
    rows.splice(index + 1, 0, copy);
    set({ rows });
    return copy.id;
  },

  moveRow(fromIndex, toIndex) {
    const rows = [...get().rows];
    if (fromIndex < 0 || fromIndex >= rows.length) return;
    const clamped = Math.min(Math.max(toIndex, 0), rows.length - 1);
    const [row] = rows.splice(fromIndex, 1);
    if (!row) return;
    rows.splice(clamped, 0, row);
    set({ rows });
  },

  clear() {
    set({ rows: [], lastImport: null });
  },

  async importBatch(text, format, source, fallbackTemplateId) {
    const parsed = parseBatchJobs(text, format);
    const issues = [...parsed.issues];
    const added: PrintQueueRow[] = [];
    let rowNumber = 0;
    for (const entry of parsed.rows) {
      rowNumber += 1;
      // Validate row shape once more so a bad batch can't smuggle junk through.
      const check = batchJobRowSchema.safeParse(entry);
      if (!check.success) {
        issues.push({
          row: rowNumber,
          message: check.error.issues.map((i) => i.message).join("; "),
        });
        continue;
      }
      const product = await source.findBySku(check.data.sku);
      if (!product) {
        issues.push({ row: rowNumber, message: `Unknown SKU “${check.data.sku}”` });
        continue;
      }
      added.push({
        id: newId("q"),
        sku: product.sku,
        product,
        quantity: check.data.quantity,
        copies: check.data.copies ?? 1,
        templateId: check.data.templateId ?? fallbackTemplateId,
      });
    }
    const report = { added: added.length, issues };
    set({ rows: [...get().rows, ...added], lastImport: report });
    return report;
  },

  totalLabels() {
    return get().rows.reduce((sum, row) => sum + row.copies, 0);
  },

  buildJobs() {
    return get().rows.map((row) => ({
      id: row.id,
      productSku: row.sku,
      product: row.product,
      runtimeData: {
        ...(row.quantity !== undefined ? { quantity: row.quantity } : {}),
        overrides: {},
      },
      templateId: row.templateId,
      copies: row.copies,
    }));
  },
}));
