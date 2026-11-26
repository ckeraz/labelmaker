"use client";

import { useRef, useState } from "react";
import { createBindingContext } from "@/domain/binding";
import type { LabelTemplate } from "@/domain/template";
import { LABEL_PRESETS, type LabelPreset } from "@/domain/units";
import { LabelSvg } from "@/render";
import { useSettings } from "@/state/settingsStore";
import { useTemplateStore, type TemplateImportReport } from "@/state/templateStore";
import { Button } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { Menu } from "@/components/ui/Menu";
import { EmptyState, NumberField, SelectField, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { IssueList, downloadText } from "./shared";
import { TemplateVersionsDialog } from "./TemplateVersionsDialog";

const DEFAULT_PRESET: LabelPreset = LABEL_PRESETS.find((p) => p.id === "62x50") ?? {
  id: "custom",
  name: "Custom",
  widthMm: 62,
  heightMm: 50,
};

const PREVIEW_CONTEXT = createBindingContext(
  { sku: "PREVIEW", description: "Sample product", option1: "Black" },
  {},
);

const presetOptions = [
  ...LABEL_PRESETS.map((p) => ({ value: p.id, label: p.name })),
  { value: "custom", label: "Custom" },
];

function TemplateThumb({ template }: { template: LabelTemplate }) {
  return (
    <div className="template-thumb" style={{ aspectRatio: `${template.widthMm} / ${template.heightMm}` }}>
      <LabelSvg
        template={template}
        context={PREVIEW_CONTEXT}
        mode="print"
        svgProps={{ style: { width: "100%", height: "100%", display: "block" } }}
      />
    </div>
  );
}

export function TemplatesPanel() {
  const templates = useTemplateStore((s) => s.templates);
  const activeId = useTemplateStore((s) => s.activeId);
  const defaultTemplateId = useSettings((s) => s.settings.defaultTemplateId);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [importReport, setImportReport] = useState<TemplateImportReport | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPresetId, setNewPresetId] = useState(DEFAULT_PRESET.id);
  const [newWidthMm, setNewWidthMm] = useState<number | "">(DEFAULT_PRESET.widthMm);
  const [newHeightMm, setNewHeightMm] = useState<number | "">(DEFAULT_PRESET.heightMm);
  const [renameTarget, setRenameTarget] = useState<LabelTemplate | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<LabelTemplate | null>(null);
  const [versionsFor, setVersionsFor] = useState<string | null>(null);

  const widthMm = typeof newWidthMm === "number" ? newWidthMm : 0;
  const heightMm = typeof newHeightMm === "number" ? newHeightMm : 0;
  const canCreate = newName.trim() !== "" && widthMm > 0 && heightMm > 0;
  const onlyOneTemplate = templates.length <= 1;

  return (
    <div>
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void file.text().then((text) => {
            setImportReport(useTemplateStore.getState().importTemplates(text));
          });
        }}
      />

      <div className="flex gap-1.5 px-4 pt-3">
        <Button size="sm" variant="primary" className="flex-1" onClick={() => setNewOpen(true)}>
          New template
        </Button>
        <Button size="sm" className="flex-1" onClick={() => importInputRef.current?.click()}>
          Import…
        </Button>
      </div>
      {importReport ? (
        <div className="mx-4 mt-2 space-y-1.5 rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[var(--color-ink)]">
              Imported {importReport.imported.length} template{importReport.imported.length === 1 ? "" : "s"}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setImportReport(null)}>Dismiss</Button>
          </div>
          <IssueList issues={importReport.issues} />
        </div>
      ) : null}

      <div className="template-list">
        {templates.length === 0 ? (
          <EmptyState
            title="No templates yet"
            description="Create a template to start designing labels."
            action={
              <Button size="sm" variant="primary" onClick={() => setNewOpen(true)}>
                New template
              </Button>
            }
          />
        ) : (
          [...templates]
            .sort((a, b) => Number(b.favorite) - Number(a.favorite))
            .map((template) => {
              const isActive = template.id === activeId;
              const isDefault = template.id === defaultTemplateId;
              return (
                <div key={template.id} className={`template-card ${isActive ? "is-active" : ""}`}>
                  <button
                    type="button"
                    className="template-card-main"
                    aria-current={isActive ? "true" : undefined}
                    title={isActive ? "The template in use" : "Use this template"}
                    onClick={() => useTemplateStore.getState().setActive(template.id)}
                  >
                    <TemplateThumb template={template} />
                  </button>
                  <div className="template-card-meta">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        {template.favorite ? (
                          <Icon name="star" width={13} height={13} className="shrink-0 fill-[#e0a100] text-[#e0a100]" aria-label="Favourite" />
                        ) : null}
                        <span className="truncate text-[13px] font-semibold text-[var(--color-ink)]">{template.name}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-ink-dim)]">
                        <span>{template.widthMm} × {template.heightMm} mm</span>
                        {isActive ? <span className="template-badge is-active">In use</span> : null}
                        {isDefault ? <span className="template-badge">Default</span> : null}
                      </div>
                    </div>
                    <Menu
                      label={`Actions for ${template.name}`}
                      items={[
                        {
                          label: template.favorite ? "Remove from favourites" : "Add to favourites",
                          onSelect: () => useTemplateStore.getState().toggleFavorite(template.id),
                        },
                        {
                          label: "Rename…",
                          onSelect: () => {
                            setRenameTarget(template);
                            setRenameValue(template.name);
                          },
                        },
                        { label: "Duplicate", onSelect: () => useTemplateStore.getState().duplicateTemplate(template.id) },
                        {
                          label: "Set as default",
                          disabled: isDefault,
                          hint: "Already the default template",
                          onSelect: () => useSettings.getState().update({ defaultTemplateId: template.id }),
                        },
                        { label: "Version history…", onSelect: () => setVersionsFor(template.id) },
                        {
                          label: "Export as JSON",
                          onSelect: () =>
                            downloadText(
                              `${template.name}.json`,
                              useTemplateStore.getState().exportTemplate(template.id),
                              "application/json",
                            ),
                        },
                        {
                          label: "Delete…",
                          danger: true,
                          disabled: onlyOneTemplate,
                          hint: "At least one template must remain",
                          onSelect: () => setDeleteTarget(template),
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })
        )}
      </div>

      <Modal
        open={newOpen}
        title="New template"
        width="420px"
        onClose={() => setNewOpen(false)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!canCreate}
              onClick={() => {
                useTemplateStore
                  .getState()
                  .createTemplate({ name: newName.trim(), widthMm, heightMm });
                setNewName("");
                setNewOpen(false);
              }}
            >
              Create
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <TextField
            label="Name"
            value={newName}
            placeholder="e.g. Shelf tag"
            onChange={(e) => setNewName(e.target.value)}
          />
          <SelectField
            label="Preset"
            options={presetOptions}
            value={newPresetId}
            onChange={(e) => {
              const presetId = e.target.value;
              setNewPresetId(presetId);
              const preset = LABEL_PRESETS.find((p) => p.id === presetId);
              if (preset) {
                setNewWidthMm(preset.widthMm);
                setNewHeightMm(preset.heightMm);
              }
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Width"
              suffix="mm"
              min={1}
              step={1}
              value={newWidthMm}
              onValueChange={(value) => {
                setNewPresetId("custom");
                setNewWidthMm(value ?? "");
              }}
            />
            <NumberField
              label="Height"
              suffix="mm"
              min={1}
              step={1}
              value={newHeightMm}
              onValueChange={(value) => {
                setNewPresetId("custom");
                setNewHeightMm(value ?? "");
              }}
            />
          </div>
          {!canCreate && (newName !== "" || newWidthMm !== "" || newHeightMm !== "") ? (
            <p className="text-[11px] text-[var(--color-warning)]">
              Enter a name and positive width/height to create the template.
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={renameTarget !== null}
        title="Rename template"
        width="420px"
        onClose={() => setRenameTarget(null)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={renameValue.trim() === ""}
              onClick={() => {
                if (renameTarget) {
                  useTemplateStore.getState().renameTemplate(renameTarget.id, renameValue);
                }
                setRenameTarget(null);
              }}
            >
              Rename
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
        />
      </Modal>

      <Modal
        open={deleteTarget !== null}
        title="Delete template"
        width="420px"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                if (deleteTarget) {
                  useTemplateStore.getState().deleteTemplate(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-[var(--color-ink-dim)]">
          Delete “{deleteTarget?.name}”? Labels already printed keep their layout, but this
          template cannot be recovered.
        </p>
      </Modal>
      <TemplateVersionsDialog templateId={versionsFor} onClose={() => setVersionsFor(null)} />
    </div>
  );
}
