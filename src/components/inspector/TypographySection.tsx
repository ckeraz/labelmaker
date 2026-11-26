"use client";

import type { TextAlign, TextElement, VerticalAlign } from "@/domain/template";
import { FONT_FAMILIES } from "@/domain/template";
import { Segmented } from "@/components/ui/controls";
import type { SegmentedOption } from "@/components/ui/controls";
import { NumberField, Section, SelectField } from "@/components/ui/fields";
import type { SelectOption } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { ColorField, coalesce, ToggleRow } from "./fields";

const weightOptions: SelectOption[] = [
  { value: "400", label: "Regular (400)" },
  { value: "500", label: "Medium (500)" },
  { value: "600", label: "Semibold (600)" },
  { value: "700", label: "Bold (700)" },
  { value: "800", label: "Extra bold (800)" },
];

const alignOptions: ReadonlyArray<SegmentedOption<TextAlign>> = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

const verticalOptions: ReadonlyArray<SegmentedOption<VerticalAlign>> = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

/** Typography controls for text elements (points only, no geometry units). */
export function TypographySection({
  element,
  locked,
}: {
  element: TextElement;
  locked: boolean;
}) {
  const updateTextStyle = useEditor((s) => s.updateTextStyle);
  const style = element.style;
  return (
    <Section title="Typography">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <SelectField
          label="Font family"
          value={style.fontFamily}
          options={FONT_FAMILIES.map((f) => ({ value: f, label: f }))}
          onChange={(e) =>
            updateTextStyle(element.id, { fontFamily: e.target.value })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Size"
            suffix="pt"
            step={0.5}
            min={1}
            value={style.fontSizePt}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateTextStyle(
                  element.id,
                  { fontSizePt: v },
                  coalesce(`style.font:${element.id}`),
                );
              }
            }}
          />
          <SelectField
            label="Weight"
            value={String(style.fontWeight)}
            options={weightOptions}
            onChange={(e) =>
              updateTextStyle(element.id, { fontWeight: Number(e.target.value) })
            }
          />
        </div>
        <ToggleRow
          label="Italic"
          checked={style.italic}
          disabled={locked}
          onChange={(v) => updateTextStyle(element.id, { italic: v })}
        />
        <ToggleRow
          label="Underline"
          checked={style.underline}
          disabled={locked}
          onChange={(v) => updateTextStyle(element.id, { underline: v })}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--color-ink-dim)]">Align</span>
          <Segmented
            value={style.textAlign}
            options={alignOptions}
            onChange={(v) => updateTextStyle(element.id, { textAlign: v })}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--color-ink-dim)]">Vertical</span>
          <Segmented
            value={style.verticalAlign}
            options={verticalOptions}
            onChange={(v) => updateTextStyle(element.id, { verticalAlign: v })}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Line height"
            step={0.1}
            min={0.5}
            value={style.lineHeight}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateTextStyle(
                  element.id,
                  { lineHeight: v },
                  coalesce(`style.lh:${element.id}`),
                );
              }
            }}
          />
          <NumberField
            label="Letter spacing"
            suffix="pt"
            step={0.1}
            value={style.letterSpacingPt}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateTextStyle(
                  element.id,
                  { letterSpacingPt: v },
                  coalesce(`style.ls:${element.id}`),
                );
              }
            }}
          />
        </div>
        <ColorField
          label="Text colour"
          value={style.color}
          onChange={(v) =>
            updateTextStyle(
              element.id,
              { color: v ?? "#000000" },
              coalesce(`style.color:${element.id}`),
            )
          }
        />
        <ColorField
          label="Background"
          value={style.background}
          clearable
          onChange={(v) =>
            updateTextStyle(
              element.id,
              { background: v },
              coalesce(`style.bg:${element.id}`),
            )
          }
        />
      </fieldset>
    </Section>
  );
}
