"use client";

import { useState } from "react";
import type { PrintHistoryEntry } from "@/domain/history";
import { productField } from "@/domain/product";
import { focusAfterProductLoad } from "@/components/app/focusJob";
import { Button } from "@/components/ui/controls";
import { EmptyState, Section } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { useHistory } from "@/state/historyStore";
import { useJob } from "@/state/jobStore";
import { usePrint } from "@/state/printStore";
import { useSettings } from "@/state/settingsStore";
import { useTemplateStore } from "@/state/templateStore";

const PAGE = 50;

const timeLabel = (at: number): string => {
  const d = new Date(at);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return sameDay ? time : `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
};

/** Put a past job back into the job panel (without printing). */
function loadEntry(entry: PrintHistoryEntry) {
  const { job } = entry;
  const templates = useTemplateStore.getState();
  if (templates.byId(job.templateId) && templates.activeId !== job.templateId) {
    templates.setActive(job.templateId);
  }
  const jobState = useJob.getState();
  jobState.loadProduct(job.product);
  jobState.setQuantity(job.runtimeData.quantity);
  jobState.setCopies(job.copies);
  for (const [field, value] of Object.entries(job.runtimeData.overrides ?? {})) {
    jobState.setOverride(field, value);
  }
  focusAfterProductLoad(useSettings.getState().settings.focusQuantityAfterLoad);
}

export function HistoryPanel() {
  const entries = useHistory((s) => s.entries);
  const printing = usePrint((s) => s.status === "printing");
  const lastResult = usePrint((s) => s.lastResult);
  const [shown, setShown] = useState(PAGE);
  const [clearOpen, setClearOpen] = useState(false);

  return (
    <div>
      <Section
        title="Printed labels"
        action={
          entries.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setClearOpen(true)}>Clear</Button>
          ) : null
        }
      >
        {entries.length === 0 ? (
          <EmptyState
            title="Nothing printed yet"
            description="Every label you print or export is listed here so it can be reprinted exactly."
          />
        ) : (
          <>
            <ul className="divide-y divide-[var(--color-edge)]">
              {entries.slice(0, shown).map((entry) => {
                const { job } = entry;
                const templateMissing = !useTemplateStore.getState().byId(job.templateId);
                return (
                  <li key={entry.id} className="py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold text-[var(--color-ink)]">{job.productSku}</span>
                      <span className="shrink-0 text-[11px] text-[var(--color-ink-faint)]">{timeLabel(entry.at)}</span>
                    </div>
                    <div className="truncate text-[11px] text-[var(--color-ink-dim)]" title={productField(job.product, "description")}>
                      {productField(job.product, "description") || "—"}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-[var(--color-ink-faint)]">
                      <span>{job.runtimeData.quantity !== undefined ? `Qty ${job.runtimeData.quantity}` : "No qty"}</span>
                      <span>· {job.copies} {job.copies === 1 ? "copy" : "copies"}</span>
                      <span>· {entry.templateName}</span>
                      <span>· {entry.output === "pdf" ? "PDF" : "Printed"}</span>
                    </div>
                    <div className="mt-1.5 flex gap-1.5">
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={printing || templateMissing}
                        title={templateMissing ? "The template this label used no longer exists" : "Print this label again, exactly as before"}
                        onClick={() => void usePrint.getState().reprint(entry)}
                      >
                        Reprint
                      </Button>
                      <Button size="sm" title="Put this product, quantity and copies back in the job panel" onClick={() => loadEntry(entry)}>
                        Load
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {entries.length > shown ? (
              <Button size="sm" variant="ghost" className="w-full" onClick={() => setShown((s) => s + PAGE)}>
                Show more ({entries.length - shown} older)
              </Button>
            ) : null}
            {lastResult && !lastResult.ok ? (
              <p className="text-[11px] text-[var(--color-danger)]">{lastResult.detail}</p>
            ) : null}
          </>
        )}
      </Section>

      <Modal
        open={clearOpen}
        title="Clear print history"
        width="400px"
        onClose={() => setClearOpen(false)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setClearOpen(false)}>Cancel</Button>
            <Button size="sm" variant="danger" onClick={() => { useHistory.getState().clear(); setClearOpen(false); }}>
              Clear history
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-[var(--color-ink-dim)]">
          Remove all {entries.length} entries? Labels already printed are not affected.
        </p>
      </Modal>
    </div>
  );
}
