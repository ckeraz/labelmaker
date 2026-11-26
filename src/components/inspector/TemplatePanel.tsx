"use client";

import {
  findLabelPreset,
  LABEL_PRESETS,
  orientationOf,
} from "@/domain/units";
import type { LabelTemplate } from "@/domain/template";
import { Button } from "@/components/ui/controls";
import { NumberField, Section, SelectField, TextField } from "@/components/ui/fields";
import { DataRow } from "@/components/ui/overlay";
import type { SelectOption } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { ColorField, coalesce, ListField, ToggleRow } from "./fields";

const sizeOptions: SelectOption[] = [
  ...LABEL_PRESETS.map((preset) => ({ value: preset.id, label: preset.name })),
  { value: "custom", label: "Custom" },
];

const margins = [
  { key: "top", label: "Top" },
  { key: "right", label: "Right" },
  { key: "bottom", label: "Bottom" },
  { key: "left", label: "Left" },
] as const;

const associations = [
  { key: "skus", label: "SKUs", placeholder: "SKU-1, SKU-2" },
  { key: "categories", label: "Categories", placeholder: "Hardware, Spares" },
  { key: "families", label: "Families", placeholder: "Bolts, Nuts" },
] as const;

/** Template properties shown when nothing is selected on the canvas. */
export function TemplatePanel({ template }: { template: LabelTemplate }) {
  const setTemplateMeta = useEditor((s) => s.setTemplateMeta);
  const preset = findLabelPreset(template.widthMm, template.heightMm);

  return (
    <>
      <Section title="Template">
        <TextField
          label="Name"
          value={template.name}
          onChange={(e) =>
            setTemplateMeta({ name: e.target.value }, coalesce("tpl.name"))
          }
        />
        <SelectField
          label="Label size"
          options={sizeOptions}
          value={preset?.id ?? "custom"}
          onChange={(e) => {
            const next = LABEL_PRESETS.find((p) => p.id === e.target.value);
            if (next) {
              setTemplateMeta({ widthMm: next.widthMm, heightMm: next.heightMm });
            }
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Width"
            suffix="mm"
            step={0.5}
            min={5}
            value={template.widthMm}
            onValueChange={(v) => {
              if (v !== undefined) {
                setTemplateMeta({ widthMm: v }, coalesce("tpl.widthMm"));
              }
            }}
          />
          <NumberField
            label="Height"
            suffix="mm"
            step={0.5}
            min={5}
            value={template.heightMm}
            onValueChange={(v) => {
              if (v !== undefined) {
                setTemplateMeta({ heightMm: v }, coalesce("tpl.heightMm"));
              }
            }}
          />
        </div>
        <DataRow
          label="Orientation"
          value={
            orientationOf(template.widthMm, template.heightMm) === "landscape"
              ? "Landscape"
              : "Portrait"
          }
        />
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-faint)]">
            Margins
          </p>
          <div className="grid grid-cols-2 gap-2">
            {margins.map((m) => (
              <NumberField
                key={m.key}
                label={m.label}
                suffix="mm"
                step={0.5}
                min={0}
                value={template.marginMm[m.key]}
                onValueChange={(v) => {
                  if (v !== undefined) {
                    setTemplateMeta(
                      { marginMm: { ...template.marginMm, [m.key]: v } },
                      coalesce(`tpl.margin.${m.key}`),
                    );
                  }
                }}
              />
            ))}
          </div>
        </div>
        <ColorField
          label="Background"
          value={template.background}
          clearable
          onChange={(v) =>
            setTemplateMeta({ background: v }, coalesce("tpl.background"))
          }
        />
      </Section>

      <Section title="Grid & snapping">
        <NumberField
          label="Grid size"
          suffix="mm"
          step={0.5}
          min={0}
          value={template.gridSizeMm}
          onValueChange={(v) => {
            if (v !== undefined) {
              setTemplateMeta({ gridSizeMm: v }, coalesce("tpl.gridSizeMm"));
            }
          }}
        />
        <ToggleRow
          label="Snap to grid"
          checked={template.snapToGrid}
          onChange={(v) => setTemplateMeta({ snapToGrid: v })}
        />
        <ToggleRow
          label="Snap to elements"
          checked={template.snapToElements}
          onChange={(v) => setTemplateMeta({ snapToElements: v })}
        />
      </Section>

      <Section
        title="Associations"
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setTemplateMeta({
                associations: { skus: [], categories: [], families: [] },
              })
            }
          >
            Clear all
          </Button>
        }
      >
        <p className="text-[11px] text-[var(--color-ink-faint)]">
          Restrict this template to matching products; comma-separated lists.
        </p>
        {associations.map((a) => (
          <ListField
            key={a.key}
            label={a.label}
            placeholder={a.placeholder}
            values={template.associations[a.key]}
            onChange={(values) =>
              setTemplateMeta(
                { associations: { ...template.associations, [a.key]: values } },
                coalesce(`tpl.assoc.${a.key}`),
              )
            }
          />
        ))}
      </Section>
    </>
  );
}
