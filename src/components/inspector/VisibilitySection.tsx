"use client";

import type { LabelElement, VisibilityRule } from "@/domain/template";
import {
  BINDABLE_FIELDS_DATALIST_ID,
  coalesce,
} from "./fields";
import { NumberField, Section, SelectField, TextField } from "@/components/ui/fields";
import type { SelectOption } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";

const ruleOptions: SelectOption[] = [
  { value: "always", label: "Always" },
  { value: "fieldExists", label: "Field exists" },
  { value: "fieldMissing", label: "Field missing" },
  { value: "fieldEquals", label: "Field equals" },
  { value: "fieldNotEquals", label: "Field not equals" },
  { value: "fieldContains", label: "Field contains" },
  { value: "fieldGreaterThan", label: "Greater than" },
  { value: "fieldLessThan", label: "Less than" },
];

/** Rebuild the rule for a new kind, carrying field/value over when possible. */
function ruleOfKind(kind: VisibilityRule["kind"], current: VisibilityRule): VisibilityRule {
  const field = current.kind === "always" ? "quantity" : current.field;
  let priorText = "";
  let priorNumber = 0;
  if (
    current.kind === "fieldEquals" ||
    current.kind === "fieldNotEquals" ||
    current.kind === "fieldContains"
  ) {
    priorText = current.value;
    priorNumber = Number(current.value) || 0;
  } else if (current.kind === "fieldGreaterThan" || current.kind === "fieldLessThan") {
    priorText = String(current.value);
    priorNumber = current.value;
  }
  switch (kind) {
    case "always":
      return { kind: "always" };
    case "fieldExists":
      return { kind: "fieldExists", field };
    case "fieldMissing":
      return { kind: "fieldMissing", field };
    case "fieldEquals":
      return { kind: "fieldEquals", field, value: priorText };
    case "fieldNotEquals":
      return { kind: "fieldNotEquals", field, value: priorText };
    case "fieldContains":
      return { kind: "fieldContains", field, value: priorText };
    case "fieldGreaterThan":
      return { kind: "fieldGreaterThan", field, value: priorNumber };
    case "fieldLessThan":
      return { kind: "fieldLessThan", field, value: priorNumber };
  }
}

/** Conditional visibility rule editor (all element types). */
export function VisibilitySection({
  element,
  locked,
}: {
  element: LabelElement;
  locked: boolean;
}) {
  const updateVisibility = useEditor((s) => s.updateVisibility);
  const rule = element.visibility;
  return (
    <Section title="Visibility">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <SelectField
          label="Rule"
          value={rule.kind}
          options={ruleOptions}
          hint={rule.kind === "fieldExists" ? "Show only when quantity has a value" : undefined}
          onChange={(e) =>
            updateVisibility(
              element.id,
              ruleOfKind(e.target.value as VisibilityRule["kind"], rule),
            )
          }
        />
        {rule.kind === "always" ? null : (
          <TextField
            label="Field"
            list={BINDABLE_FIELDS_DATALIST_ID}
            value={rule.field}
            placeholder="quantity"
            spellCheck={false}
            onChange={(e) =>
              updateVisibility(
                element.id,
                { ...rule, field: e.target.value },
                coalesce(`vis.field:${element.id}`),
              )
            }
          />
        )}
        {rule.kind === "fieldEquals" ||
        rule.kind === "fieldNotEquals" ||
        rule.kind === "fieldContains" ? (
          <TextField
            label="Value"
            value={rule.value}
            onChange={(e) =>
              updateVisibility(
                element.id,
                { ...rule, value: e.target.value },
                coalesce(`vis.value:${element.id}`),
              )
            }
          />
        ) : rule.kind === "fieldGreaterThan" || rule.kind === "fieldLessThan" ? (
          <NumberField
            label="Value"
            value={rule.value}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateVisibility(
                  element.id,
                  { ...rule, value: v },
                  coalesce(`vis.value:${element.id}`),
                );
              }
            }}
          />
        ) : null}
      </fieldset>
    </Section>
  );
}
