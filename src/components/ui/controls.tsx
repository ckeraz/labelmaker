"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "inverse";
type Size = "sm" | "md";

const variantClasses: Record<Variant, string> = {
  // Disabled primary goes neutral grey: faded teal read as "half enabled".
  primary:
    "bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-strong)] shadow-[0_2px_6px_rgb(24_119_111_/_0.16)] disabled:bg-[var(--color-disabled)] disabled:text-[var(--color-disabled-ink)] disabled:shadow-none",
  secondary:
    "bg-[var(--color-panel)] text-[var(--color-ink)] border border-[var(--color-edge-strong)] hover:border-[var(--color-accent)] hover:bg-[var(--color-panel-2)] disabled:opacity-45",
  ghost:
    "text-[var(--color-ink-dim)] hover:text-[var(--color-ink)] hover:bg-[var(--color-panel-3)] disabled:opacity-45",
  // For the black header.
  inverse:
    "bg-white/8 text-white border border-white/18 hover:bg-white/14 hover:border-white/30 disabled:opacity-40",
  danger:
    "bg-[var(--color-danger)]/12 text-[var(--color-danger)] hover:bg-[var(--color-danger)]/22 disabled:opacity-45",
};

const sizeClasses: Record<Size, string> = {
  sm: "h-8 px-2.5 text-xs gap-1",
  md: "h-9 px-3.5 text-[13px] gap-1.5",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-semibold transition-colors disabled:pointer-events-none ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  /** Light icon for use on the black header. */
  inverse?: boolean;
}

/** Square icon button with an accessible name and hover tooltip. */
export function IconButton({
  label,
  active,
  inverse,
  className = "",
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40 ${
        active
          ? "bg-[var(--color-accent)]/18 text-[var(--color-accent-strong)]"
          : inverse
          ? "text-white/75 hover:bg-white/12 hover:text-white"
          : "text-[var(--color-ink-dim)] hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)]"
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange(checked: boolean): void;
  label: string;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, label, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[18px] w-[32px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${
        checked ? "bg-[var(--color-accent)]" : "bg-[var(--color-edge-strong)]"
      }`}
    >
      <span
        className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${
          checked ? "left-[16px]" : "left-[2px]"
        }`}
      />
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

export interface SegmentedProps<T extends string> {
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange(value: T): void;
  className?: string;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className = "",
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      className={`inline-flex rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] p-[2px] ${className}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.title}
          onClick={() => onChange(option.value)}
          className={`rounded-[5px] px-2 py-[3px] text-xs font-medium transition-colors ${
            value === option.value
              ? "bg-[var(--color-panel-3)] text-[var(--color-ink)] shadow-sm"
              : "text-[var(--color-ink-dim)] hover:text-[var(--color-ink)]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-[var(--color-edge-strong)] bg-[var(--color-panel-3)] px-1 font-mono text-[11px] text-[var(--color-ink-dim)]">
      {children}
    </kbd>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--color-edge-strong)] border-t-[var(--color-accent)] ${className}`}
      role="status"
      aria-label="Loading"
    />
  );
}
