import { describe, expect, it } from "vitest";
import {
  batchJobSchema,
  joinOptions,
  makeLabelJob,
  makeRuntimeData,
  productField,
  productSchema,
  withQuantity,
} from "./product";

describe("product schema", () => {
  it("accepts a product with only a sku and preserves arbitrary fields", () => {
    const parsed = productSchema.parse({
      sku: "ABC-1234",
      description: "Premium Stainless Steel Bracket",
      option1: "Black",
      category: "Brackets",
      binLocation: "A12",
      nested: { a: 1 },
    });
    expect(parsed.sku).toBe("ABC-1234");
    expect((parsed as Record<string, unknown>).category).toBe("Brackets");
    expect((parsed as Record<string, unknown>).nested).toEqual({ a: 1 });
  });

  it("rejects an empty sku with a useful message", () => {
    const result = productSchema.safeParse({ sku: "   " });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/SKU/);
    }
  });

  it("never requires quantity on a product", () => {
    const parsed = productSchema.parse({ sku: "X-1" });
    expect("quantity" in parsed).toBe(false);
  });
});

describe("productField", () => {
  it("treats empty strings as absent and stringifies numbers", () => {
    const product = productSchema.parse({ sku: "A", description: "  ", binLocation: 12 });
    expect(productField(product, "description")).toBeUndefined();
    expect(productField(product, "binLocation")).toBe("12");
    expect(productField(product, "missing")).toBeUndefined();
  });
});

describe("joinOptions", () => {
  it("drops empty options so no stray separators remain", () => {
    expect(joinOptions(["Black", "100 mm", "Left Hand"])).toBe("Black / 100 mm / Left Hand");
    expect(joinOptions(["Black", "", "Left Hand"])).toBe("Black / Left Hand");
    expect(joinOptions(["Black"])).toBe("Black");
    expect(joinOptions([undefined, "", "  "])).toBe("");
    expect(joinOptions(["A", "B"], ", ")).toBe("A, B");
  });
});

describe("label runtime data", () => {
  it("keeps quantity out of the product master record", () => {
    const product = productSchema.parse({ sku: "ABC-1234", description: "Bracket" });
    const runtime = makeRuntimeData({ quantity: 24 });
    const job = makeLabelJob({ product, runtimeData: runtime, templateId: "t1" });

    expect(job.runtimeData.quantity).toBe(24);
    expect(job.product).toEqual(product);
    expect((job.product as Record<string, unknown>).quantity).toBeUndefined();
  });

  it("withQuantity leaves other runtime fields intact", () => {
    const runtime = makeRuntimeData({ quantity: 5, overrides: { description: "Custom" } });
    const cleared = withQuantity(runtime, undefined);
    expect(cleared.quantity).toBeUndefined();
    expect(cleared.overrides).toEqual({ description: "Custom" });
  });

  it("treats copies and quantity as independent", () => {
    const product = productSchema.parse({ sku: "ABC-1234" });
    const job = makeLabelJob({
      product,
      runtimeData: makeRuntimeData({ quantity: 24 }),
      templateId: "t1",
      copies: 3,
    });
    expect(job.copies).toBe(3);
    expect(job.runtimeData.quantity).toBe(24);
    // three labels each carry the packed quantity — nothing derives 24 → 3
    const labels = Array.from({ length: job.copies }, () => job.runtimeData.quantity);
    expect(labels).toEqual([24, 24, 24]);
  });
});

describe("batch job rows (print-job data)", () => {
  it("allows absent quantity and defaults copies to 1", () => {
    const rows = batchJobSchema.parse([
      { sku: "ABC-123", quantity: 24, copies: 1 },
      { sku: "DEF-456", quantity: 10, copies: 2 },
      { sku: "XYZ-789", copies: 1 },
    ]);
    expect(rows[2]?.quantity).toBeUndefined();
    expect(rows[2]?.copies).toBe(1);
  });

  it("rejects fractional quantities and zero copies", () => {
    expect(batchJobSchema.safeParse({ sku: "A", quantity: 1.5 }).success).toBe(false);
    expect(batchJobSchema.safeParse({ sku: "A", copies: 0 }).success).toBe(false);
  });
});
