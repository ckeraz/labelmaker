import {
  createBindingContext,
  type BindingContext,
} from "@/domain/binding";
import type { LabelJob, LabelRuntimeData, Product } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";
import { useJob } from "./jobStore";
import { useTemplateStore } from "./templateStore";

/**
 * Cross-store composition for rendering and printing.
 *
 * The three label inputs stay distinct here:
 *   product      — catalogue master data
 *   runtimeData  — transactional data (optional packed quantity, overrides)
 *   output       — template + print copies
 */
export interface LabelPreview {
  product: Product;
  runtime: LabelRuntimeData;
  template: LabelTemplate;
  copies: number;
  context: BindingContext;
}

export function currentBindingContext(): BindingContext {
  const job = useJob.getState();
  return createBindingContext(job.product ?? { sku: "" }, job.runtimeData());
}

export function resolveTemplate(templateId: string | null | undefined): LabelTemplate | undefined {
  return useTemplateStore.getState().byId(templateId);
}

/** Preview model for the current job, or null when no product is loaded. */
export function currentPreview(): LabelPreview | null {
  const job = useJob.getState();
  const templateId = job.templateId ?? useTemplateStore.getState().activeId;
  const template = useTemplateStore.getState().byId(templateId);
  if (!job.product || !template) return null;
  return {
    product: job.product,
    runtime: job.runtimeData(),
    template,
    copies: job.copies,
    context: createBindingContext(job.product, job.runtimeData()),
  };
}

/** Assemble a printable job from the current state (null when incomplete). */
export function currentLabelJob(): LabelJob | null {
  return useJob.getState().buildJob();
}

export function labelJobToPreview(job: LabelJob): LabelPreview | null {
  const template = useTemplateStore.getState().byId(job.templateId);
  if (!template) return null;
  return {
    product: job.product,
    runtime: job.runtimeData,
    template,
    copies: job.copies,
    context: createBindingContext(job.product, job.runtimeData),
  };
}
