"use client";

import { useEffect, useRef, useState } from "react";
import type { LabelElement, TextElement } from "@/domain/template";
import { useJob } from "@/state/jobStore";
import { useEditor } from "@/state/editorStore";

export function isQuantityElement(element: LabelElement): element is TextElement {
  return element.type === "text" && /\{\{\s*quantity\s*\}\}/.test(element.content);
}

/** Edit job data at the label's quantity block without rewriting its binding. */
export function InlineQuantityEditor({ element, pxPerMm }: {
  element: TextElement;
  pxPerMm: number;
}) {
  const [value, setValue] = useState(() => String(useJob.getState().quantity ?? ""));
  const inputRef = useRef<HTMLInputElement>(null);
  const finished = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    if (save) useJob.getState().setQuantity(value.trim() === "" ? undefined : Number(value));
    useEditor.getState().setEditingText(null);
  };

  return (
    <div
      className="absolute z-10 rounded-md border border-[var(--color-accent)] bg-[var(--color-panel)] p-2 shadow-lg"
      style={{
        left: element.xMm * pxPerMm,
        top: element.yMm * pxPerMm,
        width: Math.max(180, element.widthMm * pxPerMm),
        transform: `rotate(${element.rotationDeg}deg)`,
        transformOrigin: `${element.widthMm * pxPerMm / 2}px ${element.heightMm * pxPerMm / 2}px`,
      }}
      onKeyDown={(event) => {
        // Enter edits the quantity; it must not trigger printing or canvas shortcuts.
        event.stopPropagation();
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          finish(event.key === "Enter");
        }
      }}
    >
      <label className="block text-[11px] font-medium text-[var(--color-ink-dim)]" htmlFor="inline-quantity-input">Packed quantity</label>
      <input
        ref={inputRef}
        id="inline-quantity-input"
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        placeholder="Optional"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => finish(true)}
        className="mt-1 h-8 w-full rounded border border-[var(--color-edge-strong)] bg-[var(--color-panel-2)] px-2 text-sm text-[var(--color-ink)] focus:outline-none"
      />
      <p className="mt-1 text-[11px] text-[var(--color-ink-dim)]">Enter to save · Esc to cancel</p>
    </div>
  );
}
