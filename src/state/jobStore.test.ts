import { beforeEach, describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import type { ProductSource } from "@/catalogue";
import { useJob } from "./jobStore";
import { useSettings } from "./settingsStore";

const BRACKET: Product = {
  sku: "BRK-100-BLK",
  description: "Heavy Duty Mounting Bracket",
  option1: "Black",
  option2: "100 mm",
  option3: "Left Hand",
  category: "Brackets",
};

const HANDLE: Product = {
  sku: "HDL-200",
  description: "Industrial Pull Handle",
  option1: "200 mm",
  option2: "Black",
};

const fakeSource: ProductSource = {
  async findBySku(sku) {
    return [BRACKET, HANDLE].find((p) => p.sku.toLowerCase() === sku.toLowerCase()) ?? null;
  },
  async search() {
    return [];
  },
  async list() {
    return [BRACKET, HANDLE];
  },
  async count() {
    return 2;
  },
  async upsert() {},
  async remove() {},
  async replaceAll() {},
};

describe("scan → load → quantity → print → next", () => {
  beforeEach(() => {
    useSettings.setState({ settings: { ...useSettings.getState().settings, rememberQuantity: false, afterPrint: "clear-and-focus-sku", focusQuantityAfterLoad: true }, ready: true });
    useJob.getState().setTemplate("tpl-test");
    useJob.getState().newLabel();
  });

  it("loads a product by SKU without needing any quantity", async () => {
    const ok = await useJob.getState().loadSku("brk-100-blk", fakeSource);
    expect(ok).toBe(true);
    expect(useJob.getState().product?.sku).toBe("BRK-100-BLK");
    expect(useJob.getState().quantity).toBeUndefined();
  });

  it("reports a useful error for an unknown SKU", async () => {
    const ok = await useJob.getState().loadSku("NOPE-1", fakeSource);
    expect(ok).toBe(false);
    expect(useJob.getState().loadError).toMatch(/NOPE-1/);
    expect(useJob.getState().product).toBeNull();
  });

  it("keeps quantity transactional: the master record never gains one", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);

    const state = useJob.getState();
    expect(state.quantity).toBe(24);
    expect(state.runtimeData().quantity).toBe(24);
    expect((state.product as Record<string, unknown>).quantity).toBeUndefined();
    // the catalogue copy is untouched
    expect((BRACKET as Record<string, unknown>).quantity).toBeUndefined();
  });

  it("clears quantity when the next SKU loads (default behaviour)", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    await useJob.getState().loadSku("HDL-200", fakeSource);

    expect(useJob.getState().product?.sku).toBe("HDL-200");
    expect(useJob.getState().quantity).toBeUndefined();
    expect(useJob.getState().overrides).toEqual({});
  });

  it("remembers quantity across SKUs only when configured", async () => {
    useSettings.getState().update({ rememberQuantity: true });
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    await useJob.getState().loadSku("HDL-200", fakeSource);
    expect(useJob.getState().quantity).toBe(24);
    useSettings.getState().update({ rememberQuantity: false });
  });

  it("treats packed quantity and print copies as independent", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    useJob.getState().setCopies(3);

    const job = useJob.getState().buildJob();
    expect(job?.copies).toBe(3);
    expect(job?.runtimeData.quantity).toBe(24);
    // changing copies never changes the printed quantity
    useJob.getState().setCopies(1);
    expect(useJob.getState().quantity).toBe(24);
    // clearing quantity never changes copies
    useJob.getState().setQuantity(undefined);
    useJob.getState().setCopies(3);
    expect(useJob.getState().buildJob()?.runtimeData.quantity).toBeUndefined();
    expect(useJob.getState().buildJob()?.copies).toBe(3);
  });

  it("newLabel clears job data but keeps output settings", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    useJob.getState().setCopies(3);
    useJob.getState().setOverride("description", "Premium Bracket");

    useJob.getState().newLabel();

    const state = useJob.getState();
    expect(state.product).toBeNull();
    expect(state.quantity).toBeUndefined();
    expect(state.overrides).toEqual({});
    expect(state.copies).toBe(3);
  });

  it("afterPrint clears per settings and never touches the catalogue", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);

    useJob.getState().afterPrint();
    expect(useJob.getState().product).toBeNull();
    expect(useJob.getState().quantity).toBeUndefined();
    expect((BRACKET as Record<string, unknown>).quantity).toBeUndefined();

    useSettings.getState().update({ afterPrint: "keep-product-and-quantity" });
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    useJob.getState().afterPrint();
    expect(useJob.getState().quantity).toBe(24);

    useSettings.getState().update({ afterPrint: "keep-product" });
    useJob.getState().afterPrint();
    expect(useJob.getState().product?.sku).toBe("BRK-100-BLK");
    expect(useJob.getState().quantity).toBeUndefined();
    useSettings.getState().update({ afterPrint: "clear-and-focus-sku" });
  });

  it("supports temporary label overrides without mutating master data", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setOverride("description", "Premium Bracket");
    expect(useJob.getState().runtimeData().overrides?.description).toBe("Premium Bracket");
    expect(useJob.getState().product?.description).toBe("Heavy Duty Mounting Bracket");
    expect(BRACKET.description).toBe("Heavy Duty Mounting Bracket");

    // reserved runtime keys can't be smuggled in as overrides
    useJob.getState().setOverride("quantity", "99");
    useJob.getState().setOverride("sku", "HACK");
    expect(useJob.getState().overrides.quantity).toBeUndefined();
    expect(useJob.getState().overrides.sku).toBeUndefined();
  });

  it("quantity input supports increment, decrement and clearing", async () => {
    await useJob.getState().loadSku("BRK-100-BLK", fakeSource);
    useJob.getState().setQuantity(24);
    useJob.getState().incrementQuantity(1);
    expect(useJob.getState().quantity).toBe(25);
    useJob.getState().incrementQuantity(-5);
    expect(useJob.getState().quantity).toBe(20);
    useJob.getState().setQuantity(undefined);
    expect(useJob.getState().quantity).toBeUndefined();
    useJob.getState().incrementQuantity(2);
    expect(useJob.getState().quantity).toBe(2);
  });
});
