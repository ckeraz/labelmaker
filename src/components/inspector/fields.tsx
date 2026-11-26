"use client";

import { useMemo, useState } from "react";
import type { ToggleProps } from "@/components/ui/controls";
import { Toggle } from "@/components/ui/controls";
import { TextField } from "@/components/ui/fields";
import type { HistoryOptions } from "@/state/editorStore";
import { useJob } from "@/state/jobStore";

/** Continuous inspector edits (typing, numeric scrubbing) merge into one undo entry. */
export const coalesce = (key: string): HistoryOptions => ({
  history: "coalesce",
  coalesceKey: key,
});

export const BINDABLE_FIELDS_DATALIST_ID = "inspector-bindable-fields";

const BASE_BINDABLE_FIELDS = [
  "sku",
  "description",
  "option1",
  "option2",
  "option3",
  "quantity",
  "date",
  "time",
  "datetime",
];

/** Every field a `{{binding}}` may reference: standard fields plus product extras. */
export function useBindableFields(): string[] {
  const product = useJob((s) => s.product);
  return useMemo(() => {
    const extras = product
      ? Object.keys(product).filter((k) => !BASE_BINDABLE_FIELDS.includes(k))
      : [];
    return [...BASE_BINDABLE_FIELDS, ...extras];
  }, [product]);
}

/** Shared `<datalist>` of bindable field names; inputs opt in via `list`. */
export function BindableFieldsDatalist() {
  const fields = useBindableFields();
  return (
    <datalist id={BINDABLE_FIELDS_DATALIST_ID}>
      {fields.map((field) => (
        <option key={field} value={field} />
      ))}
    </datalist>
  );
}

/** Labelled switch row matching the inspector's field rhythm. */
export function ToggleRow({ label, checked, onChange, disabled }: ToggleProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-[var(--color-ink-dim)]">{label}</span>
      <Toggle checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Colour picker: swatch (native picker) plus hex text. `value` is null for
 * "no colour", shown as "None" rather than a misleading placeholder colour;
 * `clearable` adds a None button.
 */
export function ColorField({
  label,
  value,
  onChange,
  clearable = false,
  disabled = false,
}: {
  label: string;
  value: string | null;
  onChange(value: string | null): void;
  clearable?: boolean;
  disabled?: boolean;
}) {
  const swatch = value && HEX.test(value) ? value : "#ffffff";
  return (
    <div>
      <div className="mb-1 text-[12px] font-medium text-[var(--color-ink-dim)]">{label}</div>
      <div className="flex items-center gap-1.5">
        <label
          className={`color-swatch ${value === null ? "is-none" : ""}`}
          title={value === null ? `${label}: none — click to pick a colour` : `${label}: ${value}`}
        >
          <span style={value === null ? undefined : { background: value }} />
          <input
            type="color"
            aria-label={`${label} colour`}
            disabled={disabled}
            value={swatch}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
        <TextField
          label={label}
          wrapClassName="min-w-0 flex-1 [&>div:first-child]:sr-only"
          value={value ?? ""}
          placeholder="None"
          spellCheck={false}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
        />
        {clearable && value !== null ? (
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg px-2 text-[12px] font-semibold text-[var(--color-ink-dim)] hover:bg-[var(--color-panel-3)] disabled:opacity-40"
            disabled={disabled}
            title={`Remove the ${label.toLowerCase()} colour`}
            onClick={() => onChange(null)}
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Comma-separated string list editor. Keeps raw text while typing (a trailing
 * comma must survive) and re-syncs when the store value changes underneath
 * (e.g. undo/redo).
 */
export function ListField({
  label,
  values,
  onChange,
  placeholder,
  disabled = false,
}: {
  label: string;
  values: string[];
  onChange(values: string[]): void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const normalized = values.join(", ");
  // Draft text survives typing (a trailing comma must not vanish); external
  // store changes (undo/redo, other panels) win by comparing commit points.
  const [draft, setDraft] = useState({ committed: normalized, text: normalized });
  const text = draft.committed === normalized ? draft.text : normalized;
  return (
    <TextField
      label={label}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => {
        const raw = e.target.value;
        const parsed = raw
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s !== "");
        setDraft({ committed: parsed.join(", "), text: raw });
        onChange(parsed);
      }}
    />
  );
}
