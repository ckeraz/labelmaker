import { describe, expect, it } from "vitest";
import {
  createBindingContext,
  type BindingContext,
} from "@/domain/binding";
import type { LabelRuntimeData, Product } from "@/domain/product";
import { resolveText } from "./index";

const base: Product = {
  sku: "ABC-1234",
  description: "Widget",
  option1: "Black",
  option2: "100 mm",
  option3: "Left Hand",
  price: 25.456,
  category: "Hardware",
};

function ctxWith(product: Product = base, runtime: LabelRuntimeData = {}): BindingContext {
  return createBindingContext(product, runtime);
}

describe("resolveText", () => {
  it("substitutes single fields and passes surrounding text through verbatim", () => {
    const ctx = ctxWith();
    expect(resolveText("SKU: {{sku}}", ctx)).toBe("SKU: ABC-1234");
    expect(resolveText("A{{sku}}B{{nosuch}}C", ctx)).toBe("AABC-1234BC");
    expect(resolveText("Price: 5 EUR ({{category}})", ctx)).toBe("Price: 5 EUR (Hardware)");
  });

  it("resolves {{quantity}} from runtime data only", () => {
    expect(resolveText("QTY: {{quantity}}", ctxWith())).toBe("QTY: ");
    expect(resolveText("QTY: {{quantity}}", ctxWith())).not.toContain("{{");
    expect(resolveText("QTY: {{quantity}}", ctxWith(base, { quantity: 24 }))).toBe("QTY: 24");
  });

  it("prefers runtime overrides over product fields, and an empty override falls back to nothing (not the product value)", () => {
    expect(resolveText("{{sku}}", ctxWith(base, { overrides: { sku: "XYZ-9" } }))).toBe("XYZ-9");
    // Tested behaviour: an empty-string override suppresses the field entirely
    // instead of falling back to the product's own value.
    expect(resolveText("{{sku}}", ctxWith(base, { overrides: { sku: "" } }))).toBe("");
    expect(resolveText("{{sku}}", ctxWith())).toBe("ABC-1234");
  });

  it("joins non-empty options, dropping empties", () => {
    expect(resolveText("{{joinOptions option1 option2 option3}}", ctxWith())).toBe(
      "Black / 100 mm / Left Hand",
    );
    // Middle value empty: dropped without leaving an empty segment behind.
    expect(
      resolveText(
        "{{joinOptions option1 option2 option3}}",
        ctxWith({ ...base, option2: "" }),
      ),
    ).toBe("Black / Left Hand");
    // Trailing value empty: dropped too.
    expect(
      resolveText(
        "{{joinOptions option1 option2 option3}}",
        ctxWith({ ...base, option3: "" }),
      ),
    ).toBe("Black / 100 mm");
    expect(
      resolveText(
        "{{joinOptions option1 option2 option3}}",
        ctxWith({ ...base, option2: "", option3: "" }),
      ),
    ).toBe("Black");
    expect(
      resolveText(
        "{{joinOptions option1 option2 option3}}",
        ctxWith({ ...base, option1: "", option2: "", option3: "" }),
      ),
    ).toBe("");
  });

  it("honours custom separators, quoted with either quote style", () => {
    expect(
      resolveText('{{joinOptions option1 option2 option3 separator=" | "}}', ctxWith()),
    ).toBe("Black | 100 mm | Left Hand");
    expect(
      resolveText("{{joinOptions option1 option2 option3 separator=' - '}}", ctxWith()),
    ).toBe("Black - 100 mm - Left Hand");
    expect(resolveText('{{join option1 option2 separator=""}}', ctxWith())).toBe(
      "Black100 mm",
    );
    expect(resolveText('{{join option1 option2 separator=" - "}}', ctxWith())).toBe(
      "Black - 100 mm",
    );
  });

  it("accepts quoted literals with spaces as helper arguments", () => {
    expect(resolveText('{{upper "hello world"}}', ctxWith())).toBe("HELLO WORLD");
    expect(resolveText('{{join option1 "N/A"}}', ctxWith())).toBe("Black / N/A");
    expect(resolveText('{{default missing "not available"}}', ctxWith())).toBe(
      "not available",
    );
  });

  it("returns empty string for unknown fields and unknown helpers", () => {
    expect(resolveText("{{nosuchfield}}", ctxWith())).toBe("");
    expect(resolveText("{{frobnicate option1}}", ctxWith())).toBe("");
    expect(resolveText("{{}}", ctxWith())).toBe("");
  });

  it("leaves malformed or unclosed expressions verbatim", () => {
    expect(resolveText("X{{unclosed", ctxWith())).toBe("X{{unclosed");
    expect(resolveText("start {{sku", ctxWith())).toBe("start {{sku");
    // The }} sits inside an open quote, so the expression never closes.
    expect(resolveText('{{join option1 "x}}', ctxWith())).toBe('{{join option1 "x}}');
    // Named argument without a helper is not valid grammar.
    expect(resolveText("{{a=1}}", ctxWith())).toBe("{{a=1}}");
  });

  it("upper, lower and trim transform their argument", () => {
    const ctx = ctxWith();
    expect(resolveText("{{upper description}}", ctx)).toBe("WIDGET");
    expect(resolveText("{{lower option1}}", ctx)).toBe("black");
    expect(resolveText('{{trim " padded "}}', ctx)).toBe("padded");
  });

  it("default returns the first non-empty of its values", () => {
    const ctx = ctxWith();
    expect(resolveText('{{default sku "N/A"}}', ctx)).toBe("ABC-1234");
    expect(resolveText('{{default missing1 missing2 "third value"}}', ctx)).toBe(
      "third value",
    );
    expect(
      resolveText('{{default description "N/A"}}', ctxWith({ ...base, description: "" })),
    ).toBe("N/A");
    expect(resolveText("{{default missing missing2}}", ctx)).toBe("");
  });

  it("number formats numeric fields and passes non-numeric values through", () => {
    expect(resolveText("{{number price decimals=2}}", ctxWith())).toBe("25.46");
    expect(
      resolveText("{{number quantity decimals=2}}", ctxWith(base, { quantity: 24 })),
    ).toBe("24.00");
    expect(resolveText("{{number quantity}}", ctxWith(base, { quantity: 24 }))).toBe("24");
    // Fail-safe for a printed label: non-numeric values render as-is.
    expect(resolveText("{{number description}}", ctxWith())).toBe("Widget");
    expect(resolveText("{{number missing}}", ctxWith())).toBe("");
  });
});
