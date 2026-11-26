import { contextField, type BindingContext } from "@/domain/binding";
import type { VisibilityRule } from "@/domain/template";

/**
 * Structured visibility rules over a binding context.
 *
 * Semantics:
 * - "exists" means `contextField` yields a value — empty strings and an
 *   absent `quantity` count as missing.
 * - A missing field never equals/contains anything, but does "not equal"
 *   anything, so a rule can show an element only when a field is absent.
 * - gt/lt coerce the field through `Number`; unparseable values never
 *   satisfy a numeric comparison.
 */
export function evaluateVisibility(rule: VisibilityRule, ctx: BindingContext): boolean {
  switch (rule.kind) {
    case "always":
      return true;
    case "fieldExists":
      return contextField(ctx, rule.field) !== undefined;
    case "fieldMissing":
      return contextField(ctx, rule.field) === undefined;
    case "fieldEquals": {
      const v = contextField(ctx, rule.field);
      return v !== undefined && comparable(String(v), rule.caseInsensitive) ===
        comparable(rule.value, rule.caseInsensitive);
    }
    case "fieldNotEquals": {
      const v = contextField(ctx, rule.field);
      return v === undefined || comparable(String(v), rule.caseInsensitive) !==
        comparable(rule.value, rule.caseInsensitive);
    }
    case "fieldContains": {
      const v = contextField(ctx, rule.field);
      return v !== undefined && comparable(String(v), rule.caseInsensitive).includes(
        comparable(rule.value, rule.caseInsensitive),
      );
    }
    case "fieldGreaterThan":
      return numericTest(ctx, rule.field, rule.value, (n, value) => n > value);
    case "fieldLessThan":
      return numericTest(ctx, rule.field, rule.value, (n, value) => n < value);
  }
}

function comparable(value: string, caseInsensitive: boolean | undefined): string {
  return caseInsensitive ? value.toLowerCase() : value;
}

function numericTest(
  ctx: BindingContext,
  field: string,
  value: number,
  test: (fieldValue: number, ruleValue: number) => boolean,
): boolean {
  const raw = contextField(ctx, field);
  if (raw === undefined) return false;
  const n = Number(String(raw).trim());
  return Number.isFinite(n) && test(n, value);
}
