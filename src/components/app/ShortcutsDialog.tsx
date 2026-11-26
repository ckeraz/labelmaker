"use client";

import { useCallback } from "react";
import { Kbd } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlay";
import { useUi } from "@/state/uiStore";

const GROUPS: ReadonlyArray<{ title: string; rows: ReadonlyArray<[string[], string]> }> = [
  {
    title: "Scanning & printing",
    rows: [
      [["Enter"], "In the SKU box: load the product"],
      [["↑", "↓"], "In the SKU box: choose a suggested product"],
      [["Enter"], "In Packed quantity: print (or open the preview, per Settings)"],
      [["Ctrl", "P"], "Print the current label"],
      [["Ctrl", "Shift", "P"], "Print preview"],
      [["Esc"], "Clear the current product and return to the SKU box"],
    ],
  },
  {
    title: "Designing",
    rows: [
      [["Click"], "Select an item · Shift+click adds to the selection"],
      [["Double-click"], "Edit text in place (the quantity block edits the packed quantity)"],
      [["←", "→", "↑", "↓"], "Nudge 0.5 mm · with Shift 5 mm"],
      [["Delete"], "Remove the selected items"],
      [["Ctrl", "D"], "Duplicate"],
      [["Ctrl", "C"], "Copy · Ctrl+X cut · Ctrl+V paste"],
      [["Ctrl", "Z"], "Undo · Ctrl+Shift+Z or Ctrl+Y redo"],
      [["Ctrl", "Scroll"], "Zoom the canvas"],
      [["Esc"], "Deselect"],
    ],
  },
  {
    title: "App",
    rows: [
      [["Ctrl", "K"], "Command palette (every action, searchable)"],
      [["?"], "This list"],
    ],
  },
];

/** Keyboard reference, opened with `?` or from the command palette. */
export function ShortcutsDialog() {
  const open = useUi((s) => s.shortcutsOpen);
  const close = useCallback(() => useUi.getState().setShortcutsOpen(false), []);
  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={close} width="560px">
      <div className="space-y-4">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--color-ink-dim)]">
              {group.title}
            </h3>
            <dl className="divide-y divide-[var(--color-edge)]">
              {group.rows.map(([keys, label]) => (
                <div key={label} className="flex items-center gap-3 py-1.5">
                  <dt className="flex w-[150px] shrink-0 flex-wrap items-center gap-1">
                    {keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
                  </dt>
                  <dd className="text-[12px] text-[var(--color-ink)]">{label}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-[11px] text-[var(--color-ink-faint)]">On a Mac, use ⌘ where Ctrl is shown.</p>
      </div>
    </Modal>
  );
}
