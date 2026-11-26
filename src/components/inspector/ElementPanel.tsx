"use client";

import type { LabelElement } from "@/domain/template";
import { IconButton } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { CompactNumberField, Section } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { ContentSection } from "./ContentSection";
import { coalesce } from "./fields";
import { OverflowSection } from "./OverflowSection";
import { TypographySection } from "./TypographySection";
import { VisibilitySection } from "./VisibilitySection";

const TYPE_LABEL: Record<LabelElement["type"], string> = {
  text: "Text",
  rectangle: "Rectangle",
  line: "Line",
  image: "Image",
  barcode: "Barcode",
  qrcode: "QR code",
};

/** Inspector for a single selected element. */
export function ElementPanel({ element }: { element: LabelElement }) {
  const updateElement = useEditor((s) => s.updateElement);
  const updateElementGeometry = useEditor((s) => s.updateElementGeometry);
  const setElementFlags = useEditor((s) => s.setElementFlags);
  const duplicateSelection = useEditor((s) => s.duplicateSelection);
  const removeElements = useEditor((s) => s.removeElements);
  const locked = element.locked;

  const setGeometry = (key: "xMm" | "yMm" | "widthMm" | "heightMm" | "rotationDeg", value: number) =>
    updateElementGeometry(element.id, { [key]: value }, coalesce(`geom.${key}:${element.id}`));

  return (
    <>
      <section className="element-header">
        <div className="flex items-center gap-2">
          <span className="element-type-badge">{TYPE_LABEL[element.type]}</span>
          <input
            aria-label="Element name"
            className="element-name"
            value={element.name}
            onChange={(e) =>
              updateElement<LabelElement>(element.id, { name: e.target.value }, coalesce(`name:${element.id}`))
            }
          />
        </div>
        <div className="element-actions" role="toolbar" aria-label="Element actions">
          <IconButton
            label={locked ? "Unlock (allow moving and editing)" : "Lock (prevent moving and editing)"}
            active={locked}
            onClick={() => setElementFlags([element.id], { locked: !locked })}
          >
            <Icon name={locked ? "lock" : "unlock"} width={17} height={17} />
          </IconButton>
          <IconButton
            label={element.hidden ? "Show on the label" : "Hide from the label"}
            active={element.hidden}
            onClick={() => setElementFlags([element.id], { hidden: !element.hidden })}
          >
            <Icon name={element.hidden ? "eyeOff" : "eye"} width={17} height={17} />
          </IconButton>
          <IconButton label="Duplicate (Ctrl+D)" onClick={() => duplicateSelection()}>
            <Icon name="copy" width={17} height={17} />
          </IconButton>
          <span className="flex-1" />
          <IconButton
            label="Delete (Del)"
            className="hover:!bg-[var(--color-danger)]/12 hover:!text-[var(--color-danger)]"
            onClick={() => removeElements([element.id])}
          >
            <Icon name="trash" width={17} height={17} />
          </IconButton>
        </div>
        {locked ? (
          <p className="mt-1 text-[11px] text-[var(--color-ink-faint)]">Locked: unlock to move or edit it.</p>
        ) : null}
      </section>

      <Section title="Position & size · mm">
        <fieldset disabled={locked} className="min-w-0 space-y-1.5 disabled:opacity-50">
          <div className="grid grid-cols-4 gap-1.5">
            <CompactNumberField label="X" title="X position (mm)" step={0.5} value={element.xMm} onValueChange={(v) => setGeometry("xMm", v)} />
            <CompactNumberField label="Y" title="Y position (mm)" step={0.5} value={element.yMm} onValueChange={(v) => setGeometry("yMm", v)} />
            <CompactNumberField label="W" title="Width (mm)" step={0.5} min={0} value={element.widthMm} onValueChange={(v) => setGeometry("widthMm", Math.max(0, v))} />
            <CompactNumberField label="H" title="Height (mm)" step={0.5} min={0} value={element.heightMm} onValueChange={(v) => setGeometry("heightMm", Math.max(0, v))} />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-[calc(50%-3px)]">
              <CompactNumberField
                label="↻"
                title="Rotation (degrees)"
                suffix="°"
                step={15}
                value={element.rotationDeg}
                onValueChange={(v) => setGeometry("rotationDeg", v)}
              />
            </div>
            <IconButton
              label="Rotate 90° clockwise"
              onClick={() => setGeometry("rotationDeg", (element.rotationDeg + 90) % 360)}
            >
              <Icon name="rotate" width={16} height={16} />
            </IconButton>
          </div>
        </fieldset>
      </Section>

      <ContentSection element={element} locked={locked} />

      {element.type === "text" ? (
        <>
          <TypographySection element={element} locked={locked} />
          <OverflowSection element={element} locked={locked} />
        </>
      ) : null}

      <VisibilitySection element={element} locked={locked} />
    </>
  );
}
