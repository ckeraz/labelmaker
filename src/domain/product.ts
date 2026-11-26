import { z } from "zod";
import { newId } from "./id";

/**
 * Product master data.
 *
 * A product record is *permanent catalogue data*. It never carries packed
 * quantity — quantity is transactional label data (see `LabelRuntimeData`).
 * Unknown keys are preserved: catalogues may carry arbitrary attributes
 * (category, material, binLocation, …) addressable from templates.
 */
export interface Product {
  sku: string;
  description?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  [key: string]: unknown;
}

export const productSchema = z.looseObject({
  sku: z.string().trim().min(1, "SKU must not be empty"),
  description: z.string().optional(),
  option1: z.string().optional(),
  option2: z.string().optional(),
  option3: z.string().optional(),
});

export const productCatalogueSchema = z.array(productSchema);

export type ProductCatalogue = z.infer<typeof productCatalogueSchema>;

/**
 * Transactional data for the label being prepared right now.
 *
 * `quantity` is the *packed* quantity — how many units are inside the package
 * being labelled. It is printed on the label; it is NOT a catalogue value and
 * it is NOT the number of print copies.
 *
 * `overrides` holds temporary label-only field values for the current job.
 * Neither field is ever written back to the product master record.
 */
export interface LabelRuntimeData {
  quantity?: number;
  overrides?: Record<string, string>;
}

export const emptyRuntimeData = (): LabelRuntimeData => ({ overrides: {} });

/** Runtime data keys that must never be smuggled in as product overrides. */
export const RESERVED_RUNTIME_KEYS = ["sku", "quantity"] as const;

export function makeRuntimeData(init?: {
  quantity?: number;
  overrides?: Record<string, string>;
}): LabelRuntimeData {
  const data: LabelRuntimeData = { overrides: { ...(init?.overrides ?? {}) } };
  if (init?.quantity !== undefined) data.quantity = init.quantity;
  return data;
}

export function withQuantity(
  runtime: LabelRuntimeData,
  quantity: number | undefined,
): LabelRuntimeData {
  const next: LabelRuntimeData = { overrides: { ...(runtime.overrides ?? {}) } };
  if (quantity !== undefined) next.quantity = quantity;
  return next;
}

/**
 * A label job: one product + current packing/label data + output settings.
 *
 * One product may generate any number of distinct jobs (different packed
 * quantities, different copies) without touching the master record.
 *
 * `copies` is the number of identical physical labels to print. It is fully
 * independent from `runtimeData.quantity` and must never be derived from it.
 */
export interface LabelJob {
  id: string;
  productSku: string;
  product: Product;
  runtimeData: LabelRuntimeData;
  templateId: string;
  copies: number;
}

export function makeLabelJob(init: {
  product: Product;
  runtimeData?: LabelRuntimeData;
  templateId: string;
  copies?: number;
  id?: string;
}): LabelJob {
  return {
    id: init.id ?? newId("job"),
    productSku: init.product.sku,
    product: init.product,
    runtimeData: init.runtimeData ?? emptyRuntimeData(),
    templateId: init.templateId,
    copies: init.copies ?? 1,
  };
}

/**
 * One row of an imported batch print job. This is *print-job* data, never
 * catalogue data. Quantity is optional; missing copies default to 1.
 */
export interface BatchJobRow {
  sku: string;
  quantity?: number;
  copies?: number;
  templateId?: string;
}

export const batchJobRowSchema = z.looseObject({
  sku: z.string().trim().min(1, "Each batch row needs a sku"),
  quantity: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === "") return undefined;
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isInteger(n) || n < 0) {
        ctx.addIssue({ code: "custom", message: "quantity must be a whole number" });
        return z.NEVER;
      }
      return n;
    }),
  copies: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === "") return 1;
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isInteger(n) || n < 1) {
        ctx.addIssue({ code: "custom", message: "copies must be a whole number ≥ 1" });
        return z.NEVER;
      }
      return n;
    }),
  templateId: z.string().optional(),
});

export const batchJobSchema = z.array(batchJobRowSchema);

/** Renders a product field value as display text (undefined when absent). */
export function productField(product: Product, key: string): string | undefined {
  const value = product[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value);
}

/**
 * The three standard options joined with a separator, dropping empty values.
 * `Black / 100 mm / Left Hand`, never `Black /  / Left Hand`.
 */
export function joinOptions(
  values: ReadonlyArray<string | undefined>,
  separator = " / ",
): string {
  return values
    .map((v) => (v ?? "").trim())
    .filter((v) => v !== "")
    .join(separator);
}
