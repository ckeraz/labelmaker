"use client";

import { useState } from "react";
import type {
  ChangeEvent,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

const inputClasses =
  "h-9 w-full rounded-lg border border-[var(--color-edge-strong)] bg-[var(--color-panel)] px-2.5 text-[13px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-faint)] transition-colors hover:border-[var(--color-accent)] focus:border-[var(--color-accent)] focus:outline-none disabled:opacity-40";

export function FieldLabel({
  children,
  hint,
  className = "",
}: {
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-1 flex items-baseline justify-between gap-2 ${className}`}>
      <span className="text-[12px] font-medium text-[var(--color-ink-dim)]">
        {children}
      </span>
      {hint ? <span className="text-[11px] text-[var(--color-ink-faint)]">{hint}</span> : null}
    </div>
  );
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  wrapClassName?: string;
}

export function TextField({
  label,
  hint,
  wrapClassName = "",
  className = "",
  ...rest
}: TextFieldProps) {
  return (
    <label className={`block ${wrapClassName}`}>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <input className={`${inputClasses} ${className}`} {...rest} />
    </label>
  );
}

export interface NumberFieldProps extends Omit<TextFieldProps, "onChange" | "value"> {
  value: number | "";
  onValueChange(value: number | undefined): void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
}

/**
 * A bare `<input type="number">` that shows exactly what the user typed while
 * they're editing. Callers often coerce an empty value to a default (e.g.
 * copies → 1), which would otherwise snap the box back to "1" the moment it's
 * cleared, making "1" → "20" impossible via backspace. The draft is dropped on
 * blur so the box then reflects the committed value.
 */
export interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> {
  value: number | "";
  onValueChange(value: number | undefined): void;
}

export function NumberInput({ value, onValueChange, onBlur, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    if (raw === "") {
      onValueChange(undefined);
      return;
    }
    const parsed = Number(raw);
    if (Number.isNaN(parsed)) return;
    onValueChange(parsed);
  };
  return (
    <input
      type="number"
      inputMode="decimal"
      {...rest}
      value={draft ?? value}
      onChange={handleChange}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}

export function NumberField({
  value,
  onValueChange,
  step,
  min,
  max,
  suffix,
  label,
  hint,
  wrapClassName = "",
  className = "",
  ...rest
}: NumberFieldProps) {
  return (
    <label className={`block ${wrapClassName}`}>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <div className="relative">
        <NumberInput
          className={`${inputClasses} ${suffix ? "pr-8" : ""} ${className}`}
          step={step}
          min={min}
          max={max}
          {...rest}
          value={value}
          onValueChange={onValueChange}
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--color-ink-faint)]">
            {suffix}
          </span>
        ) : null}
      </div>
    </label>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: ReactNode;
  options: ReadonlyArray<SelectOption>;
  wrapClassName?: string;
}

export function SelectField({
  label,
  hint,
  options,
  wrapClassName = "",
  className = "",
  ...rest
}: SelectFieldProps) {
  return (
    <label className={`block ${wrapClassName}`}>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <select className={`${inputClasses} cursor-pointer pr-7 ${className}`} {...rest}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface TextAreaViewProps {
  label: string;
  value: string;
  onChange(value: string): void;
  rows?: number;
  placeholder?: string;
  mono?: boolean;
}

export function TextAreaView({
  label,
  value,
  onChange,
  rows = 6,
  placeholder,
  mono,
}: TextAreaViewProps) {
  return (
    <label className="block">
      <FieldLabel>{label}</FieldLabel>
      <textarea
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] px-2.5 py-2 text-[12px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-faint)] transition-colors hover:border-[var(--color-edge-strong)] focus:border-[var(--color-accent)] focus:outline-none ${
          mono ? "font-mono" : ""
        }`}
      />
    </label>
  );
}

/**
 * Dense number input for inspector rows: the label sits inside the box
 * (e.g. "X 12.5"), so four fit across the inspector.
 */
export function CompactNumberField({
  label,
  title,
  value,
  onValueChange,
  step,
  min,
  suffix,
  disabled,
}: {
  label: string;
  title: string;
  value: number;
  onValueChange(value: number): void;
  step?: number;
  min?: number;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <label className="compact-number" title={title}>
      <span aria-hidden="true">{label}</span>
      <NumberInput
        aria-label={title}
        value={Number.isFinite(value) ? Number(value.toFixed(2)) : ""}
        step={step}
        min={min}
        disabled={disabled}
        // An empty box is a transient editing state here: keep the element
        // where it is until a number is typed (or blur restores the value).
        onValueChange={(parsed) => {
          if (parsed !== undefined) onValueChange(parsed);
        }}
      />
      {suffix ? <span aria-hidden="true" className="compact-number-suffix">{suffix}</span> : null}
    </label>
  );
}

/** Section wrapper used across the inspector and side panels. */
export function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="border-b border-[var(--color-edge)] px-4 py-3.5 last:border-b-0">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--color-ink-dim)]">
          {title}
        </h3>
        {action}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <p className="text-[13px] font-medium text-[var(--color-ink-dim)]">{title}</p>
      {description ? (
        <p className="max-w-[240px] text-xs text-[var(--color-ink-faint)]">{description}</p>
      ) : null}
      {action}
    </div>
  );
}
