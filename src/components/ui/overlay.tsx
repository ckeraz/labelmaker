"use client";

import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";

export interface ModalProps {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}

const FIELD_SELECTOR =
  "input:not([disabled]):not([type=hidden]), textarea:not([disabled]), select:not([disabled])";

/**
 * Lightweight dialog: Escape/backdrop close, focus moved into the dialog.
 *
 * Focus moves only when the dialog opens: callers often pass a new
 * `onClose` each render, and re-focusing on every render would pull focus
 * out of a field after each keystroke.
 */
export function Modal({ open, title, onClose, children, footer, width = "560px" }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(() => onClose());

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  // First field in the body (selected, so typing replaces it); the close
  // button when there are none. A child that focused itself is left alone.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel || panel.contains(document.activeElement)) return;
    const field = bodyRef.current?.querySelector<HTMLElement>(FIELD_SELECTOR);
    if (field) {
      field.focus();
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.select();
    } else {
      panel.querySelector<HTMLElement>("button")?.focus();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-6 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width }}
        className="mt-[8vh] max-w-full rounded-xl border border-[var(--color-edge)] bg-[var(--color-panel)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-edge)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--color-ink)]">{title}</h2>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-[var(--color-ink-faint)] transition-colors hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)]"
          >
            ✕
          </button>
        </div>
        <div ref={bodyRef} className="px-4 py-4">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--color-edge)] px-4 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Hover tooltip anchored to its trigger. */
export function Tooltip({
  content,
  children,
  side = "bottom",
}: {
  content: string;
  children: ReactNode;
  side?: "top" | "bottom";
}) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-3)] px-2 py-1 text-[11px] text-[var(--color-ink)] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 ${
          side === "top" ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]"
        }`}
      >
        {content}
      </span>
    </span>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

export function TabBar<T extends string>({
  items,
  active,
  onChange,
}: {
  items: ReadonlyArray<TabItem<T>>;
  active: T;
  onChange(id: T): void;
}) {
  return (
    <div className="flex items-center gap-0.5 overflow-x-auto border-b border-[var(--color-edge)] px-1.5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChange(item.id)}
          className={`relative -mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
            active === item.id
              ? "border-[var(--color-accent)] text-[var(--color-ink)]"
              : "border-transparent text-[var(--color-ink-faint)] hover:text-[var(--color-ink-dim)]"
          }`}
        >
          {item.label}
          {item.badge ? (
            <span className="rounded-full bg-[var(--color-panel-3)] px-1.5 text-[11px] text-[var(--color-ink-dim)]">
              {item.badge}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** Right-aligned key/value row used in previews and status displays. */
export function DataRow({
  label,
  value,
  muted,
}: {
  label: string;
  value: ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-faint)]">
        {label}
      </span>
      <span
        className={`text-right text-[12px] ${muted ? "text-[var(--color-ink-faint)]" : "text-[var(--color-ink)]"}`}
      >
        {value}
      </span>
    </div>
  );
}
