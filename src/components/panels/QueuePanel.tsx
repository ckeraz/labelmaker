"use client";

import { useState } from "react";
import type { CatalogFormat } from "@/catalogue";
import { createBindingContext } from "@/domain/binding";
import { labelSizeKey } from "@/print";
import { LabelSvg } from "@/render";
import type { BatchImportReport } from "@/state/queueStore";
import { useCatalogue } from "@/state/catalogueStore";
import { addCurrentJobToQueue, usePrint } from "@/state/printStore";
import { useQueue } from "@/state/queueStore";
import { useTemplateStore } from "@/state/templateStore";
import { useJob } from "@/state/jobStore";
import { useUi } from "@/state/uiStore";
import { Button, IconButton, Segmented } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, NumberInput, TextAreaView } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { IssueList } from "./shared";

const cellInput =
  "h-8 w-full rounded-md border border-[var(--color-edge-strong)] bg-white px-2 text-[13px] text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none";

/**
 * The print queue at full width in the main area: every column visible,
 * a preview of the selected row, and the batch actions in one toolbar.
 */
export function QueueView() {
  const rows = useQueue((s) => s.rows);
  const totalLabels = useQueue((s) => s.totalLabels());
  const templates = useTemplateStore((s) => s.templates);
  const printStatus = usePrint((s) => s.status);
  const hasProduct = useJob((s) => s.product !== null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [batchFormat, setBatchFormat] = useState<CatalogFormat>("json");
  const [batchReport, setBatchReport] = useState<BatchImportReport | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const queueEmpty = rows.length === 0;
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;
  const selectedTemplate = selected ? templates.find((t) => t.id === selected.templateId) : undefined;
  const sizeCount = new Set(
    rows
      .map((row) => templates.find((t) => t.id === row.templateId))
      .filter((t) => t !== undefined)
      .map(labelSizeKey),
  ).size;

  const runBatchImport = async () => {
    const report = await useQueue
      .getState()
      .importBatch(
        batchText,
        batchFormat,
        useCatalogue.getState().source,
        useTemplateStore.getState().activeId ?? "",
      );
    setBatchReport(report);
  };

  return (
    <div className="queue-view">
      <header className="queue-toolbar">
        <Button
          variant="ghost"
          icon={<Icon name="back" width={16} height={16} />}
          onClick={() => useUi.getState().setCenterView("label")}
        >
          Back to label
        </Button>
        <div className="min-w-0">
          <h1 className="text-[17px] font-bold tracking-tight text-[var(--color-ink)]">Print queue</h1>
          <p className="text-[12px] text-[var(--color-ink-dim)]">
            {queueEmpty
              ? "Empty"
              : `${rows.length} row${rows.length === 1 ? "" : "s"} · ${totalLabels} label${totalLabels === 1 ? "" : "s"} to print`}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button disabled={!hasProduct} onClick={() => addCurrentJobToQueue()}>
            Add current label
          </Button>
          <Button onClick={() => { setBatchReport(null); setBatchOpen(true); }}>Import batch…</Button>
          <Button variant="ghost" disabled={queueEmpty} onClick={() => setClearOpen(true)}>Clear</Button>
          <Button
            disabled={queueEmpty || printStatus === "printing"}
            onClick={() => void usePrint.getState().exportPdf(useQueue.getState().buildJobs())}
          >
            Export PDF
          </Button>
          <Button
            variant="primary"
            icon={<Icon name="print" width={16} height={16} />}
            disabled={queueEmpty || printStatus === "printing"}
            onClick={() => void usePrint.getState().printQueue()}
          >
            {printStatus === "printing" ? "Printing…" : `Print all${queueEmpty ? "" : ` (${totalLabels})`}`}
          </Button>
        </div>
      </header>

      {sizeCount > 1 ? (
        <p role="note" className="queue-note">
          <strong>{sizeCount} label sizes in this queue.</strong> Print all sends one run per size (the
          print dialog opens {sizeCount} times unless silent printing is set up in Settings → Printer).
          Export PDF puts every size in one file.
        </p>
      ) : null}

      {queueEmpty ? (
        <div className="queue-empty">
          <EmptyState
            title="The print queue is empty"
            description="Scan a product, set its quantity and copies, then use Add to queue. Or import a batch of SKUs."
            action={
              <div className="flex gap-2">
                <Button variant="primary" disabled={!hasProduct} onClick={() => addCurrentJobToQueue()}>
                  Add current label
                </Button>
                <Button onClick={() => { setBatchReport(null); setBatchOpen(true); }}>Import batch…</Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="queue-body">
          <div className="queue-table-wrap">
            <table className="queue-table">
              <thead>
                <tr>
                  <th className="w-[132px]">SKU</th>
                  <th>Description</th>
                  <th className="w-[92px]">
                    Packed qty
                    <span>printed on label</span>
                  </th>
                  <th className="w-[84px]">
                    Copies
                    <span>labels to print</span>
                  </th>
                  <th className="w-[170px]">Template</th>
                  <th className="w-[136px]"><span className="sr-only">Row actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const template = templates.find((t) => t.id === row.templateId);
                  const isSelected = selected?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={isSelected ? "is-selected" : ""}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <td className="font-mono text-[13px] font-semibold text-[var(--color-ink)]">{row.sku}</td>
                      <td className="truncate text-[var(--color-ink-dim)]" title={row.product.description ?? ""}>
                        {row.product.description ?? "—"}
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          placeholder="—"
                          aria-label={`Packed quantity for ${row.sku}`}
                          className={cellInput}
                          value={row.quantity ?? ""}
                          onFocus={() => setSelectedId(row.id)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            useQueue.getState().updateRow(row.id, {
                              quantity: raw === "" ? undefined : Math.max(0, Math.trunc(Number(raw))),
                            });
                          }}
                        />
                      </td>
                      <td>
                        <NumberInput
                          min={1}
                          step={1}
                          inputMode="numeric"
                          aria-label={`Copies for ${row.sku}`}
                          className={cellInput}
                          value={row.copies}
                          onFocus={() => setSelectedId(row.id)}
                          onValueChange={(raw) => {
                            const v = Math.trunc(raw ?? 1);
                            useQueue.getState().updateRow(row.id, { copies: Number.isFinite(v) && v >= 1 ? v : 1 });
                          }}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`Template for ${row.sku}`}
                          className={`${cellInput} cursor-pointer`}
                          value={row.templateId}
                          onFocus={() => setSelectedId(row.id)}
                          onChange={(e) => useQueue.getState().updateRow(row.id, { templateId: e.target.value })}
                        >
                          {template ? null : <option value={row.templateId}>Missing template</option>}
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>{t.name} · {t.widthMm}×{t.heightMm}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-0.5">
                          <IconButton
                            label="Move up"
                            disabled={index === 0}
                            onClick={(e) => { e.stopPropagation(); useQueue.getState().moveRow(index, index - 1); }}
                          >
                            <span aria-hidden="true">↑</span>
                          </IconButton>
                          <IconButton
                            label="Move down"
                            disabled={index === rows.length - 1}
                            onClick={(e) => { e.stopPropagation(); useQueue.getState().moveRow(index, index + 1); }}
                          >
                            <span aria-hidden="true">↓</span>
                          </IconButton>
                          <IconButton
                            label={`Duplicate ${row.sku}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const newId = useQueue.getState().duplicateRow(row.id);
                              if (newId) setSelectedId(newId);
                            }}
                          >
                            <Icon name="copy" width={16} height={16} />
                          </IconButton>
                          <IconButton
                            label={`Remove ${row.sku}`}
                            onClick={(e) => { e.stopPropagation(); useQueue.getState().removeRow(row.id); }}
                          >
                            <Icon name="trash" width={16} height={16} />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <aside className="queue-preview" aria-label="Selected row preview">
            {selected && selectedTemplate ? (
              <>
                <div className="queue-preview-label">
                  <LabelSvg
                    template={selectedTemplate}
                    context={createBindingContext(selected.product, {
                      ...(selected.quantity !== undefined ? { quantity: selected.quantity } : {}),
                      overrides: {},
                    })}
                    mode="print"
                    svgProps={{ width: "100%", height: undefined, style: { display: "block", background: "#fff" } }}
                  />
                </div>
                <p className="mt-2 text-[12px] text-[var(--color-ink-dim)]">
                  <span className="font-mono font-semibold text-[var(--color-ink)]">{selected.sku}</span> ·{" "}
                  {selectedTemplate.widthMm} × {selectedTemplate.heightMm} mm · {selected.copies}{" "}
                  {selected.copies === 1 ? "copy" : "copies"}
                </p>
              </>
            ) : (
              <p className="text-[12px] text-[var(--color-ink-faint)]">This row&apos;s template no longer exists. Choose another.</p>
            )}
          </aside>
        </div>
      )}

      <Modal
        open={batchOpen}
        title="Import batch"
        width="460px"
        onClose={() => setBatchOpen(false)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setBatchOpen(false)}>Close</Button>
            <Button size="sm" variant="primary" disabled={batchText.trim() === ""} onClick={() => void runBatchImport()}>
              Import
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <TextAreaView
            label="Batch rows"
            value={batchText}
            onChange={setBatchText}
            rows={9}
            mono
            placeholder={'[\n  { "sku": "SKU-1001", "quantity": 12, "copies": 2 },\n  { "sku": "SKU-1002", "copies": 1 }\n]'}
          />
          <Segmented<CatalogFormat>
            value={batchFormat}
            options={[
              { value: "json", label: "JSON" },
              { value: "csv", label: "CSV" },
            ]}
            onChange={setBatchFormat}
          />
          <p className="text-[11px] text-[var(--color-ink-faint)]">
            Rows resolve SKUs against the catalogue. Packed qty is optional; copies defaults to 1.
            Unknown templates fall back to the active one.
          </p>
          {batchReport ? (
            <div className="space-y-1.5 rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] px-2.5 py-2">
              <span className="text-[12px] font-semibold text-[var(--color-ink)]">
                Added {batchReport.added} row{batchReport.added === 1 ? "" : "s"}
              </span>
              <IssueList issues={batchReport.issues} />
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={clearOpen}
        title="Clear print queue"
        width="420px"
        onClose={() => setClearOpen(false)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setClearOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                useQueue.getState().clear();
                setClearOpen(false);
              }}
            >
              Clear queue
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-[var(--color-ink-dim)]">
          Remove all {rows.length} row{rows.length === 1 ? "" : "s"} from the queue? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
