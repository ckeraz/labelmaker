import { describe, expect, it } from "vitest";
import { createBindingContext, type BindingContext } from "@/domain/binding";
import type { LabelRuntimeData, Product } from "@/domain/product";
import type { VisibilityRule } from "@/domain/template";
import { evaluateVisibility } from "./index";

const base: Product = {
  sku: "ABC-1234",
  category: "Hardware",
  stock: "25",
  blank: "",
  option1: "Black",
};

function ctxWith(product: Product = base, runtime: LabelRuntimeData = {}): BindingContext {
  return createBindingContext(product, runtime);
}

function visible(rule: VisibilityRule, ctx: BindingContext = ctxWith()): boolean {
  return evaluateVisibility(rule, ctx);
}

describe("evaluateVisibility", () => {
  it("always is always true", () => {
    expect(visible({ kind: "always" })).toBe(true);
    expect(visible({ kind: "always" }, ctxWith())).toBe(true);
  });

  it("fieldExists: present fields exist, empty strings and missing fields do not", () => {
    expect(visible({ kind: "fieldExists", field: "sku" })).toBe(true);
    expect(visible({ kind: "fieldExists", field: "nosuch" })).toBe(false);
    // Empty strings count as missing.
    expect(visible({ kind: "fieldExists", field: "blank" })).toBe(false);
  });

  it("fieldExists: quantity exists only when present", () => {
    const rule: VisibilityRule = { kind: "fieldExists", field: "quantity" };
    expect(visible(rule)).toBe(false);
    expect(visible(rule, ctxWith(base, { quantity: 24 }))).toBe(true);
    expect(visible(rule, ctxWith(base, { quantity: 0 }))).toBe(true);
  });

  it("fieldMissing is the negation of fieldExists", () => {
    expect(visible({ kind: "fieldMissing", field: "nosuch" })).toBe(true);
    expect(visible({ kind: "fieldMissing", field: "sku" })).toBe(false);
    expect(visible({ kind: "fieldMissing", field: "quantity" })).toBe(true);
    expect(
      visible({ kind: "fieldMissing", field: "quantity" }, ctxWith(base, { quantity: 24 })),
    ).toBe(false);
  });

  it("fieldEquals compares strings, optionally case-insensitively", () => {
    expect(visible({ kind: "fieldEquals", field: "category", value: "Hardware" })).toBe(true);
    expect(visible({ kind: "fieldEquals", field: "category", value: "hardware" })).toBe(false);
    expect(
      visible({ kind: "fieldEquals", field: "category", value: "hardware", caseInsensitive: true }),
    ).toBe(true);
    expect(visible({ kind: "fieldEquals", field: "category", value: "Other" })).toBe(false);
    expect(visible({ kind: "fieldEquals", field: "nosuch", value: "Hardware" })).toBe(false);
    // Numeric fields compare through their string form.
    expect(
      visible({ kind: "fieldEquals", field: "quantity", value: "24" }, ctxWith(base, { quantity: 24 })),
    ).toBe(true);
  });

  it("fieldNotEquals is true for differing and missing fields", () => {
    expect(visible({ kind: "fieldNotEquals", field: "category", value: "Other" })).toBe(true);
    expect(visible({ kind: "fieldNotEquals", field: "category", value: "Hardware" })).toBe(false);
    expect(
      visible({ kind: "fieldNotEquals", field: "category", value: "hardware", caseInsensitive: true }),
    ).toBe(false);
    expect(
      visible({ kind: "fieldNotEquals", field: "category", value: "HARDWARE", caseInsensitive: true }),
    ).toBe(false);
    // A missing field has no value, so it does not equal the rule value.
    expect(visible({ kind: "fieldNotEquals", field: "nosuch", value: "Hardware" })).toBe(true);
  });

  it("fieldContains supports case-insensitive matching", () => {
    expect(visible({ kind: "fieldContains", field: "category", value: "ardwa" })).toBe(true);
    expect(visible({ kind: "fieldContains", field: "category", value: "ARDWA" })).toBe(false);
    expect(
      visible({ kind: "fieldContains", field: "category", value: "ARDWA", caseInsensitive: true }),
    ).toBe(true);
    expect(visible({ kind: "fieldContains", field: "nosuch", value: "ardwa" })).toBe(false);
  });

  it("fieldGreaterThan coerces numeric fields", () => {
    expect(
      visible({ kind: "fieldGreaterThan", field: "quantity", value: 10 }, ctxWith(base, { quantity: 24 })),
    ).toBe(true);
    expect(
      visible({ kind: "fieldGreaterThan", field: "quantity", value: 100 }, ctxWith(base, { quantity: 24 })),
    ).toBe(false);
    // Strict comparison: equal values are not greater.
    expect(
      visible({ kind: "fieldGreaterThan", field: "quantity", value: 24 }, ctxWith(base, { quantity: 24 })),
    ).toBe(false);
    expect(visible({ kind: "fieldGreaterThan", field: "stock", value: 10 })).toBe(true);
    // Non-numeric and missing fields never satisfy a numeric comparison.
    expect(visible({ kind: "fieldGreaterThan", field: "option1", value: 1 })).toBe(false);
    expect(visible({ kind: "fieldGreaterThan", field: "nosuch", value: 1 })).toBe(false);
    expect(
      visible({ kind: "fieldGreaterThan", field: "quantity", value: 1 }, ctxWith(base, { quantity: 0 })),
    ).toBe(false);
  });

  it("fieldLessThan coerces numeric fields", () => {
    expect(
      visible({ kind: "fieldLessThan", field: "quantity", value: 100 }, ctxWith(base, { quantity: 24 })),
    ).toBe(true);
    expect(
      visible({ kind: "fieldLessThan", field: "quantity", value: 10 }, ctxWith(base, { quantity: 24 })),
    ).toBe(false);
    expect(
      visible({ kind: "fieldLessThan", field: "quantity", value: 24 }, ctxWith(base, { quantity: 24 })),
    ).toBe(false);
    expect(visible({ kind: "fieldLessThan", field: "stock", value: 30 })).toBe(true);
    expect(visible({ kind: "fieldLessThan", field: "nosuch", value: 30 })).toBe(false);
    expect(visible({ kind: "fieldLessThan", field: "option1", value: 30 })).toBe(false);
  });
});
