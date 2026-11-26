"use client";

import type { TextElement, TextOverflowMode } from "@/domain/template";
import { Segmented } from "@/components/ui/controls";
import type { SegmentedOption } from "@/components/ui/controls";
import { FieldLabel, NumberField, Section } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { coalesce } from "./fields";

const overflowOptions: ReadonlyArray<SegmentedOption<TextOverflowMode>> = [
  {
    value: "wrap-shrink",
    label: "Shrink",
    title: "Wrap to lines and shrink the font down to the minimum until it fits",
  },
  { value: "wrap", label: "Wrap", title: "Wrap to multiple lines at the set size" },
  { value: "clip", label: "Clip", title: "Clip anything outside the box" },
  {
    value: "ellipsis",
    label: "Ellipsis",
    title: "Truncate with an ellipsis when it overflows",
  },
  { value: "fixed", label: "Fixed", title: "Fixed size — never wraps or shrinks" },
];

/** Overflow behaviour for text elements. */
export function OverflowSection({
  element,
  locked,
}: {
  element: TextElement;
  locked: boolean;
}) {
  const updateTextStyle = useEditor((s) => s.updateTextStyle);
  const style = element.style;
  return (
    <Section title="Overflow">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <div>
          <FieldLabel>Mode</FieldLabel>
          <Segmented
            className="w-full"
            value={style.overflow}
            options={overflowOptions}
            onChange={(v) => updateTextStyle(element.id, { overflow: v })}
          />
        </div>
        {style.overflow === "wrap-shrink" ? (
          <NumberField
            label="Min font size"
            suffix="pt"
            step={0.5}
            min={1}
            value={style.minFontSizePt}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateTextStyle(
                  element.id,
                  { minFontSizePt: v },
                  coalesce(`style.minFont:${element.id}`),
                );
              }
            }}
          />
        ) : null}
        <NumberField
          label="Padding"
          suffix="mm"
          step={0.5}
          min={0}
          value={style.paddingMm}
          onValueChange={(v) => {
            if (v !== undefined) {
              updateTextStyle(
                element.id,
                { paddingMm: v },
                coalesce(`style.padding:${element.id}`),
              );
            }
          }}
        />
      </fieldset>
    </Section>
  );
}
