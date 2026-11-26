"use client";

import { useEffect, useState } from "react";
import type { TemplateVersion, TemplateVersionReason } from "@/domain/history";
import { createBindingContext } from "@/domain/binding";
import { LabelSvg } from "@/render";
import { Button } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { useTemplateStore } from "@/state/templateStore";

const REASON_LABEL: Record<TemplateVersionReason, string> = {
  edit: "Before editing",
  printed: "As printed",
  restore: "Before a restore",
  manual: "Saved by you",
};

const when = (at: number) =>
  new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const SAMPLE = createBindingContext(
  { sku: "SAMPLE-SKU", description: "Sample product", option1: "Option 1" },
  { overrides: {} },
);

/**
 * Restorable snapshots of one template. Taken automatically before each
 * editing session and whenever the template prints, plus on demand.
 */
export function TemplateVersionsDialog({ templateId, onClose }: { templateId: string | null; onClose(): void }) {
  return (
    <Modal open={templateId !== null} title="Version history" onClose={onClose} width="620px">
      {templateId ? <VersionsBody templateId={templateId} onClose={onClose} /> : null}
    </Modal>
  );
}

function VersionsBody({ templateId, onClose }: { templateId: string; onClose(): void }) {
  const template = useTemplateStore((s) => s.byId(templateId));
  const [versions, setVersions] = useState<TemplateVersion[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void useTemplateStore.getState().listVersions(templateId).then((v) => {
      if (!active) return;
      setVersions(v);
      setSelected(v[0]?.id ?? null);
    });
    return () => { active = false; };
  }, [templateId]);

  const reload = async () => setVersions(await useTemplateStore.getState().listVersions(templateId));
  const chosen = versions?.find((v) => v.id === selected) ?? null;

  if (versions === null) return <p className="text-[12px] text-[var(--color-ink-faint)]">Loading…</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-[var(--color-ink-dim)]">
          <strong className="text-[var(--color-ink)]">{template?.name}</strong> — snapshots are kept
          before each editing session and each time it prints (last 15).
        </p>
        <Button
          size="sm"
          onClick={() => {
            void useTemplateStore.getState().snapshotVersion(templateId, "manual").then((v) => {
              setNotice(v ? "Snapshot saved." : "Nothing has changed since the last snapshot.");
              void reload();
              if (v) setSelected(v.id);
            });
          }}
        >
          Save snapshot now
        </Button>
      </div>

      {versions.length === 0 ? (
        <EmptyState
          title="No earlier versions yet"
          description="A snapshot is saved automatically the next time this template is edited or printed."
        />
      ) : (
        <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-3">
          <ul role="listbox" aria-label="Versions" className="max-h-[300px] space-y-1 overflow-y-auto">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={v.id === selected}
                  onClick={() => setSelected(v.id)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    v.id === selected
                      ? "border-[var(--color-accent)] bg-[#e7f4ef]"
                      : "border-[var(--color-edge)] hover:bg-[var(--color-panel-2)]"
                  }`}
                >
                  <span className="block text-[12px] font-semibold text-[var(--color-ink)]">{when(v.savedAt)}</span>
                  <span className="block text-[11px] text-[var(--color-ink-dim)]">
                    {REASON_LABEL[v.reason]} · {v.template.widthMm} × {v.template.heightMm} mm
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="space-y-2">
            {chosen ? (
              <>
                <div className="flex min-h-[180px] items-center justify-center rounded-lg border border-[var(--color-edge)] bg-[var(--color-app-bg)] p-3">
                  <LabelSvg
                    template={chosen.template}
                    context={SAMPLE}
                    mode="print"
                    svgProps={{ width: "100%", height: undefined, style: { maxHeight: 220, background: "#fff" } }}
                  />
                </div>
                <p className="text-[11px] text-[var(--color-ink-faint)]">
                  {chosen.template.elements.length} items · named “{chosen.template.name}”. Shown with sample data.
                </p>
                <Button
                  variant="primary"
                  onClick={() => {
                    void useTemplateStore.getState().restoreVersion(templateId, chosen.id).then((ok) => {
                      if (ok) onClose();
                      else setNotice("That version could not be restored.");
                    });
                  }}
                >
                  Restore this version
                </Button>
                <p className="text-[11px] text-[var(--color-ink-faint)]">
                  The current design is kept as a snapshot first, so a restore can be undone here too.
                </p>
              </>
            ) : null}
          </div>
        </div>
      )}
      {notice ? <p role="status" className="text-[11px] text-[var(--color-ink-dim)]">{notice}</p> : null}
    </div>
  );
}
