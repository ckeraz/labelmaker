import { useMemo } from "react";
import { createBindingContext, type BindingContext } from "@/domain/binding";
import { useJob } from "./jobStore";

/** Reactive binding context for the current job (product + runtime data). */
export function useBindingContext(): BindingContext {
  const product = useJob((s) => s.product);
  const quantity = useJob((s) => s.quantity);
  const overrides = useJob((s) => s.overrides);
  return useMemo(
    () =>
      createBindingContext(product ?? { sku: "" }, {
        ...(quantity !== undefined ? { quantity } : {}),
        overrides,
      }),
    [product, quantity, overrides],
  );
}
