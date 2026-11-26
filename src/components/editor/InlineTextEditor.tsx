"use client";

import { useEffect, useRef, useState } from "react";
import type { TextElement } from "@/domain/template";
import { useEditor } from "@/state/editorStore";

/**
 * Edit a text element's content in place on the canvas. Shows the raw
 * content, bindings included, so `{{sku}}` stays a binding rather than being
 * replaced by today's value. Enter saves, Shift+Enter adds a line.
 */
export function InlineTextEditor({ element, pxPerMm }: {
  element: TextElement;
  pxPerMm: number;
}) {
  const [value, setValue] = useState(element.content);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    if (save && value !== element.content) {
      useEditor.getState().updateTextContent(element.id, value, { history: "push" });
    }
    useEditor.getState().setEditingText(null);
  };

  return (
    <div
      className="absolute z-10 rounded-md border border-[var(--color-accent)] bg-[var(--color-panel)] p-2 shadow-lg"
      style={{
        left: element.xMm * pxPerMm,
        top: element.yMm * pxPerMm,
        width: Math.max(220, element.widthMm * pxPerMm),
        transform: `rotate(${element.rotationDeg}deg)`,
        transformOrigin: `${element.widthMm * pxPerMm / 2}px ${element.heightMm * pxPerMm / 2}px`,
      }}
      onKeyDown={(event) => {
        // Keep typing out of the canvas/global shortcut handlers.
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          finish(false);
        } else if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          finish(true);
        }
      }}
    >
      <label className="block text-[11px] font-medium text-[var(--color-ink-dim)]" htmlFor="inline-text-input">
        {element.name || "Text"}
      </label>
      <textarea
        ref={inputRef}
        id="inline-text-input"
        rows={Math.min(4, Math.max(1, value.split("\n").length))}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => finish(true)}
        className="mt-1 w-full resize-none rounded border border-[var(--color-edge-strong)] bg-[var(--color-panel-2)] px-2 py-1 font-mono text-[13px] text-[var(--color-ink)] focus:outline-none"
      />
      <p className="mt-1 text-[11px] text-[var(--color-ink-dim)]">
        Enter to save · Shift+Enter for a new line · Esc to cancel · {"{{sku}}"} inserts product data
      </p>
    </div>
  );
}
