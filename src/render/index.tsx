import { renderToStaticMarkup } from "react-dom/server";
import type { BindingContext } from "@/domain/binding";
import { createBindingContext } from "@/domain/binding";
import type { LabelJob, LabelRuntimeData, Product } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";
import { LabelBody, LabelSvg, type LabelRenderMode, type LabelSvgProps } from "./LabelSvg";

export { LabelBody, LabelSvg };
export type { LabelRenderMode, LabelSvgProps };

/**
 * Serialise one label to a standalone SVG document string
 * (millimetre width/height attributes). Used by the print document and the
 * PDF exporter so both match the on-screen preview exactly.
 */
export function renderLabelSvg(template: LabelTemplate, context: BindingContext): string {
  return renderToStaticMarkup(
    <LabelSvg template={template} context={context} mode="print" />,
  );
}

export function renderJobSvg(job: LabelJob, template: LabelTemplate): string {
  return renderLabelSvg(template, createBindingContext(job.product, job.runtimeData));
}

export function renderProductSvg(
  product: Product,
  runtime: LabelRuntimeData,
  template: LabelTemplate,
): string {
  return renderLabelSvg(template, createBindingContext(product, runtime));
}
