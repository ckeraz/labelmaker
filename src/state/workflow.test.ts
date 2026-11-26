/**
 * Critical operator workflows, end-to-end at the domain level:
 *   scan SKU → product loads → optional packed quantity → label → print → next
 *
 * Rendering assertions go through the real engine + real label renderer so a
 * regression in binding resolution, conditional visibility or the print
 * document cannot slip through unnoticed.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { resolveText, evaluateVisibility } from "@/engine";
import { createBindingContext } from "@/domain/binding";
import type { Product } from "@/domain/product";
import { makeLabelJob, makeRuntimeData, withQuantity } from "@/domain/product";
import type { ProductSource } from "@/catalogue";
import { DEMO_TEMPLATES } from "@/data/demo-templates";
import { renderJobSvg } from "@/render";
import { buildPrintDocumentHtml } from "@/print";
import { useJob } from "./jobStore";
import { useSettings } from "./settingsStore";

const PRODUCTS: Product[] = [
  {
    sku: "BRK-100-BLK",
    description: "Heavy Duty Mounting Bracket",
    option1: "Black",
    option2: "100 mm",
    option3: "Left Hand",
    category: "Brackets",
    material: "Stainless Steel",
    binLocation: "A12",
  },
  {
    sku: "HDL-200",
    description: "Industrial Pull Handle",
    option1: "200 mm",
    option2: "Black",
  },
];

const source: ProductSource = {
  async findBySku(sku) {
    return PRODUCTS.find((p) => p.sku.toLowerCase() === sku.toLowerCase()) ?? null;
  },
  async search() {
    return [];
  },
  async list() {
    return PRODUCTS;
  },
  async count() {
    return PRODUCTS.length;
  },
  async upsert() {},
  async remove() {},
  async replaceAll() {},
};

const STANDARD = DEMO_TEMPLATES.find((t) => t.id === "tpl-standard-62x50")!;
const standardText = (id: string) => {
  const el = STANDARD.elements.find((e) => e.id === id);
  if (el?.type !== "text") throw new Error(`no text element ${id}`);
  return el;
};

describe("workflow: scan → quantity → print → next", () => {
  beforeEach(() => {
    useSettings.setState({
      settings: {
        ...useSettings.getState().settings,
        rememberQuantity: false,
        afterPrint: "clear-and-focus-sku",
        focusQuantityAfterLoad: true,
      },
      ready: true,
    });
    useJob.getState().setTemplate(STANDARD.id);
    useJob.getState().newLabel();
  });

  it("loads the product, renders QTY: 24, prints, and clears for the next scan", async () => {
    // 1. scan
    expect(await useJob.getState().loadSku("BRK-100-BLK", source)).toBe(true);
    // 2. product loaded (catalogue master data)
    expect(useJob.getState().product?.description).toBe("Heavy Duty Mounting Bracket");
    // 3. operator enters packed quantity 24
    useJob.getState().setQuantity(24);

    // 4. label displays QTY: 24 (real template + real engine)
    const job = useJob.getState().buildJob()!;
    const ctx = createBindingContext(job.product, job.runtimeData);
    const qty = standardText("quantity");
    expect(resolveText(qty.content, ctx)).toBe("QTY: 24");
    expect(evaluateVisibility(qty.visibility, ctx)).toBe(true);
    expect(resolveText(standardText("options").content, ctx)).toBe(
      "Black / 100 mm / Left Hand",
    );
    const svg = renderJobSvg(job, STANDARD);
    expect(svg).toContain("QTY: 24");

    // 5. print → print document carries the label and job copies
    const html = buildPrintDocumentHtml([{ job, template: STANDARD, svg }]);
    expect(html).toContain("QTY: 24");

    // 6. new job clears quantity and the master record is untouched
    useJob.getState().afterPrint();
    expect(useJob.getState().quantity).toBeUndefined();
    expect(useJob.getState().product).toBeNull();
    expect((PRODUCTS[0] as Record<string, unknown>).quantity).toBeUndefined();
  });

  it("hides the quantity element cleanly when no quantity is entered", async () => {
    expect(await useJob.getState().loadSku("HDL-200", source)).toBe(true);
    // no quantity entered
    const job = useJob.getState().buildJob()!;
    const ctx = createBindingContext(job.product, job.runtimeData);
    const qty = standardText("quantity");

    expect(evaluateVisibility(qty.visibility, ctx)).toBe(false);
    // even the raw binding leaves no stray "QTY:" noise behind
    expect(resolveText(qty.content, ctx)).not.toMatch(/QTY:\s*\d/);

    const svg = renderJobSvg(job, STANDARD);
    expect(svg).not.toContain("QTY:");
    expect(svg).toContain("HDL-200");
  });

  it("produces N identical labels each carrying the same packed quantity", async () => {
    expect(await useJob.getState().loadSku("BRK-100-BLK", source)).toBe(true);
    useJob.getState().setQuantity(24);
    useJob.getState().setCopies(3);

    const job = useJob.getState().buildJob()!;
    expect(job.copies).toBe(3);
    expect(job.runtimeData.quantity).toBe(24);

    const svg = renderJobSvg(job, STANDARD);
    const html = buildPrintDocumentHtml([{ job, template: STANDARD, svg }]);
    const printedQty = html.match(/QTY: 24/g) ?? [];
    expect(printedQty).toHaveLength(3); // one per physical label
  });

  it("renders options without stray separators for partial option data", async () => {
    expect(await useJob.getState().loadSku("HDL-200", source)).toBe(true);
    const job = useJob.getState().buildJob()!;
    const ctx = createBindingContext(job.product, job.runtimeData);
    // option3 is missing on this product
    expect(resolveText(standardText("options").content, ctx)).toBe("200 mm / Black");
  });

  it("temporary overrides change only the current label, never the catalogue", async () => {
    expect(await useJob.getState().loadSku("BRK-100-BLK", source)).toBe(true);
    useJob.getState().setOverride("description", "Premium Bracket");
    useJob.getState().setQuantity(7);

    const job = useJob.getState().buildJob()!;
    const ctx = createBindingContext(job.product, job.runtimeData);
    expect(resolveText("{{description}}", ctx)).toBe("Premium Bracket");
    expect(PRODUCTS[0]?.description).toBe("Heavy Duty Mounting Bracket");
    expect(job.product.description).toBe("Heavy Duty Mounting Bracket");
  });

  it("runtime quantity lives outside the product for the whole job lifecycle", () => {
    const product = PRODUCTS[0]!;
    const runtime = makeRuntimeData({});
    // one product, three different labels — none touch the master record
    const labels = [
      withQuantity(runtime, 10),
      withQuantity(runtime, 25),
      runtime,
    ].map((r) => makeLabelJob({ product, runtimeData: r, templateId: STANDARD.id }));
    expect(labels.map((l) => l.runtimeData.quantity)).toEqual([10, 25, undefined]);
    expect(new Set(labels.map((l) => l.product)).size).toBe(1);
  });
});
