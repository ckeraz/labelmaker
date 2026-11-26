"use client";

import { useState } from "react";
import type { LabelTemplate } from "@/domain/template";
import { Button } from "@/components/ui/controls";
import { NumberField, Section } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { ToggleRow } from "./fields";

/** Bulk actions when several elements are selected. */
export function MultiPanel({ template }: { template: LabelTemplate }) {
  const selection = useEditor((s) => s.selection);
  const moveSelectionBy = useEditor((s) => s.moveSelectionBy);
  const alignSelection = useEditor((s) => s.alignSelection);
  const distributeSelection = useEditor((s) => s.distributeSelection);
  const bringForward = useEditor((s) => s.bringForward);
  const sendBackward = useEditor((s) => s.sendBackward);
  const bringToFront = useEditor((s) => s.bringToFront);
  const sendToBack = useEditor((s) => s.sendToBack);
  const setElementFlags = useEditor((s) => s.setElementFlags);
  const removeElements = useEditor((s) => s.removeElements);
  const [dx, setDx] = useState<number | "">("");
  const [dy, setDy] = useState<number | "">("");

  const selected = template.elements.filter((e) => selection.includes(e.id));
  const unlocked = selected.filter((e) => !e.locked).length;
  const allLocked = selected.length > 0 && selected.every((e) => e.locked);
  const allHidden = selected.length > 0 && selected.every((e) => e.hidden);

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-edge)] px-3 py-3">
        <p className="text-[13px] font-medium text-[var(--color-ink)]">
          {selected.length} elements selected
        </p>
        <Button variant="danger" size="sm" onClick={() => removeElements(selection)}>
          Delete
        </Button>
      </div>

      <Section title="Shift">
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Δ X"
            suffix="mm"
            step={0.5}
            value={dx}
            onValueChange={(v) => setDx(v ?? "")}
          />
          <NumberField
            label="Δ Y"
            suffix="mm"
            step={0.5}
            value={dy}
            onValueChange={(v) => setDy(v ?? "")}
          />
        </div>
        <Button
          className="w-full"
          disabled={dx === "" && dy === ""}
          onClick={() => moveSelectionBy(dx === "" ? 0 : dx, dy === "" ? 0 : dy)}
        >
          Move selection
        </Button>
      </Section>

      <Section title="Align">
        <div className="grid grid-cols-3 gap-2">
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("left")}
          >
            Left
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("centerH")}
          >
            Center H
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("right")}
          >
            Right
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("top")}
          >
            Top
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("centerV")}
          >
            Middle V
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 2}
            onClick={() => alignSelection("bottom")}
          >
            Bottom
          </Button>
        </div>
      </Section>

      <Section title="Distribute">
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            disabled={unlocked < 3}
            title="Space evenly horizontally"
            onClick={() => distributeSelection("h")}
          >
            Horizontal
          </Button>
          <Button
            size="sm"
            disabled={unlocked < 3}
            title="Space evenly vertically"
            onClick={() => distributeSelection("v")}
          >
            Vertical
          </Button>
        </div>
      </Section>

      <Section title="Order">
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" onClick={() => bringForward()}>
            Bring forward
          </Button>
          <Button size="sm" onClick={() => sendBackward()}>
            Send backward
          </Button>
          <Button size="sm" onClick={() => bringToFront()}>
            Bring to front
          </Button>
          <Button size="sm" onClick={() => sendToBack()}>
            Send to back
          </Button>
        </div>
      </Section>

      <Section title="Flags">
        <ToggleRow
          label="Locked"
          checked={allLocked}
          onChange={(v) => setElementFlags(selection, { locked: v })}
        />
        <ToggleRow
          label="Hidden"
          checked={allHidden}
          onChange={(v) => setElementFlags(selection, { hidden: v })}
        />
      </Section>
    </>
  );
}
